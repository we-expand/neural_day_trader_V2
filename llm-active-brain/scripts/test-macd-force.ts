import assert from "node:assert/strict";
import { macdLosingForce } from "../src/macdForce.js";
const r = (tf: string, bars: number[] | null) => ({ tf, bars });
// Caso real 30/11 08:24 BRT, XAUUSD 5m e 1H
assert.match(macdLosingForce("LONG", [r("5m", [2.166, 2.175, 2.008])])!, /5m MACD caindo/);
assert.match(macdLosingForce("LONG", [r("5m", [1, 2]), r("1H", [9.09, 8.06])])!, /1H/);
assert.equal(macdLosingForce("LONG", [r("5m", [1, 2]), r("15m", [-2, -1])]), null);
assert.match(macdLosingForce("SHORT", [r("5m", [-2, -1])])!, /subindo/);
assert.equal(macdLosingForce("SHORT", [r("5m", [2, 1])]), null);
assert.match(macdLosingForce("LONG", [r("1H", null)])!, /sem leitura/);
console.log("macd-force: ok");
