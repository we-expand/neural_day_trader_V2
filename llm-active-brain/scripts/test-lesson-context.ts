// Casos sinteticos das leituras de lessonContext.ts + leitura com velas reais.
import assert from "node:assert/strict";
import { detectSweeps, fourHourOpen, dailyBias, rsi, structure, figures, extraCandlePatterns, type LessonCandle } from "../src/lessonContext.js";
import { getLessonContext } from "../src/atr.js";

const mk = (rows: number[][]): LessonCandle[] => rows.map(([high, low, close], i) => ({ timestamp: i * 300_000, open: close, high, low, close }));
// fundo em 100, varredura a 99 fechando em 101, depois fecha acima do ultimo topo (106)
const buy = mk([[108,104,105],[107,103,104],[104,100,101],[105,102,104],[106,103,105],[104,102,103],[103,101,102],[103,99,101],[105,101,104],[110,104,108]]);
const s = detectSweeps(buy)[0];
assert.deepEqual([s.lado, s.nivelVarrido, s.extremo, s.quebraDeEstrutura], ["COMPRA", 100, 99, true]);
assert.deepEqual(s.zonaRetracao, { de: 104.5, ate: 103.202 });
// espelho: venda
const sell = detectSweeps(buy.map((c) => ({ ...c, high: 200 - c.low, low: 200 - c.high, close: 200 - c.close, open: 200 - c.open })))[0];
assert.deepEqual([sell.lado, sell.nivelVarrido, sell.extremo], ["VENDA", 100, 101]);
// pavio perdido depois -> invalida
assert.equal(detectSweeps([...buy, ...mk([[100, 97, 98]])]).filter((x) => x.extremo === 99).length, 0);

const days = (a: number[], b: number[]) => [a, b].flatMap(([high, low, close], d) =>
  Array.from({ length: 24 }, (_, h) => ({ timestamp: Date.UTC(2026, 0, 1 + d, h), open: close, high, low, close })));
const now = Date.UTC(2026, 0, 3, 10);
for (const [prev, esperado] of [[[111,95,108],1],[[112,89,111],2],[[111,89,100],3],[[109,91,100],4],[[111,85,88],5],[[112,95,111],null]] as const)
  assert.equal(dailyBias(days([110, 90, 100], [...prev]), now)!.cenario, esperado);

assert.equal(fourHourOpen([{ timestamp: now, open: 100, high: 101, low: 99, close: 100 }], 99, now)!.posicao, "ABAIXO");
assert.equal(fourHourOpen([{ timestamp: now - 6 * 3600_000, open: 100, high: 101, low: 99, close: 100 }], 99, now), null);
// video BTG: IFR (exemplo classico de Wilder), estrutura, topo duplo e nuvem negra
assert.equal(rsi([44.34,44.09,44.15,43.61,44.33,44.83,45.10,45.42,45.84,46.08,45.89,46.03,45.61,46.28,46.28]), 70.5);
const path = (pts: number[]) => pts.slice(1).flatMap((to, k) => Array.from({ length: 4 }, (_, j) => pts[k] + ((to - pts[k]) * (j + 1)) / 4))
  .map((v, i) => ({ timestamp: i * 300_000, open: v, high: v + 0.2, low: v - 0.2, close: v }));
const alta = structure(path([100,110,105,118,112,126,122]))!;
assert.deepEqual([alta.tendencia, alta.correcao!.leitura], ["ALTA", "TENDENCIA_FORTE"]);
const dt = figures(path([90,110,100,110,97])).find((f) => f.figura === "TOPO_DUPLO")!;
assert.deepEqual([dt.confirmada, dt.lado], [true, "VENDA"]);
assert.equal(figures(path([90,110,100,110,103])).find((f) => f.figura === "TOPO_DUPLO")!.confirmada, false);
const nv = [100,101,102,103,104].map((v) => [v, v]).concat([[104,108],[108.5,105]]).map(([open, close], i) => ({ timestamp: i, open, close, high: Math.max(open, close) + 0.1, low: Math.min(open, close) - 0.1 }));
assert.deepEqual(extraCandlePatterns(nv), ["NUVEM_NEGRA"]);
console.log("casos sinteticos OK");

for (const sym of ["BTCUSD", "NAS100", "XAUUSD"]) {
  const c = await getLessonContext(sym, 1);
  const price = c.vela4H?.abertura ?? 1;
  console.log(sym, JSON.stringify(await getLessonContext(sym, price)));
}
process.exit(0);
