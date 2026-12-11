import fs from "fs";
for (const s of ["BTCUSDT","ETHUSDT"]) {
  let out=[], start=Date.UTC(2022,11,1);
  while (start < Date.now()) {
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${s}&interval=1h&startTime=${start}&limit=1000`).then(r=>r.json());
    if (!Array.isArray(r)||!r.length) break;
    out.push(...r.map(k=>[k[0],+k[1],+k[2],+k[3],+k[4]])); start=r[r.length-1][0]+3600e3;
  }
  fs.writeFileSync(`${process.argv[2]}/${s}.json`, JSON.stringify(out)); console.log(s,out.length);
}
