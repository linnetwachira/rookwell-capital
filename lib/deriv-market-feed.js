'use strict';
const WebSocket = require('ws');
const ENDPOINT = 'wss://api.derivws.com/trading/v1/options/ws/public';
const PREFERRED = ['1HZ100V','R_100','R_75','R_50','R_25','R_10','frxEURUSD','frxGBPUSD','cryBTCUSD'];

function startDerivMarketFeed(pool, opts = {}) {
  const configured = String(opts.symbols || process.env.DERIV_MARKET_SYMBOLS || '').split(',').map(s => s.trim()).filter(Boolean);
  const state = {
    status: 'connecting', connected: false, lastTickAt: null, lastError: null,
    availableSymbols: [], subscribedSymbols: [], lastPrices: {}
  };
  let stopped = false, ws = null, retry = 1000, timer = null, heartbeat = null, reqId = 100;
  const historyRequests = new Map();
  const send = payload => {
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
  };
  const publicStatus = () => ({
    status: state.status, connected: state.connected, lastTickAt: state.lastTickAt,
    lastError: state.lastError, availableSymbols: state.availableSymbols,
    subscribedSymbols: state.subscribedSymbols,
    lastPrices: state.lastPrices
  });

  async function storeHistory(symbol, candles) {
    if (!Array.isArray(candles) || !candles.length) return;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const c of candles) {
        const epoch = Number(c.epoch);
        const values = [Number(c.open), Number(c.high), Number(c.low), Number(c.close)];
        if (!Number.isFinite(epoch) || values.some(v => !Number.isFinite(v) || v <= 0)) continue;
        const time = new Date(epoch * 1000);
        await client.query(
          "INSERT INTO market_candles(symbol,timeframe,time,open,high,low,close,volume,source) VALUES($1,'1m',$2,$3,$4,$5,$6,0,'deriv-public-history') ON CONFLICT(symbol,timeframe,time) DO NOTHING",
          [symbol, time, ...values]
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      state.lastError = `History storage: ${error.message}`;
      console.error('[market-feed] history store:', error.message);
    } finally { client.release(); }
  }

  async function storeTick(tick) {
    const symbol = tick.symbol, price = Number(tick.quote), epoch = Number(tick.epoch);
    if (!state.subscribedSymbols.some(s => s.symbol === symbol) || !Number.isFinite(price) || price <= 0 || !Number.isFinite(epoch)) return;
    const bucket = Math.floor(epoch / 60) * 60;
    const time = new Date(bucket * 1000);
    try {
      await pool.query(
        "INSERT INTO market_candles(symbol,timeframe,time,open,high,low,close,volume,source) VALUES($1,'1m',$2,$3,$3,$3,$3,0,'deriv-public-ticks') ON CONFLICT(symbol,timeframe,time) DO UPDATE SET high=GREATEST(market_candles.high,EXCLUDED.close),low=LEAST(market_candles.low,EXCLUDED.close),close=EXCLUDED.close,source='deriv-public-ticks'",
        [symbol, time, price]
      );
      state.lastTickAt = new Date(epoch * 1000).toISOString();
      state.lastPrices[symbol] = { quote: price, epoch, updatedAt: state.lastTickAt };
      state.status = 'live';
      state.lastError = null;
    } catch (error) {
      state.lastError = `Tick storage: ${error.message}`;
      console.error('[market-feed] tick store:', error.message);
    }
  }

  function chooseSymbols(active) {
    const rows = active.filter(s => s && typeof s.symbol === 'string').map(s => ({
      symbol: s.symbol, display_name: s.display_name || s.symbol,
      market: s.market || '', submarket: s.submarket || ''
    }));
    state.availableSymbols = rows;
    const available = new Set(rows.map(s => s.symbol));
    let chosen = (configured.length ? configured : PREFERRED).filter(s => available.has(s));
    if (!chosen.length) chosen = rows.slice(0, 8).map(s => s.symbol);
    state.subscribedSymbols = chosen.map(symbol => rows.find(s => s.symbol === symbol)).filter(Boolean);
    if (!chosen.length) {
      state.status = 'unavailable';
      state.lastError = 'Deriv returned no active market symbols.';
      return;
    }
    state.status = 'waiting';
    state.lastError = null;
    for (const symbol of chosen) {
      const id = ++reqId;
      historyRequests.set(id, symbol);
      send({ ticks_history: symbol, style: 'candles', granularity: 60, count: 500, end: 'latest', req_id: id });
      send({ ticks: symbol, subscribe: 1, req_id: ++reqId });
    }
    console.log(`[market-feed] subscribed to ${chosen.join(', ')}`);
  }

  function scheduleReconnect() {
    if (stopped) return;
    clearTimeout(timer);
    timer = setTimeout(connect, retry);
    retry = Math.min(retry * 2, 30000);
  }

  function connect() {
    if (stopped) return;
    state.status = 'connecting';
    state.connected = false;
    try {
      ws = new WebSocket(ENDPOINT);
      ws.on('open', () => {
        retry = 1000;
        state.connected = true;
        state.status = 'waiting';
        state.lastError = null;
        send({ active_symbols: 'brief', req_id: ++reqId });
      });
      ws.on('message', async raw => {
        let msg;
        try { msg = JSON.parse(raw.toString()); } catch { return; }
        if (msg.error) {
          state.lastError = msg.error.message || 'Deriv market data request failed.';
          console.warn('[market-feed] Deriv response:', state.lastError);
          return;
        }
        if (msg.msg_type === 'active_symbols' && Array.isArray(msg.active_symbols)) chooseSymbols(msg.active_symbols);
        if (msg.msg_type === 'candles' && Array.isArray(msg.candles)) {
          const symbol = historyRequests.get(msg.req_id) || msg.echo_req?.ticks_history;
          if (symbol) await storeHistory(symbol, msg.candles);
          if (msg.req_id) historyRequests.delete(msg.req_id);
        }
        if (msg.msg_type === 'tick' && msg.tick) await storeTick(msg.tick);
      });
      ws.on('close', () => {
        state.connected = false;
        state.status = 'offline';
        scheduleReconnect();
      });
      ws.on('error', error => {
        state.lastError = error.message;
        console.error('[market-feed] socket:', error.message);
        try { ws.close(); } catch {}
      });
    } catch (error) {
      state.connected = false;
      state.status = 'offline';
      state.lastError = error.message;
      scheduleReconnect();
    }
  }

  connect();
  heartbeat = setInterval(() => {
    if (state.lastTickAt && Date.now() - Date.parse(state.lastTickAt) > 90000 && state.status === 'live') state.status = 'stale';
  }, 15000);
  return {
    getStatus: publicStatus,
    stop() { stopped = true; clearTimeout(timer); clearInterval(heartbeat); if (ws) ws.close(); }
  };
}

module.exports = { startDerivMarketFeed };
