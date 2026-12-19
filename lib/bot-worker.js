  
'use strict';

const { signals } = require('./strategies');
const { decrypt } = require('./security');

const API = 'https://api.derivws.com';

function strategySide(strategy, latest) {
  strategy = String(strategy || '').toLowerCase();

  if (strategy.includes('ema') || strategy.includes('trend')) {
    return latest.trend === 'LONG' ? 'LONG' :
      latest.trend === 'SHORT' ? 'SHORT' : null;
  }

  if (strategy.includes('break')) {
    return latest.breakout === 'LONG' ? 'LONG' :
      latest.breakout === 'SHORT' ? 'SHORT' : null;
  }

  if (strategy.includes('rsi')) {
    return latest.reversal === 'WATCH_LONG' ? 'LONG' :
      latest.reversal === 'WATCH_SHORT' ? 'SHORT' : null;
  }

  return null;
}

async function brokerContext(bot) {
  const c = bot.connection;

  if (!c || c.status !== 'connected' || !c.account_id) {
    throw new Error('The bot’s selected Deriv account is not connected.');
  }

  if (!['demo', 'real'].includes(c.account_type)) {
    throw new Error('Deriv account type is unverified. Trading blocked.');
  }

  if (String(bot.account_id) !== String(c.account_id)) {
    throw new Error('Bot account ID does not match its saved Deriv connection.');
  }

  if (
    c.token_expires_at &&
    new Date(c.token_expires_at).getTime() <= Date.now()
  ) {
    throw new Error('Deriv authorization expired. Reconnect the account.');
  }

  const token = decrypt(c);

  const ar = await fetch(
    `${API}/trading/v1/options/accounts`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        accept: 'application/json'
      }
    }
  );

  const ad = await ar.json().catch(() => ({}));

  if (!ar.ok) {
    throw new Error(
      ad.errors?.[0]?.message ||
      'Could not verify Deriv account details.'
    );
  }

  const raw = ad.data;
  const accounts = Array.isArray(raw)
    ? raw
    : (raw?.accounts || ad.accounts || []);

  const account = accounts.find(
    a => String(a.account_id || a.id || a.loginid) ===
      String(c.account_id)
  );

  if (!account) {
    throw new Error(
      'Selected Deriv account was not returned by the account authorization.'
    );
  }

  const type = String(
    account.account_type || account.type || ''
  ).toLowerCase();

  const virtual =
    account.is_virtual === true ||
    /demo|virtual|practice/.test(type) ||
    String(c.account_id).toUpperCase().startsWith('VRTC');

  const real =
    account.is_virtual === false ||
    /real|live/.test(type) ||
    String(c.account_id).toUpperCase().startsWith('CR');

  if (c.account_type === 'demo' && !virtual) {
    throw new Error(
      'Account type mismatch: selected Demo account did not verify as virtual.'
    );
  }

  if (c.account_type === 'real' && !real) {
    throw new Error(
      'Account type mismatch: selected Real account did not verify as real.'
    );
  }

  if (
    c.account_type === 'real' &&
    (!bot.live_approved ||
      process.env.LIVE_TRADING_ENABLED !== 'true')
  ) {
    throw new Error(
      'Real trading is locked. Explicit bot approval and the server live-trading gate are both required.'
    );
  }

  if (c.account_type === 'demo' && bot.mode !== 'demo') {
    throw new Error('Bot mode/account mismatch.');
  }

  if (c.account_type === 'real' && bot.mode !== 'live') {
    throw new Error('Bot mode/account mismatch.');
  }

  const otpR = await fetch(
    `${API}/trading/v1/options/accounts/${encodeURIComponent(c.account_id)}/otp`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        accept: 'application/json'
      }
    }
  );

  const otp = await otpR.json().catch(() => ({}));

  if (!otpR.ok || !otp.data?.url) {
    throw new Error(
      'Could not create the selected Deriv trading session.'
    );
  }

  const { createSession } = require('./deriv-adapter');
  const session = await createSession(otp.data.url);

  return {
    session,
    currency: String(account.currency || ''),
    balance: Number.isFinite(Number(account.balance))
      ? Number(account.balance)
      : null
  };
}

