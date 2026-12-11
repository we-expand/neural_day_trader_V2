import assert from "node:assert/strict";
import { judgeDance, readDance, type DanceReading } from "../src/timeframeDance.js";
const r = (dir: "SUBINDO" | "CAINDO", k = 50, macd: DanceReading["macd"] = dir): DanceReading => ({ k, d: k, dir, cruzouAgora: false, macd, degraus: 3 });
const up = { "5m": r("SUBINDO", 30), "1H": r("SUBINDO", 60), "4H": r("SUBINDO") };
assert.ok(judgeDance("LONG", up).ok);
// 1H manda o lado nas zonas: sobrecomprado só venda, sobrevendido só compra (mesmo ainda caindo)
assert.match(judgeDance("LONG", { ...up, "1H": r("SUBINDO", 90) }).motivo, /VENDA/);
assert.match(judgeDance("SHORT", { "1H": r("CAINDO", 12), "5m": r("CAINDO") }).motivo, /COMPRA/);
assert.ok(judgeDance("LONG", { "1H": r("CAINDO", 12, "SUBINDO"), "5m": r("SUBINDO") }).ok);
assert.ok(judgeDance("SHORT", { "1H": r("SUBINDO", 88, "CAINDO"), "5m": r("CAINDO") }).ok);
assert.match(judgeDance("SHORT", { ...up, "5m": r("CAINDO") }).motivo, /1H/); // vender no 5m com 1H de compra
assert.ok(judgeDance("LONG", { ...up, "4H": r("CAINDO") }).ok); // 4H e contexto
// 2026-12-11: 5m contra o lado deixou de vetar (afrouxamento). Volta com MT5_DANCE_5M_TURN_REQUIRED=true.
assert.ok(judgeDance("LONG", { ...up, "5m": r("CAINDO") }).ok);
process.env.MT5_DANCE_5M_TURN_REQUIRED = "true";
assert.match(judgeDance("LONG", { ...up, "5m": r("CAINDO") }).motivo, /5m/);
delete process.env.MT5_DANCE_5M_TURN_REQUIRED;
assert.match(judgeDance("LONG", { ...up, "5m": r("SUBINDO", 85) }).motivo, /topo/);
// US30 de 10/12 08:49: 1H e MACD de venda, mas 5m em 3,4 -- vendia no fundo
assert.match(judgeDance("SHORT", { "1H": r("CAINDO", 26), "5m": r("CAINDO", 3.4) }).motivo, /fundo/);
assert.match(judgeDance("LONG", { ...up, "1H": r("SUBINDO", 50, "CAINDO") }).motivo, /MACD/);
assert.ok(judgeDance("LONG", { ...up, "5m": { ...r("SUBINDO", 30), degraus: 1 } }).ok);
assert.ok(judgeDance("LONG", { ...up, "5m": { ...r("SUBINDO", 30), degraus: 9 } }).ok);
assert.match(judgeDance("LONG", { ...up, "1H": null }).motivo, /sem leitura/);
const rising = readDance(Array.from({ length: 60 }, (_, i) => ({ high: 101 + i * i, low: 99 + i * i, close: 100.5 + i * i })));
assert.equal(rising?.macd, "SUBINDO");
console.log("timeframe-dance: ok");
