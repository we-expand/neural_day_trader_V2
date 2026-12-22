// Fase 1: tamanho de pernada (ZigZag causal em K x ATR14) e previsao walk-forward por quantil.
// Modelos: B0 (todas as pernadas passadas), M1 (mesmo terco de regime de volatilidade), M2 (M1 + mesma direcao).
// Tudo causal: a pernada k so entra no pool depois que o pivo final e confirmado.
import { readFileSync, writeFileSync } from "node:fs";

const K = 2, ATRN = 14, MEDWIN = 500, MINPOOL = 30, BLOCK = 50, NBOOT = 2000, FRAC_EVAL = 0.5;
const CASES = [
  ["BTCUSDT", "1h"], ["ETHUSDT", "1h"], ["BTCUSDT", "15m"], ["ETHUSDT", "15m"],
];

function atrSeries(c) {
  const n = c.length, tr = new Array(n);
  for (let i = 0; i < n; i++)
    tr[i] = i === 0 ? c[0].h - c[0].l : Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c));
  const atr = new Array(n).fill(NaN);
  let s = 0;
  for (let i = 0; i < n; i++) {
    s += tr[i];
    if (i >= ATRN) s -= tr[i - ATRN];
    if (i >= ATRN - 1) atr[i] = s / ATRN;
  }
  return atr;
}

// ZigZag causal: pivo so e confirmado quando o preco devolve K x ATR do extremo (fechamento).
function zigzag(c, atr) {
  const n = c.length, piv = [];
  let dir = 0, hi = -Infinity, hiI = -1, lo = Infinity, loI = -1;
  const resetHi = (from, to) => { hi = -Infinity; for (let j = from; j <= to; j++) if (c[j].h > hi) { hi = c[j].h; hiI = j; } };
  const resetLo = (from, to) => { lo = Infinity; for (let j = from; j <= to; j++) if (c[j].l < lo) { lo = c[j].l; loI = j; } };
  for (let i = ATRN; i < n; i++) {
    const a = atr[i];
    if (!(a > 0)) continue;
    if (c[i].h > hi) { hi = c[i].h; hiI = i; }
    if (c[i].l < lo) { lo = c[i].l; loI = i; }
    if (dir === 0) {
      if (loI < i && c[i].c - lo >= K * a) { piv.push({ idx: loI, price: lo, type: "L", confirm: i }); dir = 1; resetHi(loI + 1, i); }
      else if (hiI < i && hi - c[i].c >= K * a) { piv.push({ idx: hiI, price: hi, type: "H", confirm: i }); dir = -1; resetLo(hiI + 1, i); }
    } else if (dir === 1) {
      if (hi - c[i].c >= K * a) { piv.push({ idx: hiI, price: hi, type: "H", confirm: i }); dir = -1; resetLo(hiI + 1, i); }
    } else {
      if (c[i].c - lo >= K * a) { piv.push({ idx: loI, price: lo, type: "L", confirm: i }); dir = 1; resetHi(loI + 1, i); }
    }
  }
  return piv;
}

function quantile(arr, q) { // tipo 7 (interpolacao linear)
  const s = [...arr].sort((a, b) => a - b), n = s.length;
  if (n === 0) return NaN;
  const h = (n - 1) * q, lo = Math.floor(h), hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}
const pinball = (y, p, q) => { const d = y - p; return Math.max(q * d, (q - 1) * d); };
const median = (arr) => quantile(arr, 0.5);

