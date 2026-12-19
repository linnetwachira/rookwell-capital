'use strict';
// Persistent strategy worker. It executes paper positions only; live broker execution is intentionally isolated.
const {signals}=require('./strategies');
async function runBotCycle(db){
 const {rows:bots}=await db.query("SELECT * FROM bot_configs WHERE status='running' AND mode='paper' ORDER BY created_at LIMIT 100");let processed=0;
 for(const bot of bots){
  try{
   const timeframe=String(bot.parameters?.timeframe||'1m');
   const q=await db.query('SELECT time,open,high,low,close FROM market_candles WHERE symbol=$1 AND timeframe=$2 ORDER BY time DESC LIMIT 250',[bot.symbol,timeframe]);
   const candles=q.rows.reverse().map(c=>({time:Math.floor(new Date(c.time).getTime()/1000),open:Number(c.open),high:Number(c.high),low:Number(c.low),close:Number(c.close)}));
   if(candles.length<30){await db.query('UPDATE bot_configs SET last_heartbeat=now() WHERE id=$1',[bot.id]);continue;}
   const latest=signals(candles).at(-1),strategy=String(bot.strategy||'').toLowerCase();let side=null;
   if(strategy.includes('ema')||strategy.includes('trend'))side=latest.trend==='LONG'?'LONG':latest.trend==='SHORT'?'SHORT':null;
   else if(strategy.includes('break'))side=latest.breakout==='LONG'?'LONG':latest.breakout==='SHORT'?'SHORT':null;
   else if(strategy.includes('rsi'))side=latest.reversal==='WATCH_LONG'?'LONG':latest.reversal==='WATCH_SHORT'?'SHORT':null;
   const last=candles.at(-1),risk=bot.risk_config||{},stopPct=Number(risk.stop_pct||0.5)/100,targetPct=Number(risk.target_pct||1)/100;
   const open=await db.query("SELECT * FROM bot_positions WHERE bot_id=$1 AND status='open'",[bot.id]);
   for(const p of open.rows){const exit=p.side==='LONG'?(last.close<=Number(p.stop_price)?'stop':last.close>=Number(p.target_price)?'target':null):(last.close>=Number(p.stop_price)?'stop':last.close<=Number(p.target_price)?'target':null);
    if(exit){const pnl=(last.close-Number(p.entry_price))*(p.side==='LONG'?1:-1)*Number(p.quantity);await db.query("UPDATE bot_positions SET status='closed',exit_price=$1,realized_pnl=$2,closed_at=now(),close_reason=$3 WHERE id=$4",[last.close,pnl,exit,p.id]);await db.query("INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'paper_position_closed',$2)",[bot.id,JSON.stringify({symbol:bot.symbol,side:p.side,exit:last.close,pnl,reason:exit})]);}
   }
   if(side&&!open.rows.length){const equity=Number(risk.paper_equity||10000),riskPct=Number(risk.risk_pct||0.5),distance=last.close*stopPct,riskCash=equity*riskPct/100,quantity=Math.max(0,Math.floor((riskCash/distance)*1e6)/1e6);
    if(quantity>0){const stop=side==='LONG'?last.close-distance:last.close+distance,target=side==='LONG'?last.close+last.close*targetPct:last.close-last.close*targetPct;
     await db.query("INSERT INTO bot_positions(bot_id,user_id,symbol,side,entry_price,stop_price,target_price,quantity,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'open')",[bot.id,bot.user_id,bot.symbol,side,last.close,stop,target,quantity]);
     await db.query("INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'paper_position_opened',$2)",[bot.id,JSON.stringify({symbol:bot.symbol,side,entry:last.close,stop,target,quantity,signal:latest})]);
    }
   }
   await db.query('UPDATE bot_configs SET last_heartbeat=now() WHERE id=$1',[bot.id]);processed++;
  }catch(e){await db.query("UPDATE bot_configs SET status='error',updated_at=now() WHERE id=$1",[bot.id]);await db.query("INSERT INTO bot_events(bot_id,event_type,payload) VALUES($1,'worker_error',$2)",[bot.id,JSON.stringify({message:e.message})]).catch(()=>{});}
 }
 return {processed};
}
module.exports={runBotCycle};
