import assert from "node:assert/strict";
import { buildOrderTag, findPositionWithRetry, isAiOrderComment, ORPHAN_GRACE_MS, selectOrphans } from "../src/liveOrderRecovery.js";
const pos = (id: string, comment: string) => ({ id, symbol: "US30", type: "POSITION_TYPE_BUY", volume: 0.01, openPrice: 50480, stopLoss: 50300, takeProfit: 50600, comment });
const noSleep = async () => {};
const tag = buildOrderTag("SHORT", 1798559071539, 0.999);
assert.ok(tag.length <= 26, tag);
assert.ok(isAiOrderComment(tag));
assert.notEqual(buildOrderTag("LONG", 1000, 0.1), buildOrderTag("LONG", 1000, 0.9));
for (const c of ["Ordem manual (boleta)", "", undefined, "Neural Day Trader"]) assert.equal(isAiOrderComment(c), false);
// Timeout, e a posicao aparece so na 2a leitura.
let n = 0;
let r = await findPositionWithRetry(async () => (++n < 2 ? [] : [pos("9", tag)]), (p) => p.comment === tag, [0, 1, 1], noSleep);
assert.equal(r.status, "found");
// 1a leitura falha, 2a encontra.
n = 0;
r = await findPositionWithRetry(async () => { if (++n < 2) throw new Error("504"); return [pos("9", tag)]; }, (p) => p.comment === tag, [0, 1], noSleep);
assert.equal(r.status, "found");
assert.equal((await findPositionWithRetry(async () => [pos("1", "Ordem manual (boleta)")], (p) => p.comment === tag, [0, 1], noSleep)).status, "absent");
assert.equal((await findPositionWithRetry(async () => { throw new Error("x"); }, () => true, [0, 1], noSleep)).status, "unknown");
// Vigia: nunca pega manual nem ja registrada; espera a carencia; esquece a que sumiu.
const seen = new Map<string, number>();
const real = [pos("1", "Ordem manual (boleta)"), pos("2", ""), pos("3", tag), pos("4", tag)];
assert.deepEqual(selectOrphans(real, new Set(["4"]), seen, 0), []);
assert.deepEqual(selectOrphans(real, new Set(["4"]), seen, ORPHAN_GRACE_MS - 1), []);
assert.deepEqual(selectOrphans(real, new Set(["4"]), seen, ORPHAN_GRACE_MS).map((p) => p.id), ["3"]);
assert.deepEqual(selectOrphans(real, new Set(["3", "4"]), seen, ORPHAN_GRACE_MS * 2), []);
assert.equal(seen.size, 0);
console.log("ok: recuperacao de ordem real");