function runCase(symbol, tf) {
  const c = JSON.parse(readFileSync(`data/${symbol}_${tf}.json`, "utf8"));
  const n = c.length, atr = atrSeries(c);
  const piv = zigzag(c, atr);
  const legsRaw = [];
  for (let k = 0; k + 1 < piv.length; k++) {
    const p = piv[k], q = piv[k + 1], t = p.confirm;
    if (t < ATRN + MEDWIN) continue; // precisa de historico para o regime de volatilidade
    const med = median(atr.slice(t - MEDWIN, t + 1).filter(Number.isFinite));
    legsRaw.push({
      k, t, tEnd: q.confirm, dir: p.type === "L" ? 1 : -1,
      y: Math.abs(q.price - p.price) / atr[t], vr: atr[t] / med,
      hour: new Date(c[t].t).getUTCHours(), sizeAbs: Math.abs(q.price - p.price),
    });
  }
  // features de volatilidade do pool so valem com historico; legs ordenadas por tempo
  const legs = legsRaw.filter((L) => Number.isFinite(L.vr) && Number.isFinite(L.y));

  // previsoes walk-forward
  const rows = [];
  let m = 0; // pool = legs[0..m) com tEnd <= t
  for (let idx = 0; idx < legs.length; idx++) {
    const L = legs[idx];
    if (L.t < n * FRAC_EVAL) continue;
    while (m < legs.length && legs[m].tEnd <= L.t && m < idx) m++;
    const pool = legs.slice(0, m);
    if (pool.length < MINPOOL) continue;
    const yPool = pool.map((j) => j.y);
    const b0 = { q50: quantile(yPool, 0.5), q75: quantile(yPool, 0.75) };
    const c1 = quantile(pool.map((j) => j.vr), 1 / 3), c2 = quantile(pool.map((j) => j.vr), 2 / 3);
    const bin = (v) => (v < c1 ? 0 : v < c2 ? 1 : 2);
    const b = bin(L.vr);
    const sub1 = pool.filter((j) => bin(j.vr) === b);
    const use1 = sub1.length >= MINPOOL ? sub1 : null;
    const m1 = use1 ? { q50: quantile(use1.map((j) => j.y), 0.5), q75: quantile(use1.map((j) => j.y), 0.75) } : b0;
    const sub2 = use1 ? use1.filter((j) => j.dir === L.dir) : [];
    const m2 = sub2.length >= MINPOOL ? { q50: quantile(sub2.map((j) => j.y), 0.5), q75: quantile(sub2.map((j) => j.y), 0.75) } : m1;
    rows.push({ t: L.t, dir: L.dir, y: L.y, b0, m1, m2, fb1: !use1, fb2: sub2.length < MINPOOL });
  }

  const N = rows.length;
  const meanLoss = (key, q) => rows.reduce((s, r) => s + pinball(r.y, r[key][q === 0.5 ? "q50" : "q75"], q), 0) / N;
  const res = { symbol, tf, legsTotal: legsRaw.length, legsValidas: legs.length, pivos: piv.length, avaliacoes: N };
  res.descricao = {
    medianaY: quantile(legs.map((j) => j.y), 0.5), q75Y: quantile(legs.map((j) => j.y), 0.75),
    q25Y: quantile(legs.map((j) => j.y), 0.25),
  };
  res.fallbackM1 = rows.filter((r) => r.fb1).length;
  res.fallbackM2 = rows.filter((r) => r.fb2).length;
  for (const q of [0.5, 0.75]) {
    const tag = q === 0.5 ? "q50" : "q75";
    res[`perda_${tag}`] = { B0: meanLoss("b0", q), M1: meanLoss("m1", q), M2: meanLoss("m2", q) };
    res[`melhora_${tag}_M1_pct`] = 100 * (res[`perda_${tag}`].B0 - res[`perda_${tag}`].M1) / res[`perda_${tag}`].B0;
    res[`melhora_${tag}_M2_pct`] = 100 * (res[`perda_${tag}`].B0 - res[`perda_${tag}`].M2) / res[`perda_${tag}`].B0;
  }
  res.calibracao_q75 = { B0: rows.filter((r) => r.y <= r.b0.q75).length / N, M1: rows.filter((r) => r.y <= r.m1.q75).length / N, M2: rows.filter((r) => r.y <= r.m2.q75).length / N };

  // IC da diferenca de perda (M1 - B0) no q75, bootstrap por blocos de pernadas consecutivas
  const d = rows.map((r) => pinball(r.y, r.m1.q75, 0.75) - pinball(r.y, r.b0.q75, 0.75));
  const nb = Math.ceil(N / BLOCK), boots = [];
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let b = 0; b < NBOOT; b++) {
    let sum = 0, cnt = 0;
    while (cnt < N) {
      const s0 = Math.floor(rnd() * Math.max(1, N - BLOCK + 1));
      for (let j = s0; j < Math.min(N, s0 + BLOCK) && cnt < N; j++) { sum += d[j]; cnt++; }
    }
    boots.push(sum / cnt);
  }
  res.dif_q75_M1_menos_B0 = { media: d.reduce((a, b) => a + b, 0) / N, ic_sup_98_75: quantile(boots, 0.9875), ic_inf_1_25: quantile(boots, 0.0125), blocos: nb };

  // Descritivo: razoes entre pernadas consecutivas perto de 0,618 / 1 / 1,618 (NAO e evidencia)
  const ratios = legs.slice(1).map((j, i) => legs[i].y > 0 ? j.y / legs[i].y : NaN).filter(Number.isFinite);
  const near = (r, a) => Math.abs(r - a) / a <= 0.05;
  res.fib_descritivo = {
    razoes: ratios.length,
    perto_0618: ratios.filter((r) => near(r, 0.618)).length / ratios.length,
    perto_1: ratios.filter((r) => near(r, 1)).length / ratios.length,
    perto_1618: ratios.filter((r) => near(r, 1.618)).length / ratios.length,
  };
  res.criterio_candidato = res.melhora_q75_M1_pct >= 5 && res.dif_q75_M1_menos_B0.ic_sup_98_75 < 0 && res.calibracao_q75.M1 >= 0.70 && res.calibracao_q75.M1 <= 0.80;
  return res;
}

