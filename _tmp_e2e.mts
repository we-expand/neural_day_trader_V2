import { backtestDataService } from '/Users/clebercouto/Projects/we-expand/Neural-Day-Trader/src/app/services/BacktestDataService';
import { runBacktest } from '/Users/clebercouto/Projects/we-expand/Neural-Day-Trader/src/app/services/strategy/BacktestEngine';
const t=Date.now(); const s=()=>((Date.now()-t)/1000).toFixed(0)+'s';
const r=await backtestDataService.fetchHistoricalData('SPX500', new Date('2025-12-08'), new Date('2026-12-08'), '1m', (n,f,i)=>console.log(s(),'parte',i?.part,'/',i?.parts,'candles',n));
console.log(s(),'FIM',r.totalCandles,new Date(r.startTime).toISOString(),new Date(r.endTime).toISOString());
const src=(await import('fs')).readFileSync('/private/tmp/claude-501/s/916730501460/scratchpad/spx.ts','utf8'); const st=eval('('+src.slice(src.indexOf('const strategy:any = ')+21, src.indexOf('async function get')).trim().replace(/;$/,'')+')');
for (const h of [undefined,{enabled:true,startTime:'09:00',endTime:'18:00'}]) { const b=runBacktest(r.candles as any,st,'SPX500','both',100,0.001247,h); console.log(h?'09-18h':'24h',b.trades.length,'trades final',b.finalEquity.toFixed(2)); }