async function updateOpenTrades(db, bot, ctx) {
  const { openContract } = require('./deriv-adapter');

  const q = await db.query(
    "SELECT * FROM bot_execution_trades WHERE bot_id=$1 AND status='open' ORDER BY created_at",
    [bot.id]
  );

  for (const t of q.rows) {
    try {
      const r = await openContract(ctx.session, t.contract_id);
      const p = r.proposal_open_contract;

      if (!p) continue;

      const sold =
        Boolean(p.is_sold) ||
        ['won', 'lost', 'sold'].includes(
          String(p.status || '').toLowerCase()
        );

      if (sold) {
        const profit = Number(p.profit || 0);
        const status =
          profit > 0 ? 'won' :
          profit < 0 ? 'lost' : 'sold';

        await db.query(
          `UPDATE bot_execution_trades
           SET status=$1,
               profit=$2,
               closed_at=CASE
                 WHEN $3::numeric>0 THEN to_timestamp($3::numeric)
                 ELSE now()
               END,
               last_checked_at=now()
           WHERE id=$4`,
          [status, profit, Number(p.sell_time || 0), t.id]
        );

        await db.query(
          `INSERT INTO trade_positions(
            user_id,account_key,provider,external_position_id,
            symbol,side,quantity,entry_price,exit_price,
            realized_pnl,current_pnl,status,opened_at,closed_at
          )
          VALUES(
            $1,$2,'deriv',$3,$4,$5,$6,$7,$8,$9,0,
            'closed',COALESCE($10,now()),now()
          )
          ON CONFLICT DO NOTHING`,
          [
            bot.user_id,
            t.account_id,
            t.contract_id,
            t.symbol,
            t.side,
            Number(t.stake),
            Number(t.buy_price || 0),
            Number(p.sell_price || 0),
            profit,
            t.opened_at
          ]
        );

        await db.query(
          "INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'deriv_contract_closed',$2)",
          [
            bot.id,
            JSON.stringify({
              contract_id: t.contract_id,
              status,
              profit,
              currency: t.currency
            })
          ]
        );
      } else {
        await db.query(
          `UPDATE bot_execution_trades
           SET last_checked_at=now(),
               status=CASE
                 WHEN status='unknown' THEN 'open'
                 ELSE status
               END
           WHERE id=$1`,
          [t.id]
        );
      }
    } catch (e) {
      await db.query(
        'UPDATE bot_execution_trades SET last_checked_at=now(),error_message=$1 WHERE id=$2',
        [String(e.message).slice(0, 500), t.id]
      );
    }
  }
}

