import assert from "node:assert/strict";
import { judgeDance, readDance, type DanceReading } from "../src/timeframeDance.js";
const r = (dir: "SUBINDO" | "CAINDO", k = 50, macd: DanceReading["macd"] = dir): DanceReading => ({ k, d: k, dir, cruzouAgora: false, macd, degraus: 3 });
const up = { "5m": r("SUBINDO", 30), "1H": r("SUBINDO", 90), "4H": r("SUBINDO") };
assert.ok(judgeDance("LONG", up).ok); // 1H esticado e subindo continua valendo
assert.match(judgeDance("SHORT", { ...up, "5m": r("CAINDO") }).motivo, /1H/); // vender no 5m com 1H de compra
assert.match(judgeDance("LONG", { ...up, "4H": r("CAINDO") }).motivo, /4H/);
assert.match(judgeDance("LONG", { ...up, "5m": r("CAINDO") }).motivo, /5m/);
assert.match(judgeDance("LONG", { ...up, "5m": r("SUBINDO", 85) }).motivo, /fim da perna/);
assert.match(judgeDance("LONG", { ...up, "1H": r("SUBINDO", 50, "CAINDO") }).motivo, /MACD/);
assert.match(judgeDance("LONG", { ...up, "5m": { ...r("SUBINDO", 30), degraus: 1 } }).motivo, /acabou de virar/);
assert.match(judgeDance("LONG", { ...up, "5m": { ...r("SUBINDO", 30), degraus: 9 } }).motivo, /pico/);
assert.match(judgeDance("LONG", { ...up, "1H": null }).motivo, /sem leitura/);
const rising = readDance(Array.from({ length: 60 }, (_, i) => ({ high: 101 + i * i, low: 99 + i * i, close: 100.5 + i * i })));
assert.equal(rising?.macd, "SUBINDO");
console.log("timeframe-dance: ok");
