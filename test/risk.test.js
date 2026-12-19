'use strict';const test=require('node:test');const assert=require('node:assert/strict');const {assessTrade}=require('../lib/risk');
test('risk engine sizes within risk and notional caps',()=>{const r=assessTrade({equity:10000,entry:100,stop:98});assert.equal(r.allowed,true);assert.ok(r.notional<=2000);});
test('daily loss circuit breaker blocks new risk',()=>{const r=assessTrade({equity:1000,entry:10,stop:9,dailyPnl:-20});assert.equal(r.allowed,false);assert.match(r.reason,/Daily loss/);});
test('open position limit blocks additional exposure',()=>assert.equal(assessTrade({equity:1000,entry:10,stop:9,openPositions:2}).allowed,false));
