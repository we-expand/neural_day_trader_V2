import assert from "node:assert";
import { powerOfThree, type LessonCandle } from "../src/lessonContext.js";

const H = 3600_000;
const midnightNY = Date.UTC(2026, 10, 30, 5); // 00:00 EST
const k = (i: number, low: number, high: number, close: number): LessonCandle => ({ timestamp: midnightNY + i * H, open: (low + high) / 2, high, low, close });
const base = [k(-2, 95, 105, 100), k(-1, 96, 104, 100), k(0, 99, 101, 100), k(1, 99, 101, 100), k(2, 99, 101, 100)];

assert.equal(powerOfThree(base)?.fase, "ACUMULACAO");
const sweep = [...base, k(3, 94, 100, 94.5)];
assert.equal(powerOfThree(sweep)?.fase, "ROMPIMENTO_EM_ABERTO");
const back = [...sweep, k(4, 94.5, 100.5, 100)];
const m = powerOfThree(back)!;
assert.deepEqual([m.fase, m.ladoDoPO3, m.extremoManipulacao, m.varreuDiaAnterior], ["MANIPULACAO_COM_RETORNO", "COMPRA", 94, true]);
assert.equal(powerOfThree([...back, k(5, 100, 103, 102)])?.fase, "DISTRIBUICAO");
assert.equal(powerOfThree([...back, k(5, 93, 100, 93.5)])?.ladoDoPO3, null);
assert.equal(powerOfThree(base.slice(2)), null); // sem a abertura no historico
console.log("OK power of three");