async function executeSignal(db, bot, ctx, side, signalTime) {
  const { getProposal, buy } = require('./deriv-adapter');

  const params = bot.parameters || {};
  const risk = bot.risk_config || {};

  const stakeCfg = Number(params.stake ?? risk.stake ?? 1);
  const riskPct = Number(risk.risk_pct ?? 0.5);
  const maxStake = Number(risk.max_stake ?? stakeCfg);

  if (
    !Number.isFinite(stakeCfg) ||
    stakeCfg <= 0 ||
    !Number.isFinite(maxStake) ||
    maxStake <= 0 ||
    !Number.isFinite(riskPct) ||
    riskPct <= 0 ||
    riskPct > 1
  ) {
    throw new Error('Invalid bot stake or risk settings.');
  }

  const gq = await db.query(
    'SELECT * FROM guardian_configs WHERE user_id=$1 AND account_key=$2 AND enabled=true',
    [bot.user_id, bot.account_id]
  );

  const g = gq.rows[0];

  if (!g || Number(g.reference_equity) <= 0) {
    throw new Error(
      'Guardian must be enabled with a positive reference balance before this bot can trade.'
    );
  }

  if (g.halted) {
    throw new Error(
      `Guardian halted this account: ${g.halt_reason || 'manual hold'}`
    );
  }

  const open = await db.query(
    `SELECT count(*)::int n
     FROM bot_execution_trades
     WHERE user_id=$1
       AND account_id=$2
       AND status IN ('pending','open','unknown')`,
    [bot.user_id, bot.account_id]
  );

  if (Number(open.rows[0].n) >= Number(g.max_open_positions)) {
    throw new Error('Guardian maximum open positions reached.');
  }

  const day = await db.query(
    `SELECT COALESCE(sum(profit),0)::float pnl
     FROM bot_execution_trades
     WHERE user_id=$1
       AND account_id=$2
       AND closed_at>=date_trunc('day',now())`,
    [bot.user_id, bot.account_id]
  );

  const lossLimit =
    Number(g.reference_equity) *
    Number(g.max_daily_loss_pct) / 100;

  if (Number(day.rows[0].pnl) <= -lossLimit) {
    await db.query(
      `UPDATE guardian_configs
       SET halted=true,
           halt_reason='Daily loss limit reached by bot execution',
           updated_at=now()
       WHERE id=$1`,
      [g.id]
    );

    await db.query(
      `UPDATE bot_configs
       SET status='paused',updated_at=now()
       WHERE user_id=$1
         AND account_id=$2
         AND status='running'`,
      [bot.user_id, bot.account_id]
    );

    throw new Error(
      'Guardian daily loss limit reached. Account bots paused.'
    );
  }

  const cap =
    Number(g.reference_equity) *
    Math.min(Number(g.max_notional_pct), 100) / 100;

  const riskCap =
    Number(g.reference_equity) * riskPct / 100;

  const balanceCap =
    Number.isFinite(ctx.balance) ? ctx.balance : 0;

  const stake = Math.floor(
    Math.min(stakeCfg, maxStake, cap, riskCap, balanceCap) * 1e8
  ) / 1e8;

  if (stake <= 0) {
    throw new Error('Stake is zero after Guardian risk limits.');
  }

  if (!ctx.currency) {
    throw new Error('Deriv did not return the account currency.');
  }

  const contractType = side === 'LONG' ? 'CALL' : 'PUT';
  const duration = Number(params.duration ?? 5);
  const unit = String(params.duration_unit || 't');

  if (
    !Number.isInteger(duration) ||
    duration < 1 ||
    duration > 86400 ||
    !['s', 'm', 'h', 'd', 't'].includes(unit)
  ) {
    throw new Error('Invalid contract duration.');
  }

  const ins = await db.query(
    `INSERT INTO bot_execution_trades(
      bot_id,user_id,connection_id,account_id,account_type,
      symbol,side,contract_type,signal_time,stake,currency,status
    )
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending')
    ON CONFLICT(bot_id,signal_time) DO NOTHING
    RETURNING id`,
    [
      bot.id,
      bot.user_id,
      bot.connection_id,
      bot.account_id,
      bot.mode === 'demo' ? 'demo' : 'real',
      bot.symbol,
      side,
      contractType,
      signalTime,
      stake,
      ctx.currency
    ]
  );

  if (!ins.rows[0]) {
    return { skipped: 'Signal already processed' };
  }

  let buySubmitted = false;

  try {
    const proposal = await getProposal(
      ctx.session,
      {
        underlying_symbol: bot.symbol,
        contract_type: contractType,
        currency: ctx.currency,
        amount: stake,
        basis: 'stake',
        duration,
        duration_unit: unit
      }
    );

    const p = proposal.proposal;

    if (
      !p?.id ||
      !Number.isFinite(Number(p.ask_price)) ||
      Number(p.ask_price) <= 0
    ) {
      throw new Error(
        'Deriv returned an invalid contract proposal.'
      );
    }

    const maxPrice = Number(p.ask_price);
    buySubmitted = true;

    const bought = await buy(ctx.session, p.id, maxPrice);
    const b = bought.buy;

    if (!b?.contract_id) {
      throw new Error('Deriv did not confirm a contract ID.');
    }

    await db.query(
      `UPDATE bot_execution_trades
       SET proposal_id=$1,
           contract_id=$2,
           buy_price=$3,
           payout=$4,
           status='open',
           opened_at=now(),
           last_checked_at=now()
       WHERE id=$5`,
      [
        String(p.id),
        String(b.contract_id),
        Number(b.buy_price || maxPrice),
        Number(b.payout || p.payout || 0),
        ins.rows[0].id
      ]
    );

    await db.query(
      "INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'deriv_contract_opened',$2)",
      [
        bot.id,
        JSON.stringify({
          contract_id: b.contract_id,
          account_type: bot.mode === 'demo' ? 'demo' : 'real',
          account_id: bot.account_id,
          symbol: bot.symbol,
          side,
          stake,
          currency: ctx.currency,
          contract_type: contractType,
          duration,
          duration_unit: unit
        })
      ]
    );

    return {
      opened: true,
      contract_id: b.contract_id
    };
  } catch (e) {
    await db.query(
      `UPDATE bot_execution_trades
       SET status=$1,
           error_message=$2,
           closed_at=CASE
             WHEN $1='rejected' THEN now()
             ELSE NULL
           END
       WHERE id=$3`,
      [
        buySubmitted ? 'unknown' : 'rejected',
        String(e.message).slice(0, 500),
        ins.rows[0].id
      ]
    );

    throw e;
  }
}

