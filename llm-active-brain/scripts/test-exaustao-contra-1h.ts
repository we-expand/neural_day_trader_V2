/** Testes da regra de exaustao contra o 1H (10/12). Sem rede: npx tsx scripts/test-exaustao-contra-1h.ts */
import { avaliarExaustaoContra1h } from "../src/exaustaoContra1h.js";
let falhas = 0;
const ok = (c: boolean, m: string) => { console.log(`${c ? "✅" : "❌"} ${m}`); if (!c) falhas++; };
type R = { k: number; d: number; dir: string; cruzouAgora: boolean; macd: "SUBINDO" | "CAINDO"; degraus: number };
const lr = (k: number, macd: "SUBINDO" | "CAINDO", degraus = 1): R => ({ k, d: k, dir: macd === "SUBINDO" ? "SUBINDO" : "CAINDO", cruzouAgora: false, macd, degraus });
const TFS = ["5m", "15m", "30m", "1H", "4H"] as const;
// Compra contra o 1H: 1H caindo, 4H subindo (macro de alta), todos os %K <= 20, MACD 5m subindo 2 degraus.
const base = (): Record<string, R> => ({ "5m": lr(12, "SUBINDO", 2), "15m": lr(15, "SUBINDO"), "30m": lr(10, "CAINDO"), "1H": lr(18, "CAINDO"), "4H": lr(14, "SUBINDO") });
const r1 = base() as any;
ok(avaliarExaustaoContra1h(r1, "LONG").ok === true, "compra contra 1H com exaustao em todos os tempos e escadinha 5m = liberada");
const r2 = { ...base(), "15m": lr(45, "SUBINDO") } as any;
ok(avaliarExaustaoContra1h(r2, "LONG").ok === false, "um tempo sem exaustao (15m a 45) = bloqueia");
const r3 = { ...base(), "30m": lr(85, "CAINDO") } as any;
ok(avaliarExaustaoContra1h(r3, "LONG").ok === false, "um tempo em zona oposta (30m a 85) = bloqueia");
const r4 = { ...base(), "5m": lr(12, "SUBINDO", 1) } as any;
ok(avaliarExaustaoContra1h(r4, "LONG").ok === false, "MACD 5m com 1 degrau (sem escadinha) = bloqueia");
const r5 = { ...base(), "4H": lr(14, "CAINDO") } as any;
ok(avaliarExaustaoContra1h(r5, "LONG").ok === true, "MACD 4H caindo nao bloqueia: so o estocastico do 4H conta (10/12)");
const r6 = { ...base(), "1H": lr(18, "SUBINDO") } as any;
ok(avaliarExaustaoContra1h(r6, "LONG").contra1h === false, "compra a favor do 1H = regra nao se aplica");
console.log(falhas === 0 ? "TODOS OK" : `${falhas} FALHA(S)`);
process.exit(falhas ? 1 : 0);
