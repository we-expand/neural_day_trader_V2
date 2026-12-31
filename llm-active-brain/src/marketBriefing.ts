/**
 * 2026-12-17 (pedido do Cleber: "tem que saber o que está acontecendo no mercado, para onde ele está caminhando,
 * o que aconteceu de supetão, o que não aconteceu, tudo"). Briefing de mercado montado a cada ciclo a partir de
 * DADO REAL do motor: movimento de cada ativo na última hora, nas 4 horas e no dia, quem está subindo e quem
 * caindo, movimento súbito (a última vela de 15m foi muito maior que o normal do ativo), agenda econômica
 * americana (o que saiu, o que está por vir, e o que deveria ter saído e não saiu) e manchetes.
 *
 * Nunca fabrica dado: ativo sem candle real aparece como "sem dado". Só contexto: a decisão continua da IA e da
 * mesa. A trava é só de LEITURA: abrir posição exige um briefing lido nos últimos minutos (ver tools.ts).
 */
import { getDeepCandles, getUsEconomicCalendar, type UsEconomicCalendar, type UsEconomicEvent } from "./atr.js";
import { getQuote } from "./mt5Broker.js";
import { getMarketNewsBriefing, formatNewsBlock } from "./news.js";

/** Ativos de referência do mercado mundial, sempre no briefing, além da cesta do usuário. */
export const BRIEFING_REFERENCE_SYMBOLS = ["SPX500", "NAS100", "US30", "GER40", "UK100", "EURUSD", "XAUUSD", "UKOUSD", "BTCUSD"];
const BRIEFING_MAX_SYMBOLS = 16;
const BRIEFING_CACHE_MS = 5 * 60_000;

/**
 * MACRO do dia (primeira coisa a checar, antes de qualquer timeframe menor). Dia = dia UTC.
 * Ontem: máxima, mínima, fechamento e o MEIO (média de máxima e mínima). Hoje: abertura, máxima, mínima.
 * Viés: preço ACIMA do meio de ontem favorece COMPRA; ABAIXO favorece VENDA. Só leitura de preço, nunca fabricado.
 */
export interface MacroDay {
  prevDate: string;
  prevHigh: number;
  prevLow: number;
  prevClose: number;
  prevMid: number;
  todayOpen: number | null;
  todayHigh: number | null;
  todayLow: number | null;
  last: number;
  vsPrevMid: "ACIMA" | "ABAIXO";
  /** Posição do preço no range de hoje (0% = mínima, 100% = máxima). null se não há range de hoje. */
  posInTodayRangePct: number | null;
  bias: "COMPRA" | "VENDA";
}

type OhlcCandle = { timestamp: number; open: number; high: number; low: number; close: number };

function utcDay(ts: number): string {
  return new Date(ts < 1e12 ? ts * 1000 : ts).toISOString().slice(0, 10);
}

export function computeMacroDay(candles: OhlcCandle[] | null, lastOverride?: number): MacroDay | null {
  if (!candles || candles.length < 24) return null;
  const byDay = new Map<string, { open: number; high: number; low: number; close: number }>();
  for (const c of candles) {
    if (!(c.high > 0) || !(c.low > 0) || !(c.close > 0)) continue;
    const d = utcDay(c.timestamp);
    const cur = byDay.get(d);
    if (!cur) byDay.set(d, { open: c.open, high: c.high, low: c.low, close: c.close });
    else {
      cur.high = Math.max(cur.high, c.high);
      cur.low = Math.min(cur.low, c.low);
      cur.close = c.close; // candles vêm em ordem cronológica: o último fecha o dia
    }
  }
  const today = utcDay(Date.now());
  const days = [...byDay.keys()].sort();
  const prevDate = days.filter((d) => d < today).pop();
  if (!prevDate) return null;
  const prev = byDay.get(prevDate)!;
  const prevMid = (prev.high + prev.low) / 2;
  const last = lastOverride != null && lastOverride > 0 ? lastOverride : candles[candles.length - 1].close;
  if (!(last > 0)) return null;
  const t = byDay.get(today) ?? null;
  const posInTodayRangePct = t && t.high > t.low ? ((last - t.low) / (t.high - t.low)) * 100 : null;
  return {
    prevDate,
    prevHigh: prev.high,
    prevLow: prev.low,
    prevClose: prev.close,
    prevMid,
    todayOpen: t ? t.open : null,
    todayHigh: t ? t.high : null,
    todayLow: t ? t.low : null,
    last,
    vsPrevMid: last >= prevMid ? "ACIMA" : "ABAIXO",
    posInTodayRangePct,
    bias: last >= prevMid ? "COMPRA" : "VENDA",
  };
}