const out = CASES.map(([s, t]) => runCase(s, t));
writeFileSync("results.json", JSON.stringify(out, null, 2));
for (const r of out) {
  console.log(`\n== ${r.symbol} ${r.tf} | pernadas ${r.legsValidas} | avaliacoes ${r.avaliacoes} | fallback M1 ${r.fallbackM1} M2 ${r.fallbackM2}`);
  console.log(`  Y (ATR): mediana ${r.descricao.medianaY.toFixed(2)}  q25 ${r.descricao.q25Y.toFixed(2)}  q75 ${r.descricao.q75Y.toFixed(2)}`);
  console.log(`  perda q50 B0 ${r.perda_q50.B0.toFixed(4)} M1 ${r.perda_q50.M1.toFixed(4)} M2 ${r.perda_q50.M2.toFixed(4)} | melhora M1 ${r.melhora_q50_M1_pct.toFixed(2)}%`);
  console.log(`  perda q75 B0 ${r.perda_q75.B0.toFixed(4)} M1 ${r.perda_q75.M1.toFixed(4)} M2 ${r.perda_q75.M2.toFixed(4)} | melhora M1 ${r.melhora_q75_M1_pct.toFixed(2)}% M2 ${r.melhora_q75_M2_pct.toFixed(2)}%`);
  console.log(`  calibracao q75 B0 ${r.calibracao_q75.B0.toFixed(3)} M1 ${r.calibracao_q75.M1.toFixed(3)} M2 ${r.calibracao_q75.M2.toFixed(3)}`);
  console.log(`  dif q75 (M1-B0) media ${r.dif_q75_M1_menos_B0.media.toExponential(2)}  IC 98,75% sup ${r.dif_q75_M1_menos_B0.ic_sup_98_75.toExponential(2)}`);
  console.log(`  Fib descritivo: razoes ${r.fib_descritivo.razoes} | perto 0,618 ${(100*r.fib_descritivo.perto_0618).toFixed(1)}% | 1 ${(100*r.fib_descritivo.perto_1).toFixed(1)}% | 1,618 ${(100*r.fib_descritivo.perto_1618).toFixed(1)}%`);
  console.log(`  candidato a aprovacao: ${r.criterio_candidato}`);
}
