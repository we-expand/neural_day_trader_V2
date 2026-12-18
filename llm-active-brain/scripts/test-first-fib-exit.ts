import assert from "node:assert";
import { firstFibExit } from "../src/expansionPlan.js";
import { fibLevelsFromAnchors, type FibCorridor } from "../src/fibCorridor.js";

// NAS100 de 10/12: perna 26836,29 -> 26615,55; 61,8% em ~26479
const degraus = fibLevelsFromAnchors("BAIXA", 26836.29, 26615.55).map((l) => ({ ...l, rompido: false }));
const c: FibCorridor = { tf: "15m", direcao: "BAIXA", pontoA: 26836.29, pontoB: 26615.55, perna: 220.74, degraus, proximoDegrau: degraus[0], distanciaProximoPct: 0.36, emExpansao: true, redesenhar: false };

const alvo = firstFibExit({ side: "SHORT", entryPrice: 26574.22, corridor: c });
assert.ok(alvo != null && Math.abs(alvo - 26479.13) < 0.1, String(alvo));
assert.equal(firstFibExit({ side: "LONG", entryPrice: 26574.22, corridor: c }), null);
assert.equal(firstFibExit({ side: "SHORT", entryPrice: 26450, corridor: { ...c, proximoDegrau: degraus[1] } }), null);
assert.equal(firstFibExit({ side: "SHORT", entryPrice: 26574.22, corridor: null }), null);
console.log("ok: saida no 61,8%");