export interface AssetMove {
  symbol: string;
  macro: MacroDay | null;
  ch1hPct: number | null;
  ch4hPct: number | null;
  chDayPct: number | null;
  /** Movimento da última vela de 15m (%), e se foi súbito (bem acima do normal dos últimos candles). */
  lastBar15mPct: number | null;
  sudden: boolean;
}

export interface MarketBriefing {
  builtAt: number;
  moves: AssetMove[];
  withData: number;
  up4h: number;
  down4h: number;
  breadth: "COMPRADOR" | "VENDEDOR" | "DIVIDIDO" | null;
  /** Frase curta de direção: quem lidera e quem apanha, e se o mercado está dividido. */
  direction: string;
  sudden: AssetMove[];
  calendar: UsEconomicCalendar | null;
  newsBlock: string;
}

let briefingCache: { builtAt: number; briefing: MarketBriefing } | null = null;
let briefingLastOkAt = 0;
let lastBreadth: "COMPRADOR" | "VENDEDOR" | "DIVIDIDO" | null = null;

/** Amplitude do mercado no último briefing: COMPRADOR/VENDEDOR (maioria clara nos 4h) ou DIVIDIDO. null sem dado. */
export function marketBreadth(): "COMPRADOR" | "VENDEDOR" | "DIVIDIDO" | null {
  return lastBreadth;
}

/** true só se um briefing foi montado com dado real nos últimos `maxAgeMs`. Sem leitura = sem abertura. */
export function marketBriefingReadOk(maxAgeMs: number): boolean {
  return briefingLastOkAt > 0 && Date.now() - briefingLastOkAt < maxAgeMs;
}

