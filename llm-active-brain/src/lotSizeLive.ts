/**
 * Tamanho do lote em USD com câmbio AO VIVO (2026-12-29, pedido do Cleber:
 * "converter ao vivo" -- nada de câmbio fixo/achômetro).
 *
 * Contexto: os ativos cotados em dólar usam `LOT_SIZE` (contractSize real da
 * spec MetaAPI, conferido 2026-12-29 pra toda a cesta). Os que têm moeda de
 * lucro ou base diferente de USD precisam converter pelo câmbio do momento.
 *
 * Duas formas, ambas conferidas contra a spec real (contractSize / profitCurrency):
 *  - "cfd": índice/metal com moeda de lucro Q (ex.: GER40 em EUR, JPN225 em JPY).
 *      notional por unidade de preço em USD = contractSize * USD(Q)
 *  - "fx": par de moedas com base B (ex.: AUDJPY, base AUD, cotado em JPY).
 *      notional em USD por lote = contractSize * USD(B), e o lote em unidades do
 *      preço = notional / preço. Em USDJPY a base é USD -> contractSize / preço.
 *
 * Regras: câmbio que falta ou está velho NÃO cai num número fixo -- lança erro e
 * a entrada é recusada com a mensagem explícita. Fechamento não depende disso.
 */
import { getQuote } from "./mt5Broker.js";
import { LOT_SIZE } from "./assetBasket.js";

type Conversion =
  | { kind: "cfd"; contract: number; ccy: string }
  | { kind: "fx"; contract: number; baseCcy: string };

export const LOT_CONVERSION: Record<string, Conversion> = {
  // Índices/metal com moeda de lucro não-USD
  GER40: { kind: "cfd", contract: 1, ccy: "EUR" },
  FRA40: { kind: "cfd", contract: 1, ccy: "EUR" },
  UK100: { kind: "cfd", contract: 1, ccy: "GBP" },
  AUS200: { kind: "cfd", contract: 1, ccy: "AUD" },
  JPN225: { kind: "cfd", contract: 100, ccy: "JPY" },
  HKG33: { kind: "cfd", contract: 10, ccy: "HKD" },
  XAUJPY: { kind: "cfd", contract: 100, ccy: "JPY" },
  // Pares de moedas (base diferente de USD em vários)
  EURUSD: { kind: "fx", contract: 100000, baseCcy: "EUR" },
  AUDUSD: { kind: "fx", contract: 100000, baseCcy: "AUD" },
  NZDUSD: { kind: "fx", contract: 100000, baseCcy: "NZD" },
  USDJPY: { kind: "fx", contract: 100000, baseCcy: "USD" },
  AUDJPY: { kind: "fx", contract: 100000, baseCcy: "AUD" },
  NZDJPY: { kind: "fx", contract: 100000, baseCcy: "NZD" },
  EURJPY: { kind: "fx", contract: 100000, baseCcy: "EUR" },
  GBPJPY: { kind: "fx", contract: 100000, baseCcy: "GBP" },
  USDCNH: { kind: "fx", contract: 100000, baseCcy: "USD" },
  USDSGD: { kind: "fx", contract: 100000, baseCcy: "USD" },
  USDTWD: { kind: "fx", contract: 100000, baseCcy: "USD" },
  AUDNZD: { kind: "fx", contract: 100000, baseCcy: "AUD" },
};

/** Par da corretora cuja cotação dá o câmbio de cada moeda pra USD (USD por 1 unidade). */
const RATE_PAIR: Record<string, { pair: string; invert: boolean }> = {
  EUR: { pair: "EURUSD", invert: false },
  GBP: { pair: "GBPUSD", invert: false },
  AUD: { pair: "AUDUSD", invert: false },
  NZD: { pair: "NZDUSD", invert: false },
  JPY: { pair: "USDJPY", invert: true },
  CNH: { pair: "USDCNH", invert: true },
  SGD: { pair: "USDSGD", invert: true },
  TWD: { pair: "USDTWD", invert: true },
  HKD: { pair: "USDHKD", invert: true }, // tradeMode DISABLED na corretora: fica sem câmbio -> recusa
};

const MAX_RATE_AGE_MS = 120_000;
const rates = new Map<string, { usdPerUnit: number; at: number }>();

/** Atualiza o câmbio ao vivo das moedas usadas pela cesta. Chamar no início do ciclo e antes de dimensionar. */
export async function primeLotFx(): Promise<void> {
  const ccys = new Set(Object.values(LOT_CONVERSION).map((c) => (c.kind === "cfd" ? c.ccy : c.baseCcy)));
  await Promise.all(
    [...ccys].filter((c) => c !== "USD").map(async (ccy) => {
      const spec = RATE_PAIR[ccy];
      if (!spec) return;
      try {
        const q = await getQuote(spec.pair);
        if (!q || q.stale || !Number.isFinite(q.price) || q.price <= 0) return;
        rates.set(ccy, { usdPerUnit: spec.invert ? 1 / q.price : q.price, at: Date.now() });
      } catch {
        // falha silenciosa aqui: lotSizeOf recusa com erro explícito se faltar câmbio
      }
    })
  );
}

function usdPerUnit(ccy: string): number {
  if (ccy === "USD") return 1;
  const r = rates.get(ccy);
  if (!r) throw new Error(`câmbio ao vivo ${ccy}/USD indisponível (${RATE_PAIR[ccy]?.pair ?? "sem par"}) -- tamanho de posição não calculado`);
  if (Date.now() - r.at > MAX_RATE_AGE_MS) {
    throw new Error(`câmbio ${ccy}/USD velho (${Math.round((Date.now() - r.at) / 1000)}s) -- tamanho de posição não calculado`);
  }
  return r.usdPerUnit;
}

/**
 * Lote em unidades do preço, igual ao antigo `LOT_SIZE[symbol]` mas com câmbio
 * ao vivo: amountUsd = lots * lotSizeOf(symbol, price) * price.
 * Lança erro se o câmbio necessário não estiver disponível.
 */
export function lotSizeOf(symbol: string, price: number): number {
  const s = symbol.toUpperCase();
  const conv = LOT_CONVERSION[s];
  if (!conv) {
    const v = LOT_SIZE[s];
    if (!v) throw new Error(`${s} sem LOT_SIZE conhecido`);
    return v;
  }
  if (conv.kind === "cfd") return conv.contract * usdPerUnit(conv.ccy);
  if (!Number.isFinite(price) || price <= 0) throw new Error(`${s}: preço inválido para converter o lote`);
  return (conv.contract * usdPerUnit(conv.baseCcy)) / price;
}
