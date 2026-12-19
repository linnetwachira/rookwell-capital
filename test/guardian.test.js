'use strict';
const test=require('node:test');const assert=require('node:assert/strict');const {assertTradeAllowed}=require('../lib/guardian');
test('Guardian refuses trades when account is manually halted',async()=>{const db={query:async()=>({rows:[{halted:true,halt_reason:'Emergency stop'}]})};await assert.rejects(()=>assertTradeAllowed(db,{userId:'u',accountKey:'a',equity:10000,entry:100,stop:99}),/Emergency stop/)});
test('Guardian applies configured risk sizing when account is clear',async()=>{const db={query:async()=>({rows:[{halted:false,max_daily_loss_pct:2,max_open_positions:2,max_notional_pct:20}]})};const r=await assertTradeAllowed(db,{userId:'u',accountKey:'a',equity:10000,entry:100,stop:99});assert.equal(r.allowed,true);assert.ok(r.quantity>0)});
