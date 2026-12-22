/** Testes da cascata de Fibonacci e da entrada em rompimento (10/12). Sem rede: npx tsx scripts/test-fib-cascade.ts */
import { computeEntradaRompimento } from "../src/rompimentoEntrada.js";
import type { FibCandle } from "../src/fibCorridor.js";

let falhas = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✅" : "❌"} ${m}`); if (!c) falhas++; };
const vela = (i: number, close: number, hi = close + 1, lo = close - 1): FibCandle => ({ timestamp: i * 300000, open: close, high: hi, low: lo, close });

// Linha 100, rompimento de baixa. Fecha abaixo, repica ate ~99, termina repique e volta a cair.
const comRepique: FibCandle[] = [
  ...Array.from({ length: 12 }, (_, i) => vela(i, 102 + (i % 2))),
  vela(12, 99.5, 100.5, 98.8), // fecha abaixo de 100 (rompe)
  vela(13, 98.6, 99.9, 98.0),
  vela(14, 97.5, 98.5, 97.0),
  vela(15, 98.8, 99.4, 98.0), // repique (pico 99.4)
  vela(16, 98.2, 98.9, 97.5), // terminou o repique: volta a fechar abaixo
];
const r1 = computeEntradaRompimento(comRepique, 100, "BAIXA");
ok(r1?.estado === "ENTRADA_LIBERADA" && r1.lado === "SHORT", `baixa com repique que terminou -> ENTRADA_LIBERADA (${r1?.estado})`);

// Sem repique: rompe e segue fazendo minima nova.
const semRepique: FibCandle[] = [
  ...Array.from({ length: 12 }, (_, i) => vela(i, 102 + (i % 2))),
  vela(12, 99.5, 100.2, 98.8),
  vela(13, 98.5, 99.2, 97.9),
  vela(14, 97.2, 98.0, 96.8),
];
const r2 = computeEntradaRompimento(semRepique, 100, "BAIXA");
ok(r2?.estado === "ENTRADA_LIBERADA" && /sem repique/.test(r2.leitura), `baixa sem repique, minima nova -> ENTRADA_LIBERADA sem repique (${r2?.estado})`);

// Falha: volta para o lado de ca da linha.
const falha: FibCandle[] = [
  ...Array.from({ length: 12 }, (_, i) => vela(i, 102 + (i % 2))),
  vela(12, 99.5, 100.5, 98.8),
  vela(13, 100.8, 101.0, 99.6),
];
const r3 = computeEntradaRompimento(falha, 100, "BAIXA");
ok(r3?.estado === "FALHOU", `rompimento que volta acima da linha -> FALHOU (${r3?.estado})`);

// Ainda sem fechamento alem da linha: aguardando.
const aguard = Array.from({ length: 15 }, (_, i) => vela(i, 102 + (i % 2)));
ok(computeEntradaRompimento(aguard, 100, "BAIXA")?.estado === "AGUARDANDO", "sem fechamento alem da linha -> AGUARDANDO");

console.log(falhas === 0 ? "TODOS OK" : `${falhas} FALHA(S)`);
process.exit(falhas ? 1 : 0);
