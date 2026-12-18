'use strict';const test=require('node:test');const assert=require('node:assert/strict');const {runBacktest,validateCandles}=require('../lib/backtest');
function sample(){return Array.from({length:150},(_,i)=>{const close=100+Math.sin(i/5)*2+i*.08;return{time:i,open:close-.2,high:close+.6,low:close-.6,close};});}
test('backtest returns separated in-sample and out-of-sample metrics',()=>{const r=runBacktest(sample());assert.ok(r.summary.trades>=0);assert.ok(r.summary.outOfSample);assert.equal(r.assumptions.entryTiming,'next candle open');});
test('backtest rejects invalid OHLC',()=>{const c=sample();c[0].high=1;assert.throws(()=>validateCandles(c),/inconsistent/);});
test('backtest rejects too little data',()=>assert.throws(()=>runBacktest(sample().slice(0,20)),/60/));
