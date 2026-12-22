/**
 * Regra da expansao de Fibonacci para ENTRADA a favor (METODO_OPERACIONAL, secao 16, pedido do Cleber 19/12).
 *
 * Uma entrada a favor da expansao so abre se:
 *   1. cabe o alvo DESTA operacao entre o preco e o proximo degrau (se o degrau estiver mais perto, nao cabe);
 *   2. a media de 20 nao foi tocada nas ultimas velas (tocou = a expansao acabou);
 *   3. a ultima vela fechou alem do extremo da vela anterior (o movimento voltou a andar).
 *
 * Funcao PURA, sem rede. Os candles e a media de 20 chegam prontos. Rollback: MT5_EXPANSION_REENTRY_RULE=false.
 */
import type { FibCandle, FibCorridor } from "./fibCorridor.js";
import { sma } from "./maTrigger.js";

export interface ExpansionEntryInput {
  side: "LONG" | "SHORT";
  /** preco de referencia da entrada */
  entryPrice: number;
  /** corredor de Fibonacci a favor, em expansao, ja validado por quem chama */
  corridor: FibCorridor;
  /** alvo desta operacao em fracao do preco (0,005 = 0,5%) */
  targetFraction: number;
  /** velas do tempo do corredor (a ultima e a mais recente) */
  candles: FibCandle[] | null;
  /** quantas velas recentes olhar para a media de 20 (padrao 3) */
  janela?: number;
}

export type ExpansionEntryCheck = { ok: true } | { ok: false; motivo: string };

const pct = (f: number) => `${(f * 100).toFixed(3)}%`;

export function checkExpansionEntry(inp: ExpansionEntryInput): ExpansionEntryCheck {
  const { side, entryPrice: e, corridor: c, targetFraction } = inp;
  if (!c.proximoDegrau) return { ok: false, motivo: "sem proximo degrau (degraus esgotados)" };
  if (!(e > 0)) return { ok: false, motivo: "preco de entrada invalido" };

  // 1. espaco ate o proximo degrau tem que cobrir o alvo desta operacao
  const distDegrau = Math.abs(c.proximoDegrau.price - e) / e;
  if (!(distDegrau + 1e-9 >= targetFraction)) {
    return {
      ok: false,
      motivo: `proximo degrau (${(c.proximoDegrau.ratio * 100).toFixed(1)}% em ${c.proximoDegrau.price.toFixed(2)}) esta a ${pct(distDegrau)}, menos que o alvo desta operacao (${pct(targetFraction)}): nao cabe`,
    };
  }

  const candles = inp.candles ?? [];
  const janela = inp.janela ?? 3;
  if (candles.length < 22) return { ok: false, motivo: "velas insuficientes para ler a media de 20" };

  // 2. media de 20 nao tocada nas ultimas velas
  const closes = candles.map((k) => k.close);
  const s20 = sma(closes, 20);
  const n = candles.length - 1;
  const baixa = c.direcao === "BAIXA";
  for (let i = n - janela + 1; i <= n; i++) {
    const s = s20[i];
    if (s == null) continue;
    const k = candles[i];
    if (baixa ? k.high >= s : k.low <= s) {
      return { ok: false, motivo: `media de 20 (${s.toFixed(2)}) foi tocada nas ultimas ${janela} velas: a expansao acabou` };
    }
  }

  // 3. ultima vela fechou alem do extremo da vela anterior
  const last = candles[n];
  const prev = candles[n - 1];
  const alem = side === "SHORT" ? last.close < prev.low : last.close > prev.high;
  if (!alem) {
    return {
      ok: false,
      motivo: side === "SHORT"
        ? `a ultima vela nao fechou abaixo do minimo da vela anterior (${prev.low.toFixed(2)})`
        : `a ultima vela nao fechou acima do maximo da vela anterior (${prev.high.toFixed(2)})`,
    };
  }

  return { ok: true };
}
