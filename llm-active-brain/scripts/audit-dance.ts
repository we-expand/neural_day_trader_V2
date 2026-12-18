// Quantas entradas recentes respeitaram a dança dos tempos (judgeDance), só com velas até o instante da entrada.
// Uso: npx tsx scripts/audit-dance.ts trades.json   (array de {symbol, side, created_at, pnl})
import "dotenv/config";
import { readFileSync } from "node:fs";
import { config } from "../src/config.js";
import { judgeDance, readDance, groupCandles, type DanceCandle } from "../src/timeframeDance.js";

type C = DanceCandle & { t: number };
const cache = new Map<string, C[]>();
async function candles(symbol: string, timeframe = "5m"): Promise<C[]> {
  const key = symbol + timeframe;
  if (cache.has(key)) return cache.get(key)!;
  const res = await fetch(`${config.neuralSupabaseUrl}/functions/v1/server/mt5-candles`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.neuralSupabaseAnonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ symbol, timeframe, limit: timeframe === "5m" ? 2000 : 1000 }),
    signal: AbortSignal.timeout(30000),
  });
  const j: any = res.ok ? await res.json() : {};
  const out: C[] = j.source === "SIMULATED" ? [] : (j.candles ?? []).map((x: any) => {
    const raw = x.timestamp ?? x.time ?? x.openTime;
    const t = typeof raw === "string" ? Date.parse(raw) : raw < 1e12 ? raw * 1000 : raw;
    return { t, high: +x.high, low: +x.low, close: +x.close };
  }).sort((a: C, b: C) => a.t - b.t);
  cache.set(key, out);
  return out;
}
const trades = JSON.parse(readFileSync(process.argv[2], "utf8"));
const tot = { ok: [0, 0, 0], fora: [0, 0, 0] }; // n, ganhos, líquido
let semDado = 0, contra1h = 0;
for (const tr of trades) {
  const at = Date.parse(tr.created_at);
  const c = (await candles(tr.symbol)).filter((x) => x.t <= at - 5 * 60000);
  const hour = Math.floor(at / 3600000) * 3600000;
  const forming = c.filter((x) => x.t >= hour);
  const h1 = (await candles(tr.symbol, "1H")).filter((x) => x.t < hour);
  if (forming.length) h1.push({ t: hour, high: Math.max(...forming.map((x) => x.high)), low: Math.min(...forming.map((x) => x.low)), close: forming[forming.length - 1].close });
  const r = { "5m": c.length && c[c.length - 1].t > at - 3600000 ? readDance(c) : null, "1H": readDance(h1), "4H": readDance(groupCandles(h1 as C[], (x) => (x as C).t, 240)) };
  if (!r["5m"] || !r["1H"] || !r["4H"]) { semDado++; continue; }
  const v = judgeDance(tr.side, r);
  if (r["1H"].dir !== (tr.side === "LONG" ? "SUBINDO" : "CAINDO")) contra1h++;
  const b = v.ok ? tot.ok : tot.fora;
  b[0]++; if (tr.pnl != null) { if (+tr.pnl > 0) b[1]++; b[2] += +tr.pnl; }
  console.log(tr.created_at.slice(5, 16), tr.symbol, tr.side, `5m ${r["5m"].dir} ${r["5m"].k} | 1H ${r["1H"].dir} | 4H ${r["4H"].dir}`, v.ok ? "OK" : "FORA", tr.pnl == null ? "aberta" : (+tr.pnl).toFixed(2));
}
console.log({ dentro: tot.ok, fora: tot.fora, contra1h, semDado });
process.exit(0);