async function runDerivBotCycle(db) {
  const { rows: bots } = await db.query(
    `SELECT b.*,row_to_json(c) AS connection
     FROM bot_configs b
     LEFT JOIN broker_connections c ON c.id=b.connection_id
     WHERE b.status='running'
       AND b.mode IN ('demo','live')
       AND b.provider='deriv'
     ORDER BY b.created_at
     LIMIT 100`
  );

  let processed = 0;

  for (const bot of bots) {
    let ctx = null;

    try {
      bot.connection = bot.connection || null;
      ctx = await brokerContext(bot);

      await updateOpenTrades(db, bot, ctx);

      const timeframe = String(
        bot.parameters?.timeframe || '1m'
      );

      const q = await db.query(
        `SELECT time,open,high,low,close
         FROM market_candles
         WHERE symbol=$1 AND timeframe=$2
         ORDER BY time DESC
         LIMIT 250`,
        [bot.symbol, timeframe]
      );

      const candles = q.rows.reverse().map(c => ({
        time: Math.floor(new Date(c.time).getTime() / 1000),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close)
      }));

      if (candles.length >= 30) {
        const latest = signals(candles).at(-1);
        const side = strategySide(bot.strategy, latest);

        if (side) {
          const result = await executeSignal(
            db,
            bot,
            ctx,
            side,
            q.rows[0].time
          );

          if (result.opened) processed++;
        }
      }

      await db.query(
        'UPDATE bot_configs SET last_heartbeat=now() WHERE id=$1',
        [bot.id]
      );
    } catch (e) {
      await db.query(
        'UPDATE bot_configs SET last_heartbeat=now() WHERE id=$1',
        [bot.id]
      ).catch(() => {});

      await db.query(
        "INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'execution_error',$2)",
        [
          bot.id,
          JSON.stringify({
            message: String(e.message).slice(0, 500),
            mode: bot.mode,
            account_id: bot.account_id
          })
        ]
      ).catch(() => {});
    } finally {
      if (ctx?.session) ctx.session.close();
    }
  }

  return { processed };
}

