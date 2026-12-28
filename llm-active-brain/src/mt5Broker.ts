/**
 * Preço real do MESMO pipeline que o motor mecânico do Neural Day Trader usa
 * (rota `/mt5-prices` do Supabase, autenticada com METAAPI_TOKEN — conta de
 * plataforma, não credencial do usuário) — ver `RealMarketDataService.ts`
 * (`fetchMT5Data`) no repo principal, esta função espelha exatamente aquela
 * chamada. Nenhuma dependência de Binance/cripto: 2026-08-29, pedido do
 * Cleber — "não precisamos utilizar a Binance... com a nossa cesta de
 * ativos... como se estivesse no lugar do motor que a gente tinha
 * desenvolvido".
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "./config.js";
import { recordTick } from "./tickHistory.js";
import { getStreamTick } from "./streamingTicks.js";
import { withSpan } from "./otelHelpers.js";

interface Mt5PriceTick {
  price: number;
  bid?: number;
  ask?: number;
  change?: number;
  changePercent?: number;
  /** Horario REAL do tick na corretora (`tickerData.time` da MetaAPI, repassado por /mt5-prices). */
  timestamp?: string;
}

export interface Mt5Quote {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  changePercent: number;
  /** Spread real do MESMO tick, em % do bid. NaN quando o provedor nao mandou bid/ask separados. */
  spreadPct: number;
  /** Idade real do tick (agora - horario do tick na corretora), em segundos. null se o provedor nao mandou timestamp. */
  tickAgeSeconds: number | null;
  /** true quando o tick e mais velho que STALE_TICK_MS -- preco REAL, porem morto (mercado fechado / feed parado). */
  stale: boolean;
  /** true quando bid/ask/preco ficam IGUAIS por FROZEN_FEED_MS ou mais, mesmo com horario de tick "fresco" (feed travado). */
  frozen?: boolean;
  /** Ha quantos segundos o preco esta parado (null quando nao se aplica). */
  frozenForSeconds?: number | null;
}

// 🔴 2026-08-30 (investigacao de feed travado / spread anormal): a resposta de
// /mt5-prices ja carregava `timestamp` (horario REAL do tick na corretora,
// `tickerData.time` da MetaAPI) e este modulo simplesmente IGNORAVA esse campo.
// Consequencia medida ao vivo neste dia: XPTUSD (platina, mercado FECHADO no
// fim de semana) devolvia bid=1819.93/ask=1828.36 com timestamp
// 2026-08-28T20:59:58Z -- ~29,8 HORAS de idade -- e o agente consumia isso como
// se fosse cotacao viva, alimentando ate o historico de tick (tickHistory.ts)
// com o mesmo preco morto a cada 10s, fabricando uma "tendencia LATERAL" e uma
// "volatilidade" que nao existem. Nada disso era SIMULATED (o dado e real), so
// estava MORTO -- exatamente o tipo de coisa que a convencao do projeto manda
// sinalizar explicitamente em vez de mascarar.
// 120s de tolerancia: a maior lacuna legitima medida entre ticks nesta cesta
// (fim de semana, conta MetaAPI compartilhada) foi ~25s; 120s da folga larga
// sem deixar passar mercado fechado (horas/dias).
const STALE_TICK_MS = 120_000;

// 🔴 2026-12-17 (pedido do Cleber: "antes de entrar num ativo, ver se o feed
// esta estavel ou travado"): o teste de idade acima NAO pega feed travado com
// horario de tick "fresco" -- NAS100/GER40/SOLUSD foram vistos devolvendo o
// MESMO preco por dezenas de minutos, com o tick sempre datado de agora.
// Regra: preco+bid+ask identicos por FROZEN_FEED_MS (90s) de observacao
// continua. Se o motor passou mais de FROZEN_CALL_GAP_MS sem consultar o
// simbolo, a contagem recomeca (nao sabemos o que aconteceu nesse intervalo).
// Mercado parado de verdade em instrumento liquido quase nunca fica 90s
// identico em bid e ask; quando acontecer, a entrada so espera, nunca forca.
const FROZEN_FEED_MS = 90_000;
const FROZEN_CALL_GAP_MS = 30_000;
const frozenStateBySymbol: Record<string, { key: string; since: number; lastCall: number; logged: boolean }> = {};

