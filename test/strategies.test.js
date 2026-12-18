'use strict';const test=require('node:test');const assert=require('node:assert/strict');const {signals}=require('../lib/strategies');
test('strategy engine returns one aligned signal per candle',()=>{const c=Array.from({length:80},(_,i)=>({open:100+i,high:102+i,low:99+i,close:101+i}));const s=signals(c);assert.equal(s.length,c.length);assert.ok(['LONG','SHORT','HOLD'].includes(s.at(-1).trend));});
test('strategy engine rejects short history',()=>assert.throws(()=>signals([]),/30/));
