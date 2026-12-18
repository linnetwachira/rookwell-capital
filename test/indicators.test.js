'use strict';const test=require('node:test');const assert=require('node:assert/strict');const I=require('../lib/indicators');
test('SMA and EMA return aligned values',()=>{assert.deepEqual(I.sma([1,2,3,4],2),[null,1.5,2.5,3.5]);assert.equal(I.ema([1,2,3,4],3)[2],2);});
test('RSI detects uninterrupted gains',()=>{const x=Array.from({length:20},(_,i)=>i+1);assert.equal(I.rsi(x,14).at(-1),100);});
test('Bollinger bands contain the mean',()=>{const b=I.bollinger(Array.from({length:20},(_,i)=>i+1),20).at(-1);assert.ok(b.upper>b.middle&&b.middle>b.lower);});
test('invalid indicator inputs are rejected',()=>assert.throws(()=>I.ema([1],14),/at least/));
