import "dotenv/config";
import { getDeepCandles } from "../src/atr.js";
const ema=(a:number[],n:number)=>{const k=2/(n+1);const o=[a[0]];for(let i=1;i<a.length;i++)o.push(a[i]*k+o[i-1]*(1-k));return o};
const brt=(t:number)=>new Date(t<1e12?t*1000:t).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",hour:"2-digit",minute:"2-digit"});
for (const [s,at] of [["XAUUSD","2026-11-30T11:23:59Z"],["SPX500","2026-11-30T11:27:59Z"]] as const) {
  for (const tf of ["1m","15m","1H"] as const) {
    const c:any[] = (await getDeepCandles(s,tf,300)) ?? [];
    if(!c.length){console.log(s,tf,"sem velas");continue}
    const time=(x:any)=>{const t=x.timestamp??x.time??x.openTime;return typeof t==="string"?Date.parse(t):t<1e12?t*1000:t};
    let cs=c.filter(x=>time(x)<=Date.parse(at));
    if(tf==="1m"){ const m=new Map<number,any>(); for(const x of cs) m.set(Math.floor(time(x)/300000), {...x,timestamp:Math.floor(time(x)/300000)*300000,time:undefined}); cs=[...m.values()]; }
    const cl=cs.map(x=>x.close); if(cl.length<35){console.log(s,tf,"poucas",cl.length);continue}
    const f=ema(cl,12),sl=ema(cl,26),macd=f.map((v,i)=>v-sl[i]),sig=ema(macd,9);
    console.log(s,tf==="1m"?"5m(de 1m)":tf);
    for(let i=cl.length-7;i<cl.length;i++) console.log("  ",brt(time(cs[i])),"macd",macd[i].toFixed(3),"sinal",sig[i].toFixed(3),"hist",(macd[i]-sig[i]).toFixed(3));
  }
}
process.exit(0);
