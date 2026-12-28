import { createClient } from "@supabase/supabase-js";
import { config } from "../src/config.js";
// TESTE TEMPORARIO (03/12, pedido do Cleber): stop/alvo medidos em 5m, 30m, 1H e 4H sobre as entradas reais da LLM. Somente leitura.
const M5 = 5 * 60_000, H = 3600_000, BEFORE = 72 * H, AFTER = 72 * H;
const sb = createClient(config.neuralSupabaseUrl, config.neuralSupabaseServiceRoleKey);
type C = { t: number; o: number; h: number; l: number; c: number };
const { data: sess } = await sb.from("ai_sessions").select("id").eq("strategy_name", "LLM_ACTIVE_BRAIN_MT5");
const { data: tr, error } = await sb.from("ai_trades").select("symbol,side,entry_time,entry_price,original_stop_distance,quantity,commission,ai_reasoning,net_pnl")
  .in("session_id", (sess ?? []).map((s: any) => s.id)).eq("status", "CLOSED").gte("entry_time", process.env.FROM ?? "2026-11-26T00:00:00Z").lt("entry_time", process.env.TO ?? "2099-01-01").order("entry_time");
if (error) throw error;
// uma linha por entrada (parciais da mesma entrada juntas)
const seen = new Set<string>(); const E: any[] = [];
for (const t of tr ?? []) {
  if (String(t.ai_reasoning ?? "").includes("reconciliacao") || !(t.entry_price > 0) || (t.side !== "LONG" && t.side !== "SHORT")) continue;
  const k = `${t.symbol}|${t.side}|${t.entry_time}`; if (seen.has(k)) continue; seen.add(k); E.push(t);
}
async function load(sym: string, t0: number, t1: number): Promise<C[]> {
  const out: C[] = [];
  for (let from = 0; ; from += 1000) {
    const { data } = await sb.from("ohlcv_data").select("timestamp,open,high,low,close").eq("asset_symbol", sym).eq("timeframe", "5m")
      .gte("timestamp", new Date(t0).toISOString()).lte("timestamp", new Date(t1).toISOString()).order("timestamp").range(from, from + 999);
    out.push(...(data ?? []).map((c: any) => ({ t: Date.parse(c.timestamp), o: +c.open, h: +c.high, l: +c.low, c: +c.close })));
    if (!data || data.length < 1000) break;
  }
  return out.filter((c) => [c.o, c.h, c.l, c.c].every(Number.isFinite));
}
function agg(cs: C[], ms: number): C[] {
  const m = new Map<number, C>();
  for (const c of cs) { const b = Math.floor(c.t / ms) * ms; const x = m.get(b);
    if (!x) m.set(b, { ...c, t: b }); else { x.h = Math.max(x.h, c.h); x.l = Math.min(x.l, c.l); x.c = c.c; } }
  return [...m.values()].sort((a, b) => a.t - b.t);
}
function atr(cs: C[], n = 14): number | null {
  if (cs.length < n + 1) return null; let s = 0;
  for (let i = cs.length - n; i < cs.length; i++) s += Math.max(cs[i].h - cs[i].l, Math.abs(cs[i].h - cs[i - 1].c), Math.abs(cs[i].l - cs[i - 1].c));
  return s / n;
}
type Sc = { name: string; tf: number; rr: number; mgmt: boolean };
const SC: Sc[] = [];
for (const [perfil, rr] of [["POUCOS", 1.5], ["MEDIO", 3], ["MUITOS", 5]] as const)
  for (const [tfn, tf] of [["5m", M5], ["30m", 6 * M5], ["1H", H], ["4H", 4 * H]] as const)
    for (const mgmt of [false, true]) SC.push({ name: `${perfil} rr${rr} stop/alvo no ${tfn}${mgmt ? " +BE0,5/trail" : " fixo"}`, tf, rr, mgmt });
