import { createClient } from "@supabase/supabase-js";
import { config } from "../src/config.js";
// Varredura TEMPORARIA (03/12): gestao de saida (breakeven/trailing) sobre entradas reais da LLM desde 26/11. Somente leitura.
const TF = 5 * 60_000, HORIZON = 24 * 60 * 60_000;
const sb = createClient(config.neuralSupabaseUrl, config.neuralSupabaseServiceRoleKey);
type C = { t: number; o: number; h: number; l: number; c: number };
const { data: sess } = await sb.from("ai_sessions").select("id").eq("strategy_name", "LLM_ACTIVE_BRAIN_MT5");
const ids = (sess ?? []).map((s: any) => s.id);
const { data: tr, error } = await sb.from("ai_trades").select("symbol,side,entry_time,entry_price,take_profit,original_stop_distance,quantity,commission,net_pnl,pnl,exit_reason,ai_reasoning")
  .in("session_id", ids).eq("status", "CLOSED").gte("entry_time", "2026-11-26T00:00:00Z").order("entry_time");
if (error) throw error;
const E = (tr ?? []).filter((t: any) => !String(t.ai_reasoning ?? "").includes("reconciliacao") && t.original_stop_distance > 0 && t.take_profit > 0 && t.entry_price > 0 && (t.side === "LONG" || t.side === "SHORT"));
const cache = new Map<string, C[]>();
async function candles(sym: string, t0: number) {
  const k = sym + t0; if (cache.has(k)) return cache.get(k)!;
  const { data } = await sb.from("ohlcv_data").select("timestamp,open,high,low,close").eq("asset_symbol", sym).eq("timeframe", "5m")
    .gte("timestamp", new Date(t0).toISOString()).lte("timestamp", new Date(t0 + HORIZON).toISOString()).order("timestamp").limit(1000);
  const cs = (data ?? []).map((c: any) => ({ t: Date.parse(c.timestamp), o: +c.open, h: +c.high, l: +c.low, c: +c.close }));
  cache.set(k, cs); return cs;
}
type S = { name: string; be: number | null; trail: number | null; widenAt: number | null; wide: number | null };
// U = stop original (~2x ATR): trail 1.6xATR = 0.8U, trail largo 2.2xATR = 1.1U
const SC: S[] = [
  { name: "calib BE 0,5R trail 0.15U", be: 0.5, trail: 0.15, widenAt: 1, wide: 0.206 },
  { name: "calib BE 0,5R trail 0.25U", be: 0.5, trail: 0.25, widenAt: 1, wide: 0.344 },
  { name: "calib BE 0,5R trail 0.35U", be: 0.5, trail: 0.35, widenAt: 1, wide: 0.481 },
  { name: "calib BE 0,5R trail 0.5U", be: 0.5, trail: 0.5, widenAt: 1, wide: 0.688 },

  { name: "ATUAL: BE 0,5R + trail 0,8U (alarga p/ 1,1U em 1R)", be: 0.5, trail: 0.8, widenAt: 1, wide: 1.1 },
  { name: "BE 1R + trail 0,8U (alarga em 1R)", be: 1, trail: 0.8, widenAt: 1, wide: 1.1 },
  { name: "BE 1R + trail 1,1U", be: 1, trail: 1.1, widenAt: null, wide: null },
  { name: "BE 0,5R + trail 1,1U", be: 0.5, trail: 1.1, widenAt: null, wide: null },
  { name: "BE 1R, sem trail", be: 1, trail: null, widenAt: null, wide: null },
  { name: "BE 0,5R, sem trail", be: 0.5, trail: null, widenAt: null, wide: null },
  { name: "Stop e alvo fixos (sem BE/trail)", be: null, trail: null, widenAt: null, wide: null },
];
function run(e: any, cs: C[], s: S) {
  const d = e.side === "LONG" ? 1 : -1, U = e.original_stop_distance, p = e.entry_price;
  let stop = p - d * U; const tp = e.take_profit;
  const first = (Math.floor(Date.parse(e.entry_time) / TF) + 1) * TF;
  const after = cs.filter((c) => c.t >= first);
  if (after.length < 20) return null;
  let exit = after[after.length - 1].c, why = "TEMPO", best = 0;
  for (const c of after) {
    const sHit = d === 1 ? c.l <= stop : c.h >= stop, tHit = d === 1 ? c.h >= tp : c.l <= tp;
    if (sHit) { exit = (d === 1 ? c.o < stop : c.o > stop) ? c.o : stop; why = "STOP"; break; } // empate = stop (pessimista)
    if (tHit) { exit = tp; why = "TP"; break; }
    best = Math.max(best, d * ((d === 1 ? c.h : c.l) - p) / U); // so ajusta stop DEPOIS de checar a vela
    let ns = stop;
    if (s.be != null && best >= s.be) ns = d === 1 ? Math.max(ns, p) : Math.min(ns, p);
    if (s.trail != null && s.be != null && best >= s.be) {
      const m = s.widenAt != null && best >= s.widenAt ? s.wide! : s.trail;
      const ext = p + d * best * U, t = ext - d * m * U;
      ns = d === 1 ? Math.max(ns, t) : Math.min(ns, t);
    }
    stop = ns;
  }
  const qtyUsd = Math.abs(e.pnl ?? 0) > 0 ? null : null;
  const R = d * (exit - p) / U - ((e.commission ?? 0) / (e.quantity * U / p));
  return { R, why };
}
const rows: any[] = [];
for (const e of E) rows.push({ e, cs: await candles(e.symbol, Date.parse(e.entry_time) - TF) });
const ok = rows.filter((r) => r.cs.length >= 20);
console.log(`entradas: ${E.length}, com velas: ${ok.length}`);
const realR = ok.map((r) => { const g = r.e; return (g.net_pnl ?? g.pnl ?? 0) / (g.quantity * g.original_stop_distance / g.entry_price); });
console.log(`REAL (gravado): E[R]=${(realR.reduce((a,b)=>a+b,0)/realR.length).toFixed(3)}  soma=${realR.reduce((a,b)=>a+b,0).toFixed(1)}R`);
for (const s of SC) {
  const res = ok.map((r) => run(r.e, r.cs, s)).filter(Boolean) as any[];
  const rs = res.map((x) => x.R), n = rs.length, m = rs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(rs.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)), se = sd / Math.sqrt(n);
  const tp = res.filter((x) => x.why === "TP").length, win = rs.filter((x) => x > 0).length;
  const h = Math.floor(n * 0.5), m1 = rs.slice(0, h).reduce((a,b)=>a+b,0)/h, m2 = rs.slice(h).reduce((a,b)=>a+b,0)/(n-h);
  console.log(`${s.name.padEnd(52)} n=${n} E[R]=${m.toFixed(3)} IC95=[${(m-1.96*se).toFixed(2)};${(m+1.96*se).toFixed(2)}] soma=${(m*n).toFixed(1)}R acerto=${(100*win/n).toFixed(0)}% TP=${tp} | 1a metade ${m1.toFixed(2)} 2a ${m2.toFixed(2)}`);
}
// diagnostico: real x simulado (config atual)
const cnt: Record<string, number> = {};
for (const r of ok) { const s = run(r.e, r.cs, SC[0]) as any; if (!s) continue; const k = `${r.e.exit_reason}->${s.why}`; cnt[k] = (cnt[k] ?? 0) + 1; }
console.log(cnt);
const losers = ok.filter((r) => r.e.exit_reason === "SL" && (r.e.net_pnl ?? 0) < 0).map((r) => (r.e.net_pnl) / (r.e.quantity * r.e.original_stop_distance / r.e.entry_price));
const tps = ok.filter((r) => r.e.exit_reason === "TP").map((r) => (r.e.net_pnl) / (r.e.quantity * r.e.original_stop_distance / r.e.entry_price));
const av = (a: number[]) => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2);
console.log(`REAL: perdedores no stop n=${losers.length} R medio=${av(losers)} pior=${Math.min(...losers).toFixed(2)} | TP n=${tps.length} R medio=${av(tps)}`);
console.log(`perdedores abaixo de -1,2R: ${losers.filter((x) => x < -1.2).length}`);