/** Ultimo horario de tick JA gravado no historico, por simbolo (dedupe -- ver recordTick abaixo). */
const lastRecordedTickTimeBySymbol: Record<string, number> = {};

// 🔴 2026-08-29 (achado da auditoria): 7 posicoes BTCUSD abertas no MESMO
// preco exato ao longo de 12min (feed provavelmente travado num tick velho
// sem sinalizar SIMULATED, que so cobre preco FABRICADO, nao preco REAL
// porem obsoleto). Isso so registra/avisa -- a trava de bloqueio de verdade
// fica em tools.ts/open_position (nao abre 2x no mesmo preco). Aqui e so
// para deixar rastro no log quando acontecer, pra confirmar se e feed
// travado ou coincidencia de mercado muito parado.
let lastPriceBySymbol: Record<string, number> = {};
let repeatCountBySymbol: Record<string, number> = {};

// 🔴 2026-08-29 (pedido do Cleber, "as entradas nao estao contemplando o
// spread"): antes, abertura/fechamento/PnL flutuante usavam um unico "price"
// (o mid/last tick) -- isso escondia o custo real de operar (o LLM comprava e
// vendia no MESMO preco, como se o spread nao existisse). Agora devolve
// bid/ask reais do MESMO tick da MetaAPI -- quem usa esta cotacao pra abrir/
// fechar posicao (tools.ts, neuralBridge.ts) preenche no lado certo: LONG
// compra no ask e vende (fecha) no bid, SHORT vende no bid e compra (fecha)
// no ask. Efeito esperado (pedido explicito): uma posicao recem-aberta ja
// mostra PnL flutuante igual a -spread ate o preco andar o suficiente pra
// cobrir esse custo -- exatamente como uma corretora real mostra. Se o
// provedor nao devolver bid/ask (raro), cai pra price em ambos -- spread
// vira 0 nesse caso, nunca inventa um spread fabricado.
function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// 🔴 2026-08-29 (achado real): open_position/close_position chamam getQuote
// de novo internamente (nao reaproveitam a cotacao que o LLM ja tinha visto
// via get_mt5_quote segundos antes) -- uma unica falha transitoria de rede
// contra o endpoint MetaAPI compartilhado (rate-limit/504, risco cronico ja
// documentado no CLAUDE.md) fazia open_position devolver "sem cotacao
// disponivel" e abortar a entrada, mesmo com o feed saudavel no instante
// seguinte. 3 tentativas com pequeno backoff absorve esse tipo de soluco sem
// mascarar uma falha real e persistente (essa ainda devolve null no fim).
const QUOTE_RETRY_ATTEMPTS = 3;
const QUOTE_RETRY_DELAY_MS = 500;

/** Tick do streaming quando fresco; so os simbolos sem tick fresco vao pro REST (ver streamingTicks.ts). */
// 2026-12-28: recuo do REST depois de 429 da MetaAPI (ver fetchTicks e fetchTicksRest).
const REST_RATE_LIMIT_BACKOFF_MS = 20_000;
let restRateLimitedUntil = 0;

async function fetchTicks(symbols: string[]): Promise<Map<string, Mt5PriceTick> | null> {
  const bySymbol = new Map<string, Mt5PriceTick>();
  const missing: string[] = [];
  for (const symbol of symbols) {
    const streamed = getStreamTick(symbol);
    if (streamed) bySymbol.set(symbol, streamed);
    else missing.push(symbol);
  }
  if (missing.length === 0) return bySymbol;
  // 2026-12-28 (parte B aprovada pelo Cleber): quando a MetaAPI devolveu 429 na rota REST, não bater de novo
  // por um tempo. Só o stream (já coletado acima) vale durante o recuo. Chamar em rajada piora o limite da conta.
  if (Date.now() < restRateLimitedUntil) return bySymbol.size > 0 ? bySymbol : null;
  const rest = await fetchTicksRest(missing);
  if (rest) for (const [symbol, tick] of rest) bySymbol.set(symbol, tick);
  return bySymbol.size > 0 ? bySymbol : null;
}

