/**
 * 2026-12-04 (experimento do fim de semana, pedido do Cleber): faixa do DIA ANTERIOR.
 * Topo (maxima), fundo (minima) e meio do ultimo dia completo, no horario de Brasilia.
 *   - preco acima do meio  -> mercado de COMPRA (so LONG)
 *   - preco abaixo do meio -> mercado de VENDA (so SHORT)
 *   - preco colado no meio (faixa de +-MT5_PREV_DAY_MID_BAND do range) -> LATERAL, sem lado
 * Velas reais de 1H; null quando nao ha dado real (nunca fabrica nivel).
 */
import { getDeepCandles } from "./atr.js";

const BRT_OFFSET_MS = -3 * 3600_000;
const MIN_HOURS = 12; // dia com menos velas que isso (historico cortado) nao vale

export const prevDayMidGateActive = process.env.MT5_PREV_DAY_MID_GATE !== "false";
const MID_BAND = Number(process.env.MT5_PREV_DAY_MID_BAND ?? "0.1"); // 10% do range para cada lado do meio

export interface PrevDayRange {
  dia: string;
  topo: number;
  fundo: number;
  meio: number;
  faixaLateral: { de: number; ate: number };
  precoAtual: number;
  posicao: "ACIMA_DO_TOPO" | "ACIMA_DO_MEIO" | "NO_MEIO" | "ABAIXO_DO_MEIO" | "ABAIXO_DO_FUNDO";
  vies: "COMPRA" | "VENDA" | "LATERAL";
}

export async function getPrevDayRange(symbol: string, price?: number): Promise<PrevDayRange | null> {
  const candles = await getDeepCandles(symbol, "1H", 300);
  if (!candles || candles.length < 24) return null;
  const days = new Map<string, { high: number; low: number; n: number }>();
  for (const c of candles) {
    const ts = c.timestamp < 1e12 ? c.timestamp * 1000 : c.timestamp;
    const day = new Date(ts + BRT_OFFSET_MS).toISOString().slice(0, 10);
    const d = days.get(day) ?? { high: -Infinity, low: Infinity, n: 0 };
    d.high = Math.max(d.high, c.high);
    d.low = Math.min(d.low, c.low);
    d.n++;
    days.set(day, d);
  }
  const today = new Date(Date.now() + BRT_OFFSET_MS).toISOString().slice(0, 10);
  const prev = [...days.keys()].sort().filter((k) => k < today && (days.get(k)?.n ?? 0) >= MIN_HOURS).pop();
  if (!prev) return null;
  const { high, low } = days.get(prev)!;
  if (!(high > low)) return null;
  const now = Number.isFinite(price) && (price as number) > 0 ? (price as number) : candles[candles.length - 1].close;
  const meio = (high + low) / 2;
  const half = (high - low) * MID_BAND;
  const posicao: PrevDayRange["posicao"] =
    now > high ? "ACIMA_DO_TOPO" : now < low ? "ABAIXO_DO_FUNDO" : now > meio + half ? "ACIMA_DO_MEIO" : now < meio - half ? "ABAIXO_DO_MEIO" : "NO_MEIO";
  const vies = posicao === "NO_MEIO" ? "LATERAL" : now > meio ? "COMPRA" : "VENDA";
  const r = (v: number) => Number(v.toFixed(6));
  return { dia: prev, topo: r(high), fundo: r(low), meio: r(meio), faixaLateral: { de: r(meio - half), ate: r(meio + half) }, precoAtual: r(now), posicao, vies };
}

/** Mensagem de bloqueio, ou null se o lado bate com o vies do dia anterior. */
export function prevDaySideBlock(range: PrevDayRange, side: string): string | null {
  const ok = (side === "LONG" && range.vies === "COMPRA") || (side === "SHORT" && range.vies === "VENDA");
  if (ok) return null;
  return (
    `BLOQUEADO (experimento dia anterior): preco ${range.precoAtual} esta ${range.posicao} do dia ${range.dia} ` +
    `(topo ${range.topo}, meio ${range.meio}, fundo ${range.fundo}) -> mercado de ${range.vies}. ` +
    (range.vies === "LATERAL" ? "Colado no meio = lateral, nenhuma entrada." : `So ${range.vies === "COMPRA" ? "LONG" : "SHORT"} vale aqui.`)
  );
}
