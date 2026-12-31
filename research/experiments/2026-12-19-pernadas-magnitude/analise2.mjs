// Varredura de K (robustez) e fase 2 (fim de semana e dia anterior). Causal; mesma base da fase 1.
import { readFileSync, writeFileSync } from "node:fs";

const K = Number(process.env.K ?? 2), ATRN = 14, MEDWIN = 500, MINPOOL = 30, BLOCK = 50, NBOOT = 5000, FRAC_EVAL = 0.5;
const CASES = [["BTCUSDT", "1h"], ["ETHUSDT", "1h"], ["BTCUSDT", "15m"], ["ETHUSDT", "15m"]];

function atrSeries(c) {
  const n = c.length, tr = new Array(n);
  for (let i = 0; i < n; i++)
    tr[i] = i === 0 ? c[0].h - c[0].l : Math.max(c[i].h - c[i].l, Math.abs(c[i].h - c[i - 1].c), Math.abs(c[i].l - c[i - 1].c));
  const atr = new Array(n).fill(NaN);
  let s = 0;
  for (let i = 0; i < n; i++) { s += tr[i]; if (i >= ATRN) s -= tr[i - ATRN]; if (i >= ATRN - 1) atr[i] = s / ATRN; }
  return atr;
}
function zigzag(c, atr) {
  const n = c.length, piv = [];
  let dir = 0, hi = -Infinity, hiI = -1, lo = Infinity, loI = -1;
  const resetHi = (f, t) => { hi = -Infinity; for (let j = f; j <= t; j++) if (c[j].h > hi) { hi = c[j].h; hiI = j; } };
  const resetLo = (f, t) => { lo = Infinity; for (let j = f; j <= t; j++) if (c[j].l < lo) { lo = c[j].l; loI = j; } };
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
    } else if (c[i].c - lo >= K * a) { piv.push({ idx: loI, price: lo, type: "L", confirm: i }); dir = 1; resetHi(loI + 1, i); }
  }
  return piv;
}
function quantile(arr, q) {
  const s = [...arr].sort((a, b) => a - b), n = s.length;
  if (!n) return NaN;
  const h = (n - 1) * q, lo = Math.floor(h), hi = Math.ceil(h);
  return s[lo] + (h - lo) * (s[hi] - s[lo]);
}
const pinball = (y, p, q) => { const d = y - p; return Math.max(q * d, (q - 1) * d); };