// 2026-12-20: o servidor só usa o tick da corretora para BTCUSD quando recebe
// `accountId` junto de preferBroker. O motor nunca mandava o id (a mudança de 12-17
// ficou inerte), então decidia com Binance e executava na Infinox (~US$ 14 de
// diferença medida). Lê a conta conectada uma vez e guarda por 10 min.
let brokerAccountIdCache: { value: string | null; at: number } | null = null;
async function resolveBrokerAccountId(): Promise<string | null> {
  if (brokerAccountIdCache && Date.now() - brokerAccountIdCache.at < 10 * 60 * 1000) return brokerAccountIdCache.value;
  try {
    const sb = createClient(config.neuralSupabaseUrl, config.neuralSupabaseServiceRoleKey);
    const { data } = await sb.from("broker_credentials").select("account_id").not("account_id", "is", null).limit(1).maybeSingle();
    brokerAccountIdCache = { value: data?.account_id ?? null, at: Date.now() };
  } catch {
    brokerAccountIdCache = { value: null, at: Date.now() };
  }
  return brokerAccountIdCache.value;
}

async function fetchTicksRest(symbols: string[]): Promise<Map<string, Mt5PriceTick> | null> {
  const url = `${config.neuralSupabaseUrl}/functions/v1/server/mt5-prices`;
  try {
    const wantsBroker = symbols.includes("BTCUSD");
    const accountId = wantsBroker ? await resolveBrokerAccountId() : null;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.neuralSupabaseAnonKey}`,
        "Content-Type": "application/json",
      },
      // 🔴 2026-12-17: preferBroker faz o servidor pegar o BTCUSD do proprio broker
      // (mesmo tick do MetaTrader). 2026-12-20: o servidor exige accountId junto.
      body: JSON.stringify({ symbols, preferBroker: wantsBroker && !!accountId, ...(accountId ? { accountId } : {}) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const result = await res.json();
    if (result.source === "SIMULATED" || !Array.isArray(result?.prices)) return null;
    const bySymbol = new Map<string, Mt5PriceTick>();
    let rateLimited = 0;
    for (const tick of result.prices as (Mt5PriceTick & { symbol?: string; error?: string })[]) {
      if (tick?.error && /429/.test(String(tick.error))) rateLimited++;
      if (tick?.symbol) bySymbol.set(tick.symbol, tick);
    }
    if (rateLimited > 0) {
      restRateLimitedUntil = Date.now() + REST_RATE_LIMIT_BACKOFF_MS;
      console.warn(`[mt5Broker] MetaAPI 429 em ${rateLimited} símbolo(s): REST pausado por ${REST_RATE_LIMIT_BACKOFF_MS / 1000}s, usando só o stream.`);
    }
    return bySymbol;
  } catch {
    return null;
  }
}

function processTick(symbol: string, tick: Mt5PriceTick | null | undefined): Mt5Quote | null {
    if (!tick || !Number.isFinite(tick.price) || tick.price <= 0) return null;

    if (lastPriceBySymbol[symbol] === tick.price) {
      repeatCountBySymbol[symbol] = (repeatCountBySymbol[symbol] ?? 1) + 1;
      if (repeatCountBySymbol[symbol] >= 3) {
        console.warn(
          `[mt5Broker] ⚠️ ${symbol} devolveu o MESMO preco (${tick.price}) ${repeatCountBySymbol[symbol]}x seguidas -- ` +
            `possivel feed travado (tick obsoleto, nao SIMULATED). Investigar se persistir.`
        );
      }
    } else {
      repeatCountBySymbol[symbol] = 1;
      lastPriceBySymbol[symbol] = tick.price;
    }

    const bid = Number.isFinite(tick.bid) ? (tick.bid as number) : tick.price;
    const ask = Number.isFinite(tick.ask) ? (tick.ask as number) : tick.price;
    const hasRealSpread = Number.isFinite(tick.bid) && Number.isFinite(tick.ask) && bid > 0;
    const spreadPct = hasRealSpread ? ((ask - bid) / bid) * 100 : NaN;

    // 🔴 2026-12-17: detecta feed travado (preco+bid+ask parados por FROZEN_FEED_MS).
    const frozenKey = `${tick.price}|${bid}|${ask}`;
    const nowForFrozenMs = Date.now();
    const prevFrozen = frozenStateBySymbol[symbol];
    const sameAsBefore = !!prevFrozen && prevFrozen.key === frozenKey && nowForFrozenMs - prevFrozen.lastCall <= FROZEN_CALL_GAP_MS;
    const frozenSince = sameAsBefore ? prevFrozen!.since : nowForFrozenMs;
    const frozenForMs = nowForFrozenMs - frozenSince;
    const frozen = frozenForMs >= FROZEN_FEED_MS;
    let frozenLogged = sameAsBefore ? prevFrozen!.logged : false;
    if (frozen && !frozenLogged) {
      frozenLogged = true;
      console.warn(
        `[mt5Broker] ⚠️ ${symbol}: FEED TRAVADO -- preco ${tick.price} (bid ${bid} / ask ${ask}) parado ha ` +
          `${(frozenForMs / 1000).toFixed(0)}s, mesmo com horario de tick recente. Entrada NOVA bloqueada neste ativo ate o preco mexer.`
      );
    }
    frozenStateBySymbol[symbol] = { key: frozenKey, since: frozenSince, lastCall: nowForFrozenMs, logged: frozenLogged };

    // Idade REAL do tick na corretora. Clamp em 0: a MetaAPI as vezes devolve
    // timestamp alguns segundos a FRENTE do relogio local (skew medido: ate
    // ~3s) -- idade negativa nao existe, mas nao e sinal de problema nenhum.
    const tickTimeMs = tick.timestamp ? new Date(tick.timestamp).getTime() : NaN;
    const hasTickTime = Number.isFinite(tickTimeMs);
    const tickAgeMs = hasTickTime ? Math.max(0, Date.now() - tickTimeMs) : null;
    const stale = tickAgeMs !== null && tickAgeMs > STALE_TICK_MS;
    if (stale) {
      console.warn(
        `[mt5Broker] ⚠️ ${symbol}: tick REAL porem OBSOLETO (${(tickAgeMs! / 1000).toFixed(0)}s de idade, ` +
          `horario do tick ${tick.timestamp}) -- mercado provavelmente fechado ou feed parado. ` +
          `Cotacao devolvida marcada como stale (open_position bloqueia; PnL/fechamento continuam usando o ultimo preco real conhecido).`
      );
    }

    // 🔴 2026-08-29 (achado do Cleber: "não está conseguindo ver pra onde o
    // mercado está indo"): todo tick REAL (nunca chega aqui se for SIMULATED,
    // ver checagem acima) alimenta o histórico em memória deste processo --
    // ver tickHistory.ts. É o que passa a sustentar tendência/volatilidade/
    // momentum quando o endpoint de candles (fonte original dessas métricas)
    // está fora do ar, como está agora.
    // 🔴 2026-08-30: so grava no historico tick VIVO e NOVO. Antes, todo
    // retorno da rota virava uma "amostra" -- inclusive o mesmo tick morto de
    // XPTUSD repetido a cada 10s -- o que fabricava serie temporal (tendencia
    // LATERAL, volatilidade, extensao) em cima de um unico preco de 30h atras.
    // Dedupe pelo horario do tick da corretora: dois retornos do MESMO tick
    // sao a mesma observacao, nao duas.
    if (!stale) {
      const alreadyRecorded = hasTickTime && lastRecordedTickTimeBySymbol[symbol] === tickTimeMs;
      if (!alreadyRecorded) {
        if (hasTickTime) lastRecordedTickTimeBySymbol[symbol] = tickTimeMs;
        recordTick(symbol, tick.price, hasTickTime ? tickTimeMs : Date.now());
      }
    }

    return {
      symbol,
      price: tick.price,
      bid,
      ask,
      changePercent: tick.changePercent ?? 0,
      spreadPct,
      tickAgeSeconds: tickAgeMs === null ? null : Number((tickAgeMs / 1000).toFixed(1)),
      stale,
      frozen,
      frozenForSeconds: frozen ? Number((frozenForMs / 1000).toFixed(0)) : null,
    };
}

// 🔴 2026-09-02 (achado real: rate-limit crônico da conta MetaAPI
// compartilhada piorando mesmo depois de reduzir a cesta 16→10→7 -- ver
// SESSAO_2026-09-02_RATE_LIMIT_METAAPI_BATCH_QUOTES.md): cada get_mt5_quote,
// open_position, close_position e enforceMt5StopsAndTargets disparava sua
// PRÓPRIA requisição a /mt5-prices com 1 símbolo só -- um ciclo de 10s com 7
// ativos na cesta virava até 7+ requisições HTTP sequenciais separadas
// disputando a mesma conta com o polling do Gráfico no navegador. O TTL do
// cache compartilhado do servidor é de só 2,5s (`PRICE_CACHE_TTL_MS`), então
// símbolos diferentes quase nunca reaproveitavam cache entre si. Agora
// `primeQuotes` busca a cesta INTEIRA numa única requisição por ciclo (o
// endpoint já suporta `symbols: [...]` e já teria concorrência limitada
// internamente pra um lote só) e populated um cache local de curta duração;
// `getQuote` lê desse cache primeiro, só cai pro fetch individual (com retry)
// se o símbolo não foi priming ou o cache expirou -- nunca perde a proteção
// existente, só evita repetir a mesma cotação 5-7x por ciclo.
// 🔴 2026-09-03: subido de 8s pra 12s -- menor que 2 ticks do stop-watchdog
// (5s cada, ver STOP_WATCHDOG_INTERVAL_MS em index.ts) fazia praticamente
// TODO tick com posição aberta errar o cache e disparar fetch individual
// novo, alvo fácil de virar rajada sob rate-limit (ver getQuoteSingleAttempt
// acima). 12s garante que pelo menos 1 em cada 2 ticks reaproveita o cache.
const QUOTE_CACHE_TTL_MS = 12_000;
const quoteCache = new Map<string, { quote: Mt5Quote; fetchedAtMs: number }>();

function cacheQuote(quote: Mt5Quote) {
  quoteCache.set(quote.symbol, { quote, fetchedAtMs: Date.now() });
}

function getFreshCachedQuote(symbol: string, maxAgeMs: number = QUOTE_CACHE_TTL_MS): Mt5Quote | null {
  const entry = quoteCache.get(symbol);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAtMs > maxAgeMs) return null;
  return entry.quote;
}

/** Há cotação ainda dentro do TTL do cache local (não faz rede). */
export function hasFreshQuote(symbol: string): boolean {
  return getFreshCachedQuote(symbol) !== null;
}

/** Busca a cesta inteira numa única requisição e popula o cache -- chamar 1x por ciclo, antes do agente decidir. Nunca lança: falha silenciosa aqui só significa que getQuote cai pro fetch individual de sempre. */
export async function primeQuotes(symbols: string[]): Promise<void> {
  if (symbols.length === 0) return;
  const ticksBySymbol = await fetchTicks(symbols);
  if (!ticksBySymbol) return;
  for (const symbol of symbols) {
    const quote = processTick(symbol, ticksBySymbol.get(symbol));
    if (quote) cacheQuote(quote);
  }
}

async function fetchQuoteOnce(symbol: string): Promise<Mt5Quote | null> {
  const ticksBySymbol = await fetchTicks([symbol]);
  const quote = processTick(symbol, ticksBySymbol?.get(symbol));
  if (quote) cacheQuote(quote);
  return quote;
}

export async function getQuote(symbol: string): Promise<Mt5Quote | null> {
  const cached = getFreshCachedQuote(symbol);
  if (cached) return cached;

  return withSpan("market.signal_received", { "market.symbol": symbol, "market.source": "mt5" }, async (span) => {
    for (let attempt = 1; attempt <= QUOTE_RETRY_ATTEMPTS; attempt++) {
      const quote = await fetchQuoteOnce(symbol);
      if (quote) {
        span.setAttributes({ "market.attempt": attempt, "market.price": quote.price });
        return quote;
      }
      if (attempt < QUOTE_RETRY_ATTEMPTS) await sleep(QUOTE_RETRY_DELAY_MS * attempt);
    }
    span.setAttribute("market.attempt", QUOTE_RETRY_ATTEMPTS);
    return null;
  });
}

// 🔴 2026-09-03 (achado ao vivo: NAS100 travando no Gráfico do cliente,
// "só ele" -- causa raiz era o PRÓPRIO motor, não o navegador): o
// stop-watchdog (index.ts, roda sozinho a cada 5s pra TODA posição aberta,
// fora do ritmo lento do ciclo do LLM) chamava `getQuote` normal -- com
// cache de 8s (mais curto que 2 ticks de 5s) e até 3 retries por chamada
// (QUOTE_RETRY_ATTEMPTS acima), um símbolo com posição aberta virava alvo
// de rajadas de requisição individual (não-batched) na conta MetaAPI
// compartilhada, sempre que ela já estivesse sob rate-limit -- confirmado
// no log real: só NAS100 (único com posição aberta na sessão) mostrando
// "endpoint lento/rate-limited/off" repetidamente, competindo pela mesma
// cota que o Gráfico do cliente usa pra esse mesmo símbolo. O watchdog já
// tenta de novo sozinho no próximo tick (5s) se falhar -- não precisa
// insistir 3x imediatamente na mesma cota já saturada, isso só piora.
// 🔴 2026-09-09 (achado real via log + llm-council: overshoot de stop de
// ~115 pontos num BTCUSD, saida 78760.19 vs stop 78875.65, perda $5,12 vs
// risco orcado de $2 -- ver SESSAO_2026-09-09_LLM_COUNCIL...md): o watchdog
// roda a cada 3s (STOP_WATCHDOG_INTERVAL_MS em index.ts) mas lia do MESMO
// `quoteCache` compartilhado com o caminho de raciocinio do LLM, cujo TTL
// foi subido pra 12s (ver QUOTE_CACHE_TTL_MS acima) por um motivo real
// (rate-limit da MetaAPI). Resultado: o watchdog podia ficar ate ~12s
// "cego" reaproveitando o mesmo tick, em vez dos ~3s pretendidos pelo
// proprio design (comentario de 2026-09-03 acima ja dizia "roda a cada
// poucos segundos, DESACOPLADO" -- na pratica nao estava desacoplado do
// TTL do caminho de raciocinio). Confirmado no log real que o overshoot
// coincidiu com um episodio de degradacao do feed (AUS200 preso no mesmo
// preco 3x seguidas, ciclo do LLM expirando por timeout) -- exatamente a
// janela em que esse cache de 12s mais atrasa a deteccao. Fix: watchdog
// agora exige cotacao com no maximo `maxAgeMs` (default = intervalo real
// do watchdog, nao mais o TTL de 12s do caminho de raciocinio) -- cai pro
// fetch individual de sempre (ja com retry/backoff existente) se o cache
// estiver mais velho que isso. Nao muda multiplicador/distancia de stop
// (fora do erro categorico ja catalogado de 04/09) -- so aperta o quao
// velha uma cotacao pode ser antes do watchdog agir sobre ela.
// 🔴 2026-09-11 (achado ao vivo, pedido do Cleber -- "não encostou no
// estoque, não parou a operação, vai ficar subindo pra sempre"): LNKUSD
// SHORT (stop 11.822) correu ate 11.932 sem fechar -- confirmado no log que
// o simbolo ficou "rate-limited/off" repetidamente exatamente nessa janela,
// e getQuoteSingleAttempt (1 unica tentativa, sem retry) devolvia null toda
// vez -- enforceMt5StopsAndTargets so faz `continue` num quote null (nunca
// lanca), entao o watchdog nunca teve dado pra agir E nunca deixou rastro
// nenhum no log (silencio total, nao e erro/excecao). Antes, essa unica
// tentativa existia de proposito pra nao insistir numa cota ja saturada
// (ver comentario de 2026-09-03 acima) -- mas isso protegia contra rajada,
// nao contra "nunca tenta uma 2a vez". Agora tenta 1x mais, com um pequeno
// atraso, ANTES de desistir -- ainda muito mais leve que o retry de 3x do
// getQuote() normal (usado no caminho de raciocinio, nao safety-critical),
// mas cobre o blip mais comum sem reintroduzir rajada.
const WATCHDOG_QUOTE_RETRY_DELAY_MS = 400;

export async function getQuoteSingleAttempt(
  symbol: string,
  maxAgeMs: number = QUOTE_CACHE_TTL_MS
): Promise<Mt5Quote | null> {
  const cached = getFreshCachedQuote(symbol, maxAgeMs);
  if (cached) return cached;
  const first = await fetchQuoteOnce(symbol);
  if (first) return first;
  await sleep(WATCHDOG_QUOTE_RETRY_DELAY_MS);
  return fetchQuoteOnce(symbol);
}
