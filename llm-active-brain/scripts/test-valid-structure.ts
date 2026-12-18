import assert from "node:assert";
import { validStructure, type LessonCandle } from "../src/lessonContext.js";

// Caminho de precos em zigue-zague: cada perna vira 4 velas.
function path(...points: number[]): LessonCandle[] {
  const out: LessonCandle[] = [];
  for (let p = 1; p < points.length; p++) {
    for (let k = 1; k <= 4; k++) {
      const open = out.length ? out[out.length - 1].close : points[0];
      const close = points[p - 1] + ((points[p] - points[p - 1]) * k) / 4;
      out.push({ timestamp: out.length, open, close, high: Math.max(open, close) + 0.1, low: Math.min(open, close) - 0.1 });
    }
  }
  return out;
}

// Rompe o topo 110: o fundo 105 passa a ser o valido.
const up = validStructure(path(100, 110, 105, 120));
assert.equal(up?.tendencia, "ALTA");
assert.ok(Math.abs(up!.nivelDeInversao - 104.9) < 1e-6);

// Perde um fundo menor (112) que nao rompeu topo: segue em ALTA, nivel inalterado.
const minor = validStructure(path(100, 110, 105, 120, 112, 117, 108));
assert.equal(minor?.tendencia, "ALTA");
assert.ok(Math.abs(minor!.nivelDeInversao - 104.9) < 1e-6);

// Fecha abaixo do fundo valido: vira BAIXA, com o topo da pernada como nivel.
const down = validStructure(path(100, 110, 105, 120, 112, 117, 101));
assert.equal(down?.tendencia, "BAIXA");
assert.ok(Math.abs(down!.nivelDeInversao - 120.1) < 1e-6);

// Sem rompimento nenhum: sem tendencia.
assert.equal(validStructure(path(100, 101)), null);
console.log("OK fundo valido");