function run(e: any, cs: C[], s: Sc) {
  const t = Date.parse(e.entry_time), d = e.side === "LONG" ? 1 : -1, p = e.entry_price;
  const hist = agg(cs.filter((c) => c.t + M5 <= t), s.tf).filter((c) => c.t + s.tf <= t); // so velas fechadas antes da entrada
  const a = atr(hist); if (!a || a <= 0) return null;
  const U = 2 * a; let stop = p - d * U; const tp = p + d * s.rr * U;
  const after = cs.filter((c) => c.t >= (Math.floor(t / M5) + 1) * M5 && c.t < t + AFTER);
  if (after.length < 20) return null;
  let exit = after[after.length - 1].c, why = "TEMPO", best = 0, bars = after.length;
  for (let i = 0; i < after.length; i++) { const c = after[i];
    if (d === 1 ? c.l <= stop : c.h >= stop) { exit = (d === 1 ? c.o < stop : c.o > stop) ? c.o : stop; why = "STOP"; bars = i + 1; break; }
    if (d === 1 ? c.h >= tp : c.l <= tp) { exit = tp; why = "TP"; bars = i + 1; break; }
    if (s.mgmt) { best = Math.max(best, d * ((d === 1 ? c.h : c.l) - p) / U);
      if (best >= 0.5) { const m = best >= 1 ? 1.1 : 0.8; const tr = p + d * (best - m) * U;
        const ns = d === 1 ? Math.max(stop, p, tr) : Math.min(stop, p, tr); stop = ns; } }
  }
  const costPx = e.quantity > 0 ? (e.commission ?? 0) / e.quantity * p : 0; // comissao em unidade de preco
  return { R: (d * (exit - p) - costPx) / U, why, hours: bars * 5 / 60, stopPct: U / p * 100, exitT: t + bars * M5 };
}
const rows: { e: any; cs: C[] }[] = [];
for (const e of E) { const t = Date.parse(e.entry_time); rows.push({ e, cs: await load(e.symbol, t - BEFORE, t + AFTER) }); }
console.log(`entradas distintas: ${E.length}`);
for (const s of SC) {
  const busy = new Map<string, number>(); const res: any[] = []; let skipped = 0;
  for (const r of rows) { const t = Date.parse(r.e.entry_time);
    if (process.env.NO_OVERLAP === "1" && (busy.get(r.e.symbol) ?? 0) > t) { skipped++; continue; }
    const x = run(r.e, r.cs, s); if (!x) continue; res.push(x); busy.set(r.e.symbol, x.exitT); }
  const n = res.length; if (!n) continue;
  const rs = res.map((x) => x.R), m = rs.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(rs.reduce((a, x) => a + (x - m) ** 2, 0) / (n - 1)), se = sd / Math.sqrt(n);
  const med = (a: number[]) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  console.log(`${s.name.padEnd(42)} n=${n} E[R]=${m >= 0 ? "+" : ""}${m.toFixed(3)} IC95=[${(m - 1.96 * se).toFixed(2)};${(m + 1.96 * se).toFixed(2)}] acerto=${(100 * rs.filter((x) => x > 0).length / n).toFixed(0)}% TP=${(100 * res.filter((x) => x.why === "TP").length / n).toFixed(0)}% STOP=${(100 * res.filter((x) => x.why === "STOP").length / n).toFixed(0)}% duracao_med=${med(res.map((x) => x.hours)).toFixed(1)}h stop_med=${med(res.map((x) => x.stopPct)).toFixed(2)}% soma=${(m * n).toFixed(1)}R pulei=${skipped}`);
}
{ // resultado REAL do periodo (soma das linhas, inclusive parciais), em US$ e em R pelo stop original
  const { data: all } = await sb.from("ai_trades").select("symbol,side,entry_time,entry_price,original_stop_distance,quantity,net_pnl,ai_reasoning")
    .in("session_id", (sess ?? []).map((s: any) => s.id)).eq("status", "CLOSED").gte("entry_time", process.env.FROM!).lt("entry_time", process.env.TO!);
  const ok = (all ?? []).filter((t: any) => !String(t.ai_reasoning ?? "").includes("reconciliacao"));
  const usd = ok.reduce((a: number, t: any) => a + (t.net_pnl ?? 0), 0);
  const g = new Map<string, number>(); for (const t of ok) { const k = `${t.symbol}|${t.side}|${t.entry_time}`; g.set(k, (g.get(k) ?? 0) + (t.net_pnl ?? 0)); }
  const wins = [...g.values()].filter((v) => v > 0).length;
  console.log(`REAL no periodo: ${g.size} entradas, ${wins} positivas (${(100 * wins / g.size).toFixed(0)}%), liquido US$ ${usd.toFixed(2)}`);
}