function runCase(symbol, tf) {
  const c = JSON.parse(readFileSync(`data/${symbol}_${tf}.json`, "utf8"));
  const n = c.length, atr = atrSeries(c);
  // dia UTC: maxima e minima de cada dia completo
  const daily = new Map();
  for (const k of c) {
    const d = Math.floor(k.t / 86400000);
    const e = daily.get(d) ?? { h: -Infinity, l: Infinity };
    e.h = Math.max(e.h, k.h); e.l = Math.min(e.l, k.l);
    daily.set(d, e);
  }
  const piv = zigzag(c, atr);
  const legs = [];
  for (let k = 0; k + 1 < piv.length; k++) {
    const p = piv[k], q = piv[k + 1], t = p.confirm;
    if (t < ATRN + MEDWIN) continue;
    const med = quantile(atr.slice(t - MEDWIN, t + 1).filter(Number.isFinite), 0.5);
    const dayT = Math.floor(c[t].t / 86400000);
    const prev = daily.get(dayT - 1);
    if (!prev) continue;
    const dow = new Date(c[t].t).getUTCDay();
    const L = {
      k, t, tEnd: q.confirm, dir: p.type === "L" ? 1 : -1,
      y: Math.abs(q.price - p.price) / atr[t], vr: atr[t] / med,
      fds: dow === 0 || dow === 6,
      prevRange: (prev.h - prev.l) / atr[t],
      acimaMeio: p.price > (prev.h + prev.l) / 2,
    };
    if (Number.isFinite(L.vr) && Number.isFinite(L.y) && Number.isFinite(L.prevRange)) legs.push(L);
  }

  const rows = [];
  let m = 0;
  for (let idx = 0; idx < legs.length; idx++) {
    const L = legs[idx];
    if (L.t < n * FRAC_EVAL) continue;
    while (m < legs.length && legs[m].tEnd <= L.t && m < idx) m++;
    const pool = legs.slice(0, m);
    if (pool.length < MINPOOL) continue;
    const yP = pool.map((j) => j.y);
    const b0 = { q50: quantile(yP, 0.5), q75: quantile(yP, 0.75) };
    const vc1 = quantile(pool.map((j) => j.vr), 1 / 3), vc2 = quantile(pool.map((j) => j.vr), 2 / 3);
    const vbin = (v) => (v < vc1 ? 0 : v < vc2 ? 1 : 2);
    const sub1 = pool.filter((j) => vbin(j.vr) === vbin(L.vr));
    const m1 = sub1.length >= MINPOOL ? sub1 : null;
    const mk = (arr) => ({ q50: quantile(arr.map((j) => j.y), 0.5), q75: quantile(arr.map((j) => j.y), 0.75) });
    const M1 = m1 ? mk(m1) : b0;
    // M2 (fase 1): M1 + direcao
    const sub2 = m1 ? m1.filter((j) => j.dir === L.dir) : [];
    const M2 = sub2.length >= MINPOOL ? mk(sub2) : M1;
    // M3 (fase 2): mesmo tipo de dia (semana/fim de semana) + mesmo terco de volatilidade
    const sub3 = pool.filter((j) => j.fds === L.fds && vbin(j.vr) === vbin(L.vr));
    const M3 = sub3.length >= MINPOOL ? mk(sub3) : M1;
    // M4 (fase 2): mesma faixa de amplitude do dia anterior + mesmo lado da media do dia anterior
    const rc1 = quantile(pool.map((j) => j.prevRange), 1 / 3), rc2 = quantile(pool.map((j) => j.prevRange), 2 / 3);
    const rbin = (v) => (v < rc1 ? 0 : v < rc2 ? 1 : 2);
    const sub4 = pool.filter((j) => rbin(j.prevRange) === rbin(L.prevRange) && j.acimaMeio === L.acimaMeio);
    const M4 = sub4.length >= MINPOOL ? mk(sub4) : b0;
    rows.push({ t: L.t, dir: L.dir, fds: L.fds, prevRange: L.prevRange, y: L.y, B0: b0, M1, M2, M3, M4 });
  }

  const N = rows.length;
  const res = { symbol, tf, K, avaliacoes: N, nFimDeSemana: rows.filter((r) => r.fds).length };
  const loss = (key, q) => rows.reduce((s, r) => s + pinball(r.y, r[key][q === 0.5 ? "q50" : "q75"], q), 0) / N;
  res.perda_q75 = Object.fromEntries(["B0", "M1", "M2", "M3", "M4"].map((k) => [k, loss(k, 0.75)]));
  res.perda_q50 = Object.fromEntries(["B0", "M1", "M2", "M3", "M4"].map((k) => [k, loss(k, 0.5)]));
  res.melhora_q75_pct = Object.fromEntries(["M1", "M2", "M3", "M4"].map((k) => [k, 100 * (res.perda_q75.B0 - res.perda_q75[k]) / res.perda_q75.B0]));
  res.calibracao_q75 = Object.fromEntries(["B0", "M1", "M2", "M3", "M4"].map((k) => [k, rows.filter((r) => r.y <= r[k].q75).length / N]));

  // bootstrap por blocos da diferenca de perda q75 (modelo - B0)
  res.ic = {};
  let seed = 987654;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (const k of ["M1", "M2", "M3", "M4"]) {
    const d = rows.map((r) => pinball(r.y, r[k].q75, 0.75) - pinball(r.y, r.B0.q75, 0.75));
    const boots = [];
    for (let b = 0; b < NBOOT; b++) {
      let sum = 0, cnt = 0;
      while (cnt < N) {
        const s0 = Math.floor(rnd() * Math.max(1, N - BLOCK + 1));
        for (let j = s0; j < Math.min(N, s0 + BLOCK) && cnt < N; j++) { sum += d[j]; cnt++; }
      }
      boots.push(sum / cnt);
    }
    res.ic[k] = { media: d.reduce((a, b) => a + b, 0) / N, sup_99_375: quantile(boots, 0.99375) };
  }
  // descritivo: fim de semana e amplitude do dia anterior
  const med = (arr) => quantile(arr, 0.5), q75 = (arr) => quantile(arr, 0.75);
  res.descritivo = {
    semana: { mediana: med(rows.filter((r) => !r.fds).map((r) => r.y)), q75: q75(rows.filter((r) => !r.fds).map((r) => r.y)) },
    fimDeSemana: { mediana: med(rows.filter((r) => r.fds).map((r) => r.y)), q75: q75(rows.filter((r) => r.fds).map((r) => r.y)) },
  };
  res.criterio_fase2 = ["M3", "M4"].map((k) => ({
    modelo: k,
    passa: res.melhora_q75_pct[k] >= 5 && res.ic[k].sup_99_375 < 0 && res.calibracao_q75[k] >= 0.70 && res.calibracao_q75[k] <= 0.80,
  }));
  return res;
}

const out = CASES.map(([s, t]) => runCase(s, t));
const file = process.env.FASE === "2" ? `results_fase2_K${K}.json` : `results_sweepK${K}.json`;
writeFileSync(file, JSON.stringify(out, null, 2));
for (const r of out) {
  console.log(`\n== ${r.symbol} ${r.tf} K=${r.K} | avaliacoes ${r.avaliacoes} (fim de semana ${r.nFimDeSemana})`);
  console.log(`  melhora q75 vs B0: M1 ${r.melhora_q75_pct.M1.toFixed(2)}%  M2 ${r.melhora_q75_pct.M2.toFixed(2)}%  M3 ${r.melhora_q75_pct.M3.toFixed(2)}%  M4 ${r.melhora_q75_pct.M4.toFixed(2)}%`);
  console.log(`  IC sup (99,375% p/ fase 2): M1 ${r.ic.M1.sup_99_375.toExponential(2)}  M2 ${r.ic.M2.sup_99_375.toExponential(2)}  M3 ${r.ic.M3.sup_99_375.toExponential(2)}  M4 ${r.ic.M4.sup_99_375.toExponential(2)}`);
  console.log(`  calibracao q75: B0 ${r.calibracao_q75.B0.toFixed(3)} M1 ${r.calibracao_q75.M1.toFixed(3)} M3 ${r.calibracao_q75.M3.toFixed(3)} M4 ${r.calibracao_q75.M4.toFixed(3)}`);
  console.log(`  Y semana: mediana ${r.descritivo.semana.mediana.toFixed(2)} q75 ${r.descritivo.semana.q75.toFixed(2)} | fim de semana: mediana ${r.descritivo.fimDeSemana.mediana.toFixed(2)} q75 ${r.descritivo.fimDeSemana.q75.toFixed(2)}`);
  console.log(`  criterio fase 2: ${JSON.stringify(r.criterio_fase2)}`);
}
