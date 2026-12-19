'use strict';
const providers={deriv:{assetClasses:['derived','forex','commodities','crypto-contracts'],availability:'connected-adapter'},oanda:{assetClasses:['spot-forex','commodities','indices','cfd'],availability:'adapter-not-installed'},alpaca:{assetClasses:['equities','etfs','crypto'],availability:'adapter-not-installed'},binance:{assetClasses:['crypto-spot','crypto-futures'],availability:'adapter-not-installed'},interactive_brokers:{assetClasses:['equities','options','futures','forex'],availability:'adapter-not-installed'}};
function listProviders(){return Object.entries(providers).map(([id,v])=>({id,...v}));}
module.exports={listProviders,getProvider:id=>providers[id]||null};
