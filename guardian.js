'use strict';
const {assessTrade}=require('./risk');
async function assertTradeAllowed(db,{userId,accountKey,equity,entry,stop,openPositions=0,dailyPnl=0,riskPct=.5}){
 const q=await db.query('SELECT * FROM guardian_configs WHERE user_id=$1 AND account_key=$2 AND enabled=true',[userId,accountKey]);
 const c=q.rows[0]; if(c?.halted) throw new Error(`Guardian halted this account: ${c.halt_reason||'manual hold'}`);
 const r=assessTrade({equity:Number(equity),entry:Number(entry),stop:Number(stop),openPositions,dailyPnl,riskPct,maxDailyLossPct:Number(c?.max_daily_loss_pct||2),maxOpenPositions:Number(c?.max_open_positions||2),maxNotionalPct:Number(c?.max_notional_pct||20)});
 if(!r.allowed)throw new Error(r.reason);return r;
}
async function evaluateAccount(db,userId,accountKey){
 const q=await db.query('SELECT * FROM guardian_configs WHERE user_id=$1 AND account_key=$2 AND enabled=true',[userId,accountKey]);if(!q.rows[0])return {enabled:false,halted:false};
 const c=q.rows[0],p=await db.query("SELECT COALESCE(sum(realized_pnl),0)::float pnl FROM trade_positions WHERE user_id=$1 AND account_key=$2 AND closed_at>=date_trunc('day',now())",[userId,accountKey]);
 const pnl=Number(p.rows[0].pnl),limit=Number(c.reference_equity)*Number(c.max_daily_loss_pct)/100;let halted=Boolean(c.halted);
 if(Number(c.reference_equity)>0&&pnl<=-limit&&!halted){await db.query("UPDATE guardian_configs SET halted=true,halt_reason='Daily loss limit reached',updated_at=now() WHERE id=$1",[c.id]);await db.query("UPDATE bot_configs SET status='paused',updated_at=now() WHERE user_id=$1 AND account_id=$2 AND status='running'",[userId,accountKey]);halted=true;}
 return {enabled:true,halted,realizedPnl:pnl,lossLimit:limit,reason:halted?c.halt_reason:null};
}
module.exports={assertTradeAllowed,evaluateAccount};
