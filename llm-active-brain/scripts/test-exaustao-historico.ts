/**
 * Teste historico da entrada CONTRA o 1H por exaustao (regra de 10/12). Dados REAIS do endpoint mt5-candles (sem rede
 * alem dele). Para cada vela de 5m: avalia a regra com as leituras de danca dos tempos calculadas so com velas ate aquele
 * instante (sem olhar o futuro). Se a regra libera a entrada, mede: o preco toca +X% antes de -X%, nos proximos N candles de 5m?
 * Uso: npx tsx scripts/test-exaustao-historico.ts [SIMBOLO...]
 */
import { readFileSync } from "node:fs";
import { readDance, type DanceCandle, type DanceReadings } from "../src/timeframeDance.js";
import { avaliarExaustaoContra1h } from "../src/exaustaoContra1h.js";

const env = Object.fromEntries(readFileSync(".env", "utf8").split("\n").filter((l) => l.includes("=") && !l.trim().startsWith("#")).map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; }));
const URL_ = env.NEURAL_SUPABASE_URL, KEY = env.NEURAL_SUPABASE_ANON_KEY;
type Cand = { timestamp: number; high: number; low: number; close: number };

async function velas(symbol: string, tf: string, limit: number): Promise<Cand[]> {
  const r = await fetch(`${URL_}/functions/v1/server/mt5-candles`, { method: "POST", headers: { Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ symbol, timeframe: tf, limit }) });
  const j: any = await r.json();
  return (j.candles ?? []).map((c: any) => ({ timestamp: Number(c.timestamp) < 1e12 ? Number(c.timestamp) * 1000 : Number(c.timestamp), high: +c.high, low: +c.low, close: +c.close })).sort((a: Cand, b: Cand) => a.timestamp - b.timestamp);
}
function agrega(c5: Cand[], minutos: number): Cand[] {
  const out = new Map<number, Cand>();
  for (const c of c5) {
    const b = Math.floor(c.timestamp / (minutos * 60000)) * (minutos * 60000);
    const o = out.get(b);
    if (!o) out.set(b, { timestamp: b, high: c.high, low: c.low, close: c.close });
    else { o.high = Math.max(o.high, c.high); o.low = Math.min(o.low, c.low); o.close = c.close; }
  }
  return [...out.values()].sort((a, b) => a.timestamp - b.timestamp);
}
const ate = (arr: Cand[], t: number) => arr.filter((c) => c.timestamp + 0 <= t); // candles ja fechados ate t (ts = abertura)

async function analisa(symbol: string) {
  const c5 = await velas(symbol, "5m", 1000);
  const c1h = await velas(symbol, "1H", 1000);
  const c4h = await velas(symbol, "4H", 300);
  if (c5.length < 300) return { symbol, erro: `poucas velas 5m (${c5.length})` };
  const c15 = agrega(c5, 15), c30 = agrega(c5, 30);
  const res = { LONG: { ok: 0, vitorias: 0, derrotas: 0, semFim: 0 }, SHORT: { ok: 0, vitorias: 0, derrotas: 0, semFim: 0 } };
  const N = 48, ALVO = 0.003;
  for (let i = 60; i < c5.length - N; i++) {
    const t = c5[i].timestamp;
    const r: DanceReadings = {
      "5m": readDance(ate(c5, t)) ,
      "15m": readDance(ate(c15, t)),
      "30m": readDance(ate(c30, t)),
      "1H": readDance(ate(c1h, t)),
      "4H": readDance(ate(c4h, t)),
    };
    for (const side of ["LONG", "SHORT"] as const) {
      const av = avaliarExaustaoContra1h(r, side);
      if (!(av.contra1h && av.ok)) continue;
      const entrada = c5[i].close;
      const alvoP = side === "LONG" ? entrada * (1 + ALVO) : entrada * (1 - ALVO);
      const stopP = side === "LONG" ? entrada * (1 - ALVO) : entrada * (1 + ALVO);
      let resultado: "V" | "D" | "F" = "F";
      for (let j = i + 1; j <= i + N; j++) {
        const hit = side === "LONG" ? [c5[j].high >= alvoP, c5[j].low <= stopP] : [c5[j].low <= alvoP, c5[j].high >= stopP];
        if (hit[0] && hit[1]) { resultado = "D"; break; } // mesmo candle: conta como derrota (conservador)
        if (hit[0]) { resultado = "V"; break; }
        if (hit[1]) { resultado = "D"; break; }
      }
      res[side].ok++;
      if (resultado === "V") res[side].vitorias++; else if (resultado === "D") res[side].derrotas++; else res[side].semFim++;
      i += 11; // evita contar a mesma leva de 1h varias vezes seguidas
      break;
    }
  }
  return { symbol, velas5m: c5.length, ...res };
}

const simbolos = process.argv.slice(2).length ? process.argv.slice(2) : ["US2000", "NAS100", "US30", "SPX500", "UK100", "GER40", "XAUUSD", "EURUSD", "BTCUSD", "SOLUSD"];
(async () => {
  let tot = { ok: 0, V: 0, D: 0, F: 0 };
  for (const s of simbolos) {
    const r: any = await analisa(s);
    console.log(JSON.stringify(r));
    for (const side of ["LONG", "SHORT"]) if (r[side]) { tot.ok += r[side].ok; tot.V += r[side].vitorias; tot.D += r[side].derrotas; tot.F += r[side].semFim; }
  }
  console.log(`TOTAL entradas que a regra liberaria: ${tot.ok} | vitorias (+0,3% antes de -0,3%): ${tot.V} | derrotas: ${tot.D} | sem resultado em 48 candles: ${tot.F}`);
})();