function pct(from: number, to: number): number | null {
  if (!(from > 0) || !Number.isFinite(to)) return null;
  return ((to - from) / from) * 100;
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

async function buildAssetMove(symbol: string): Promise<AssetMove> {
  const [c1h, c15m, quote] = await Promise.all([
    getDeepCandles(symbol, "1H", 96),
    getDeepCandles(symbol, "15m", 20),
    getQuote(symbol).catch(() => null),
  ]);
  const ch1hPct = c1h && c1h.length >= 2 ? pct(c1h[c1h.length - 2].close, c1h[c1h.length - 1].close) : null;
  const ch4hPct = c1h && c1h.length >= 5 ? pct(c1h[c1h.length - 5].close, c1h[c1h.length - 1].close) : null;
  const chDayPct = quote && Number.isFinite(quote.changePercent) && quote.changePercent !== 0 ? quote.changePercent : null;

  let lastBar15mPct: number | null = null;
  let sudden = false;
  if (c15m && c15m.length >= 8) {
    const last = c15m[c15m.length - 1];
    lastBar15mPct = pct(last.open, last.close);
    const previousMoves = c15m.slice(0, -1).map((c) => Math.abs(pct(c.open, c.close) ?? 0));
    const typical = median(previousMoves);
    if (lastBar15mPct != null) sudden = Math.abs(lastBar15mPct) >= Math.max(0.4, 3 * typical);
  }
  return { symbol, macro: computeMacroDay(c1h), ch1hPct, ch4hPct, chDayPct, lastBar15mPct, sudden };
}

let briefingBuilding = false;
// Última cesta pedida pelo ciclo, pra o timer de fundo montar o briefing com os ativos certos.
let lastBriefingBasket: string[] = [];

/** Último briefing pronto (sem esperar rede). Null se ainda não houve leitura. */
export function cachedMarketBriefing(): MarketBriefing | null {
  return briefingCache?.briefing ?? null;
}

/**
 * Dispara a montagem do briefing em segundo plano, sem bloquear o ciclo da IA. Se o cache ainda estiver
 * fresco ou já houver uma montagem em curso, não faz nada. A abertura continua travada pela leitura recente
 * (marketBriefingReadOk), então um briefing atrasado nunca libera entrada sozinho.
 */
export function kickMarketBriefing(userBasket: string[]): void {
  if (userBasket.length) lastBriefingBasket = userBasket;
  const fresh = briefingCache && Date.now() - briefingCache.builtAt < BRIEFING_CACHE_MS;
  if (fresh || briefingBuilding) return;
  briefingBuilding = true;
  getMarketBriefing(userBasket)
    .catch(() => null)
    .finally(() => {
      briefingBuilding = false;
    });
}

/**
 * 2026-12-17 (noite): o briefing só era renovado no início do ciclo, e o ciclo leva 15-24 min com o modelo
 * local -- a abertura, no fim do ciclo, achava o briefing velho (> 15 min) e era recusada. Na hora de abrir
 * posição, se o briefing passou de `maxAgeMs`, monta agora (dado real; se nada responder, continua recusando).
 */
export async function ensureFreshMarketBriefing(maxAgeMs: number, userBasket?: string[]): Promise<boolean> {
  if (marketBriefingReadOk(maxAgeMs)) return true;
  briefingCache = null; // força montar de novo, mesmo dentro dos 5 min de cache
  await getMarketBriefing(userBasket?.length ? userBasket : lastBriefingBasket).catch(() => null);
  return marketBriefingReadOk(maxAgeMs);
}

let briefingRefresherTimer: ReturnType<typeof setInterval> | undefined;

/** Renova o briefing em segundo plano a cada `intervalMs`, sem depender do ritmo do ciclo da IA. */
export function startMarketBriefingRefresher(intervalMs = 3 * 60_000): void {
  if (briefingRefresherTimer) return;
  briefingRefresherTimer = setInterval(() => kickMarketBriefing(lastBriefingBasket), intervalMs);
  briefingRefresherTimer.unref?.();
}

/** Monta (ou reaproveita, por 5 min) o briefing de mercado. Null só se nada pôde ser lido. */
export async function getMarketBriefing(userBasket: string[]): Promise<MarketBriefing | null> {
  if (userBasket.length) lastBriefingBasket = userBasket;
  if (briefingCache && Date.now() - briefingCache.builtAt < BRIEFING_CACHE_MS) return briefingCache.briefing;

  const symbols = [...new Set([...BRIEFING_REFERENCE_SYMBOLS, ...userBasket])].slice(0, BRIEFING_MAX_SYMBOLS);
  const moves = await Promise.all(symbols.map((s) => buildAssetMove(s)));
  const withData = moves.filter((m) => m.ch4hPct != null || m.chDayPct != null).length;

  const with4h = moves.filter((m) => m.ch4hPct != null);
  const up4h = with4h.filter((m) => (m.ch4hPct ?? 0) > 0).length;
  const down4h = with4h.filter((m) => (m.ch4hPct ?? 0) < 0).length;
  let direction: string;
  if (with4h.length === 0) { direction = "sem dado de 4 horas em nenhum ativo"; lastBreadth = null; }
  else if (up4h >= down4h * 2 && up4h >= 3) { direction = `mercado comprador nas últimas 4h (${up4h} sobem, ${down4h} caem)`; lastBreadth = "COMPRADOR"; }
  else if (down4h >= up4h * 2 && down4h >= 3) { direction = `mercado vendedor nas últimas 4h (${down4h} caem, ${up4h} sobem)`; lastBreadth = "VENDEDOR"; }
  else { direction = `mercado dividido nas últimas 4h (${up4h} sobem, ${down4h} caem)`; lastBreadth = "DIVIDIDO"; }

  const sorted = with4h.slice().sort((a, b) => (b.ch4hPct ?? 0) - (a.ch4hPct ?? 0));
  const leaders = sorted.slice(0, 3).map((m) => `${m.symbol} ${(m.ch4hPct ?? 0).toFixed(2)}%`).join(", ");
  const laggards = sorted.slice(-3).reverse().map((m) => `${m.symbol} ${(m.ch4hPct ?? 0).toFixed(2)}%`).join(", ");
  if (sorted.length >= 2) direction += `. Liderando: ${leaders}. Apanhando: ${laggards}`;

  let calendar: UsEconomicCalendar | null = null;
  try {
    calendar = await getUsEconomicCalendar();
  } catch {
    calendar = null;
  }
  const newsBriefing = await getMarketNewsBriefing().catch(() => null);
  const newsBlock = newsBriefing ? formatNewsBlock(newsBriefing) : "";

  // Só conta como lido se houve dado real de mercado (ao menos um ativo) -- sem isso, a trava não libera.
  const briefing: MarketBriefing = {
    builtAt: Date.now(),
    moves,
    withData,
    up4h,
    down4h,
    breadth: lastBreadth,
    direction,
    sudden: moves.filter((m) => m.sudden),
    calendar,
    newsBlock,
  };
  if (withData > 0) {
    briefingLastOkAt = Date.now();
    briefingCache = { builtAt: Date.now(), briefing };
    return briefing;
  }
  return null;
}

function fmtPct(v: number | null): string {
  return v == null ? "sem dado" : `${v >= 0 ? "+" : ""}${v.toFixed(2)}%`;
}

function fmtEvent(e: UsEconomicEvent): string {
  const when = new Date(e.time).toISOString().slice(11, 16);
  const act = e.actual ? `real ${e.actual}` : "SEM resultado ainda";
  return `${when} UTC ${e.event} (previsto ${e.forecast || "-"}, ${act})`;
}

/** Texto do briefing, pronto pro prompt da IA. Só fatos do motor; nada inventado. */
export function formatMarketBriefing(b: MarketBriefing): string {
  const lines: string[] = [];
  lines.push(`BRIEFING DE MERCADO (dado real, ${new Date(b.builtAt).toISOString().slice(11, 16)} UTC, ${b.withData} ativo(s) com dado):`);
  // MACRO primeiro: manda no dia. Só ativos com dia anterior real.
  const macroLines = b.moves
    .filter((m) => m.macro)
    .slice(0, 8)
    .map((m) => {
      const x = m.macro!;
      const pos = x.posInTodayRangePct == null ? "" : `, hoje no ${x.posInTodayRangePct.toFixed(0)}% do range do dia`;
      return `${m.symbol}: ontem (${x.prevDate}) máx ${x.prevHigh} / mín ${x.prevLow} / fechou ${x.prevClose}, meio de ontem ${x.prevMid.toFixed(4)}; preço ${x.last} está ${x.vsPrevMid} do meio -> viés ${x.bias}${pos}`;
    });
  if (macroLines.length) {
    lines.push("MACRO DO DIA (checar PRIMEIRO, antes de qualquer timeframe menor):");
    lines.push(...macroLines.map((l) => `- ${l}`));
  }
  if (b.breadth === "COMPRADOR") lines.push("POSTURA: mercado COMPRADOR. Compra a favor é o normal; NÃO empilhe várias compras no mesmo movimento, e venda contra só com confluência forte.");
  else if (b.breadth === "VENDEDOR") lines.push("POSTURA: mercado VENDEDOR. Venda a favor é o normal; NÃO empilhe várias vendas no mesmo movimento, e compra contra só com confluência forte.");
  else if (b.breadth === "DIVIDIDO") lines.push("POSTURA: mercado DIVIDIDO. Seletividade alta: poucas entradas, só com confluência clara.");
  lines.push(`- Direção: ${b.direction}.`);
  lines.push(
    "- Ativos (1h / 4h / dia): " +
      b.moves
        .filter((m) => m.ch1hPct != null || m.ch4hPct != null || m.chDayPct != null)
        .map((m) => `${m.symbol} ${fmtPct(m.ch1hPct)} / ${fmtPct(m.ch4hPct)} / ${fmtPct(m.chDayPct)}`)
        .join("; ") +
      "."
  );
  if (b.sudden.length) {
    lines.push("- MOVIMENTO SÚBITO agora (última vela de 15m muito acima do normal): " + b.sudden.map((m) => `${m.symbol} ${fmtPct(m.lastBar15mPct)}`).join(", ") + ". Não entre contra movimento súbito sem confirmação.");
  } else {
    lines.push("- Nenhum movimento súbito fora do normal nos ativos lidos.");
  }
  const cal = b.calendar;
  if (cal) {
    if (cal.mostRecentRelease) lines.push(`- Saiu recentemente: ${fmtEvent(cal.mostRecentRelease)}.`);
    if (cal.nextUpcoming) lines.push(`- Próximo evento de alto impacto: ${fmtEvent(cal.nextUpcoming)}.`);
    const missing = cal.highImpactToday.filter((e) => !e.actual && Date.now() - new Date(e.time).getTime() > 5 * 60_000);
    if (missing.length) lines.push(`- Deveria ter saído e NÃO saiu (sem resultado): ${missing.map(fmtEvent).join("; ")}.`);
    if (!cal.mostRecentRelease && !cal.nextUpcoming && cal.highImpactToday.length === 0) lines.push("- Agenda: sem evento de alto impacto hoje (EUA).");
  } else {
    lines.push("- Agenda econômica: fonte indisponível agora (não sei o que saiu nem o que está por vir).");
  }
  const opex = optionsExpiryNotice(new Date());
  if (opex) lines.push(opex);
  if (b.newsBlock) {
    lines.push(b.newsBlock.trim());
    lines.push("- NOTÍCIAS: antes de decidir, diga no log_thought quais manchetes acima mexem com cada ativo da cesta e em que direção (ou que nenhuma mexe). Use isso junto com o gráfico na entrada; notícia sozinha não é gatilho.");
  }
  return lines.join("\n");
}

/**
 * Vencimento de opções nos EUA (2026-12-18, Cleber: "está tendo bruxaria nos EUA hoje"). É data de calendário fixa,
 * quase nunca vira manchete nem entra na agenda econômica -- por isso o motor não sabia. Terceira sexta do mês
 * (hora de Nova York); em março/junho/setembro/dezembro vencem juntos futuros e opções de índice e de ações
 * ("quadruple witching") e o S&P rebalanceia no fechamento. Feriado na sexta muda a data e não é tratado aqui.
 */
export function optionsExpiryNotice(now: Date): string | null {
  const ny = new Date(now.toLocaleString("en-US", { timeZone: "America/New_York" }));
  const day = ny.getDate();
  if (ny.getDay() !== 5 || day < 15 || day > 21) return null;
  const quarterly = [2, 5, 8, 11].includes(ny.getMonth());
  if (quarterly) {
    return "- HOJE É VENCIMENTO TRIMESTRAL NOS EUA (\"quadruple witching\": futuros e opções de índice e de ações vencem juntos; rebalanceamento do S&P no fechamento). " +
      "Espere movimento sem direção e pavios na abertura (11:30 Brasília) e volume enorme no fim do pregão (17:00-18:00 Brasília) em SPX500, NAS100, US30 e US2000. " +
      "Nesses índices: menos convicção em rompimento, stop não colado em nível óbvio, evite entrar nos 30 min da abertura e na última hora.";
  }
  return "- Hoje é vencimento mensal de opções nos EUA (terceira sexta): índices americanos podem ficar presos perto de níveis redondos e dar pavios na abertura e no fechamento. Cautela extra em rompimento.";
}
