'use strict';
const WebSocket=require('ws');
const ENDPOINT='wss://api.derivws.com/trading/v1/options/ws/public';
function startDerivMarketFeed(pool,opts={}){
 const symbols=(opts.symbols||process.env.DERIV_MARKET_SYMBOLS||'R_100,frxEURUSD,cryBTCUSD').split(',').map(s=>s.trim()).filter(Boolean);
 let stopped=false,ws=null,retry=1000,timer=null;
 const send=(payload)=>{if(ws&&ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(payload));};
 function connect(){if(stopped)return;ws=new WebSocket(ENDPOINT);ws.on('open',()=>{retry=1000;send({active_symbols:'brief',req_id:1});});
  ws.on('message',async raw=>{let msg;try{msg=JSON.parse(raw.toString())}catch{return}
   if(msg.msg_type==='active_symbols'&&Array.isArray(msg.active_symbols)){const available=new Set(msg.active_symbols.map(s=>s.symbol));for(const symbol of symbols){if(!available.has(symbol)){console.warn(`[market-feed] ${symbol} is not currently available on Deriv`);continue;}send({ticks_history:symbol,style:'candles',granularity:60,count:500,end:'latest',req_id:Math.floor(Math.random()*1e9)});send({ticks:symbol,subscribe:1});}}
   if(msg.msg_type==='candles'&&Array.isArray(msg.candles)){const symbol=msg.echo_req?.ticks_history;if(!symbol)return;const client=await pool.connect();try{await client.query('BEGIN');for(const c of msg.candles){const time=new Date(Number(c.epoch)*1000);await client.query('INSERT INTO market_candles(symbol,timeframe,time,open,high,low,close,volume,source) VALUES($1,\'1m\',$2,$3,$4,$5,$6,0,\'deriv-public-history\') ON CONFLICT(symbol,timeframe,time) DO NOTHING',[symbol,time,Number(c.open),Number(c.high),Number(c.low),Number(c.close)]);}await client.query('COMMIT')}catch(e){await client.query('ROLLBACK');console.error('[market-feed] history store:',e.message)}finally{client.release()}}
   if(msg.msg_type==='tick'&&msg.tick){const t=msg.tick,symbol=t.symbol,price=Number(t.quote),epoch=Number(t.epoch);if(!symbols.includes(symbol)||!Number.isFinite(price)||!Number.isFinite(epoch))return;const bucket=Math.floor(epoch/60)*60,time=new Date(bucket*1000);try{await pool.query(`INSERT INTO market_candles(symbol,timeframe,time,open,high,low,close,volume,source) VALUES($1,'1m',$2,$3,$3,$3,$3,0,'deriv-public-ticks') ON CONFLICT(symbol,timeframe,time) DO UPDATE SET high=GREATEST(market_candles.high,EXCLUDED.close),low=LEAST(market_candles.low,EXCLUDED.close),close=EXCLUDED.close,source='deriv-public-ticks'`,[symbol,time,price])}catch(e){console.error('[market-feed] tick store:',e.message)}}
  });
  ws.on('close',()=>schedule());ws.on('error',e=>{console.error('[market-feed] socket:',e.message);try{ws.close()}catch{}});
 }
 function schedule(){if(stopped)return;clearTimeout(timer);timer=setTimeout(connect,retry);retry=Math.min(retry*2,30000)}
 connect();return ()=>{stopped=true;clearTimeout(timer);if(ws)ws.close()};
}
module.exports={startDerivMarketFeed};
