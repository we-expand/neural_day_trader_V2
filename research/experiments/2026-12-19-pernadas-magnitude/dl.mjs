// Baixa klines publicas da Binance (spot, sem chave) com paginacao. Salva em data/.
import { writeFileSync } from "node:fs";
const jobs = [
  { symbol: "BTCUSDT", interval: "1h", days: 730 },
  { symbol: "ETHUSDT", interval: "1h", days: 730 },
  { symbol: "BTCUSDT", interval: "15m", days: 365 },
  { symbol: "ETHUSDT", interval: "15m", days: 365 },
];
const stepMs = { "1h": 3600_000, "15m": 900_000 };
async function fetchAll({ symbol, interval, days }) {
  const end = Date.now();
  let start = end - days * 86400_000;
  const out = [];
  while (start < end) {
    const url = `https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=${interval}&startTime=${start}&limit=1000`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${symbol} ${interval}: HTTP ${res.status}`);
    const rows = await res.json();
    if (!rows.length) break;
    for (const r of rows) out.push({ t: r[0], o: +r[1], h: +r[2], l: +r[3], c: +r[4] });
    start = rows[rows.length - 1][0] + stepMs[interval];
    await new Promise((r) => setTimeout(r, 120));
  }
  // remove o candle ainda em formacao (ultimo, se fechamento > agora)
  const agora = Date.now();
  return out.filter((k) => k.t + stepMs[interval] <= agora);
}
for (const j of jobs) {
  const candles = await fetchAll(j);
  const file = `data/${j.symbol}_${j.interval}.json`;
  writeFileSync(file, JSON.stringify(candles));
  console.log(file, candles.length, new Date(candles[0].t).toISOString(), "->", new Date(candles.at(-1).t).toISOString());
}