async function runPaperBotCycle(db) {
  const { rows: bots } = await db.query(
    "SELECT * FROM bot_configs WHERE status='running' AND mode='paper' ORDER BY created_at LIMIT 100"
  );

  let processed = 0;

  for (const bot of bots) {
    try {
      const timeframe = String(
        bot.parameters?.timeframe || '1m'
      );

      const q = await db.query(
        `SELECT time,open,high,low,close
         FROM market_candles
         WHERE symbol=$1 AND timeframe=$2
         ORDER BY time DESC
         LIMIT 250`,
        [bot.symbol, timeframe]
      );

      const candles = q.rows.reverse().map(c => ({
        time: Math.floor(new Date(c.time).getTime() / 1000),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close)
      }));

      if (candles.length < 30) {
        await db.query(
          'UPDATE bot_configs SET last_heartbeat=now() WHERE id=$1',
          [bot.id]
        );
        continue;
      }

      const latest = signals(candles);
      const lastSignal = latest.at(-1);
      const side = strategySide(bot.strategy, lastSignal);
      const last = candles.at(-1);

      const risk = bot.risk_config || {};
      const stopPct = Number(risk.stop_pct || 0.5) / 100;
      const targetPct = Number(risk.target_pct || 1) / 100;

      const open = await db.query(
        "SELECT * FROM bot_positions WHERE bot_id=$1 AND status='open'",
        [bot.id]
      );

      for (const p of open.rows) {
        const exit = p.side === 'LONG'
          ? (
            last.close <= Number(p.stop_price) ? 'stop' :
            last.close >= Number(p.target_price) ? 'target' : null
          )
          : (
            last.close >= Number(p.stop_price) ? 'stop' :
            last.close <= Number(p.target_price) ? 'target' : null
          );

        if (exit) {
          const pnl =
            (last.close - Number(p.entry_price)) *
            (p.side === 'LONG' ? 1 : -1) *
            Number(p.quantity);

          await db.query(
            `UPDATE bot_positions
             SET status='closed',
                 exit_price=$1,
                 realized_pnl=$2,
                 closed_at=now(),
                 close_reason=$3
             WHERE id=$4`,
            [last.close, pnl, exit, p.id]
          );

          await db.query(
            "INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'paper_position_closed',$2)",
            [
              bot.id,
              JSON.stringify({
                symbol: bot.symbol,
                side: p.side,
                exit: last.close,
                pnl,
                reason: exit
              })
            ]
          );
        }
      }

      if (side && !open.rows.length) {
        const equity = Number(risk.paper_equity || 10000);
        const riskPct = Number(risk.risk_pct || 0.5);
        const distance = last.close * stopPct;
        const riskCash = equity * riskPct / 100;

        const quantity = Math.max(
          0,
          Math.floor((riskCash / distance) * 1e6) / 1e6
        );

        if (quantity > 0) {
          const stop = side === 'LONG'
            ? last.close - distance
            : last.close + distance;

          const target = side === 'LONG'
            ? last.close + last.close * targetPct
            : last.close - last.close * targetPct;

          await db.query(
            `INSERT INTO bot_positions(
              bot_id,user_id,symbol,side,entry_price,
              stop_price,target_price,quantity,status
            )
            VALUES($1,$2,$3,$4,$5,$6,$7,$8,'open')`,
            [
              bot.id,
              bot.user_id,
              bot.symbol,
              side,
              last.close,
              stop,
              target,
              quantity
            ]
          );

          await db.query(
            "INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'paper_position_opened',$2)",
            [
              bot.id,
              JSON.stringify({
                symbol: bot.symbol,
                side,
                entry: last.close,
                stop,
                target,
                quantity,
                signal: lastSignal
              })
            ]
          );
        }
      }

      await db.query(
        'UPDATE bot_configs SET last_heartbeat=now() WHERE id=$1',
        [bot.id]
      );

      processed++;
    } catch (e) {
      await db.query(
        "UPDATE bot_configs SET status='error',updated_at=now() WHERE id=$1",
        [bot.id]
      );

      await db.query(
        "INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'worker_error',$2)",
        [
          bot.id,
          JSON.stringify({ message: e.message })
        ]
      ).catch(() => {});
    }
  }

  return { processed };
}

async function runBotCycle(db) {
  const paper = await runPaperBotCycle(db);
  const deriv = await runDerivBotCycle(db);

  return {
    processed: paper.processed + deriv.processed,
    paper: paper.processed,
    deriv: deriv.processed
  };
}

module.exports = {
  runBotCycle,
  runPaperBotCycle,
  runDerivBotCycle,
  strategySide
};
