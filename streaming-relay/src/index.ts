/**
 * 🔌 STREAMING RELAY — MetaAPI (streaming/WebSocket) → Supabase Realtime
 *
 * Serviço sempre-ligado (Fly.io). Mantém UMA conexão de streaming persistente
 * com a conta MetaAPI de plataforma e repassa cada tick recebido pro canal
 * Supabase Realtime `turbo-main-channel` (evento `price-update`) — o MESMO
 * canal/formato que `src/app/hooks/useSupabaseRealtimeTurbo.ts` já sabe
 * consumir (hoje só ligado a 3 componentes secundários; o objetivo desta
 * mudança é o Dashboard/Ticker/AI real passarem a consumir daqui em vez de
 * fazer polling HTTP em `/mt5-prices`).
 *
 * Token MetaAPI e service_role do Supabase só existem aqui (env vars do
 * Fly.io) — nunca chegam ao navegador. Ver CLAUDE.md do projeto sobre a
 * Fase 1 de segurança (token nunca no client).
 */
import MetaApi, { SynchronizationListener, MetatraderSymbolPrice } from 'metaapi.cloud-sdk';
import { createClient } from '@supabase/supabase-js';
import WebSocket from 'ws';
import { ALL_ASSETS } from '../../src/app/config/assetDatabase.js';
import { isAvailableOnBroker, isCryptoCfdAvailable, getBrokerSymbol } from '../../src/app/config/brokerRegistry.js';
import { DEFAULT_ANALYSIS_BASKET } from '../../src/app/config/defaultBasket.js';

const METAAPI_TOKEN = requireEnv('METAAPI_TOKEN');
const METAAPI_ACCOUNT_ID = requireEnv('METAAPI_ACCOUNT_ID');
// Conta de FEED opcional (2026-12-19): cotações e seed de candles em conta MetaAPI separada da conta real
// (posições/saldo continuam em METAAPI_ACCOUNT_ID). Sem RELAY_FEED_ACCOUNT_ID, feed e conta real são a mesma: comportamento anterior.
const FEED_ACCOUNT_ID = (process.env.RELAY_FEED_ACCOUNT_ID ?? '').trim() || METAAPI_ACCOUNT_ID;
const SPLIT_FEED = FEED_ACCOUNT_ID !== METAAPI_ACCOUNT_ID;
const SUPABASE_URL = requireEnv('SUPABASE_URL');
const SUPABASE_SERVICE_ROLE_KEY = requireEnv('SUPABASE_SERVICE_ROLE_KEY');

// 🔴 2026-12-17: `process.exit()` travou em produção. O Node espera o threadpool do libuv
// (uv_thread_join) terminar antes de sair, e uma thread presa (rede/DNS na troca de conexão) fez o
// processo ficar vivo e mudo por ~7 h: o launchd só religa processo que morreu, então o feed ficou parado.
// SIGKILL não passa por esse cleanup e faz o launchd (KeepAlive) religar. Os logs são síncronos em arquivo,
// então a mensagem anterior ao kill chega ao relay.log.
function hardExit(_code: number): never {
  process.kill(process.pid, 'SIGKILL'); // SIGKILL não pode ser ignorado: o processo termina aqui
  throw new Error('unreachable');
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`[streaming-relay] ❌ Env var obrigatória ausente: ${name}`);
    hardExit(1);
  }
  return value;
}

// Catálogo real disponível na Infinox (mesma fonte usada pelo frontend) —
// nome unificado -> nome real na corretora.
//
// ⚠️ CORRIGIDO 2026-07-14: `isAvailableOnBroker` sozinho não é suficiente pra
// cripto — só BTCUSD/SOLUSD/BNBUSD/XRPUSD/ADAUSD/DOTUSD/BATUSD têm CFD
// confirmado na Infinox (`CRYPTO_CFD_AVAILABLE` em brokerRegistry.ts); o
// resto (ex: ETHUSD) passa em `isAvailableOnBroker` mas NÃO EXISTE como CFD
// de verdade — assinar esse símbolo faz a MetaAPI rejeitar com
// `ValidationError: symbol does not exist`, que sem tratamento derrubava o
// processo inteiro (loop de crash-restart, nunca chegava a transmitir
// preço nenhum). Mesmo gate que o frontend já usa em `getRealMarketData`.
// ⚠️ 2026-08-31: BTCUSD passou a cotar direto da Binance em `/mt5-prices`
// (ver supabase/functions/server/index.ts, `BINANCE_DIRECT_SYMBOL_MAP`) pra
// bater exatamente com o site da Binance. Este relay HOJE ESTÁ DESLIGADO em
// produção (parado e o launch agent removido em 2026-07-23, ver
// CLAUDE_HISTORY.md — só existe o código-fonte no repo, não é a causa de
// nenhum sintoma atual), mas se for religado no futuro ele publicaria o tick
// do BROKER (Infinox/MetaAPI) por cima do valor Binance-preciso do polling
// (`ensureRealtimeStreamingInitialized` em RealMarketDataService.ts aplica
// `payload.price` direto) — exclusão preventiva de BTCUSD da assinatura de
// streaming aqui, pra esse religamento futuro não reintroduzir a divergência
// contra a Binance sem ninguém perceber.
// ✅ 2026-09-08: reduzido do catálogo INTEIRO (~361 símbolos, ALL_ASSETS) pra
// só a cesta curada `DEFAULT_ANALYSIS_BASKET` (39 ativos) — achado real via
// consulta direta à API da MetaAPI (`GET .../accounts/:id`): a conta
// dedicada nova (bb99f865...) está com `resourceSlots: 1` e
// `accountReplicas: []` (tier "high" sem réplica de failover). Resync de 361
// símbolos de uma vez é pesado o bastante pra estourar a janela de
// sincronização desse único slot sem redundância — `relay.log` mostrava
// "resynchronized... did not finish in time" e "timed out waiting for
// connection status" em loop, cascata que também derrubava as chamadas REST
// de `/mt5-prices`/`/mt5-candles-history` (HTTP 504 em qualquer símbolo,
// não só EURUSD — ele só aparecia mais no log por ser o mais consultado).
// NÃO resolve a causa raiz (falta de réplica — decisão de custo do Cleber,
// pendente), só reduz a carga de resync enquanto isso não é decidido. Não
// tira nenhum ativo do ar: fora da cesta, o app cai pro polling HTTP normal
// via `/mt5-prices` (era assim antes deste relay existir).
// 2026-12-17 (Cleber: "os mesmos dados que estão no MetaTrader têm que aparecer no nosso"): por padrão o BTCUSD
// vem da Binance (ver BINANCE_DIRECT_SYMBOL_MAP no servidor). Com RELAY_BTC_SOURCE=broker, o relay publica o
// BTCUSD do próprio broker (MetaAPI), o mesmo tick que o MetaTrader usa para executar stop/alvo e calcular P&L.
const BTC_SOURCE: 'binance' | 'broker' = process.env.RELAY_BTC_SOURCE === 'broker' ? 'broker' : 'binance';
const assetBySymbol = new Map(ALL_ASSETS.map((asset) => [asset.symbol, asset]));
const brokerSymbolByUnified = new Map<string, string>();
for (const unifiedSymbol of DEFAULT_ANALYSIS_BASKET) {
  const asset = assetBySymbol.get(unifiedSymbol);
  if (!asset) continue;
  if (asset.symbol === 'BTCUSD' && BTC_SOURCE !== 'broker') continue;
  if (asset.category === 'CRYPTO' && !isCryptoCfdAvailable(asset.symbol, 'infinox')) continue;
  if (isAvailableOnBroker(asset.symbol, 'infinox')) {
    brokerSymbolByUnified.set(getBrokerSymbol(asset.symbol, 'infinox'), asset.symbol);
  }
}
// 2026-12-11 (pedido do Cleber, "reduzir símbolos"): a MetaAPI rebaixa assinaturas por rate limit
// e os símbolos rebaixados ficavam com tick parado (SPX500/UK100/SOLUSD/XAGUSD desde 07:12 UTC).
// O streaming passa a assinar só a cesta que o motor LLM opera (12 ativos, BTCUSD vai direto pela Binance).
// Fora dela o app cai pro polling HTTP normal. Sobrescreva com RELAY_STREAM_SYMBOLS=UNIFIED1,UNIFIED2,...
// 2026-12-20: o motor opera também ADAUSD, BNBUSD, XRPUSD, UNIUSD e TRXUSD (ver assetBasket.ts).
// Sem elas no stream, cada ciclo mandava essas cinco pra REST (/mt5-prices), que a MetaAPI
// compartilhada recusava com HTTP 429 (cotação indisponível, ver llm-brain.log). DOGUSD, ATMUSD
// e AVAUSD ficam de fora: o registro de CFD de cripto (brokerRegistry.ts) só conhece
// DOGEUSD/ATOMUSD/AVAXUSD, então o relay ignora esses três nomes até isso ser decidido.
const ENGINE_STREAM_BASKET = [
  'BTCUSD', 'SOLUSD', 'XETUSD', 'XAUUSD', 'UKOUSD', 'EURUSD',
  'UK100', 'US30', 'NAS100', 'XAGUSD', 'US2000', 'SPX500',
  'ADAUSD', 'BNBUSD', 'XRPUSD', 'UNIUSD', 'TRXUSD',
];
const streamBasketOverride = process.env.RELAY_STREAM_SYMBOLS
  ? process.env.RELAY_STREAM_SYMBOLS.split(',').map((s) => s.trim()).filter(Boolean)
  : ENGINE_STREAM_BASKET;
const streamBasketSet = new Set(streamBasketOverride);
for (const [brokerSymbol, unifiedSymbol] of [...brokerSymbolByUnified.entries()]) {
  if (!streamBasketSet.has(unifiedSymbol)) brokerSymbolByUnified.delete(brokerSymbol);
}
console.log(
`[streaming-relay] 📋 ${brokerSymbolByUnified.size} símbolos da cesta de análise assinados pra streaming (era ${ALL_ASSETS.length} antes, catálogo inteiro).`);

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  realtime: { params: { eventsPerSecond: 20 } },
});
const relayChannel = supabase.channel('turbo-main-channel');

// Guarda o último `change`/`changePercent` conhecido por símbolo — a MetaAPI
// manda tick de preço puro (bid/ask), não variação diária pronta; calculamos
// aqui contra o `previousClose` do dia (mesma metodologia D1-close-de-ontem
// já usada em `/mt5-prices`, ver supabase/functions/server/index.ts).
const previousCloseBySymbol = new Map<string, number>();

// 🔴 2026-11-03 (Cleber, operando LIVE: "o delay entre o MetaTrader e a plataforma tem que ser o menor possível"):
// posições e saldo reais só chegavam por POLLING REST (`/broker/execute` getPositions, 1-3s por chamada, de 5 em 5s),
// então ordem aberta/fechada/alterada no MT5 levava de 5 a ~10s pra aparecer. A MetaAPI já PUSHA cada mudança de posição
// pra esta conexão de streaming; agora o relay grava o estado atual (`terminalState`) na tabela `live_account_state`
// (migration 20261103_live_account_state.sql) e o app assina via Supabase Realtime (postgres_changes). A tabela tem RLS:
// só quem tem essa conta em `broker_credentials` enxerga a linha -- NÃO vai pelo canal público de preços, que qualquer
// cliente com a chave anon consegue ouvir. Se a migration ainda não rodou, o relay só loga 1x e segue (preços seguem).
const LIVE_STATE_TABLE = 'live_account_state';
const LIVE_STATE_POSITION_DEBOUNCE_MS = 150; // mudança de posição: quase imediato
const LIVE_STATE_ACCOUNT_MIN_INTERVAL_MS = 500; // equity/saldo mudam a cada tick: no máx. 1 gravação a cada 2s
let liveStateConnection: { terminalState: { positions: any[]; orders?: any[]; accountInformation?: any } } | null = null;
let liveStateTimer: ReturnType<typeof setTimeout> | undefined;
let liveStateLastFlushAt = 0;
let liveStateWarned = false;
let liveStateLastPayload = '';

async function flushLiveState() {
  liveStateTimer = undefined;
  if (!liveStateConnection) return;
  const positions = liveStateConnection.terminalState.positions ?? [];
  const accountInfo = liveStateConnection.terminalState.accountInformation ?? null;
  // Ordens pendentes (limit/stop) vão junto de account_info, em `pendingOrders`.
  const pendingOrders = liveStateConnection.terminalState.orders ?? [];
  // Só grava se mudou de verdade (equity oscila a cada tick; posição parada não gera tráfego).
  const signature = JSON.stringify({ positions, accountInfo, pendingOrders });
  if (signature === liveStateLastPayload) return;
  liveStateLastPayload = signature;
  liveStateLastFlushAt = Date.now();
  const { error } = await supabase.from(LIVE_STATE_TABLE).upsert({
    account_id: METAAPI_ACCOUNT_ID,
    positions,
    account_info: { ...(accountInfo ?? {}), pendingOrders },
    updated_at: new Date().toISOString(),
  });
  // Falhou: esquece a assinatura, senão o mesmo estado seria tratado como "já gravado" e nunca mais tentaria.
  if (error) liveStateLastPayload = '';
  if (error && !liveStateWarned) {
    liveStateWarned = true;
    console.error(`[streaming-relay] ⚠️ Não consegui gravar ${LIVE_STATE_TABLE} (migration 20261103_live_account_state.sql rodou?):`, error.message);
  } else if (!error && liveStateWarned) {
    liveStateWarned = false;
    console.log(`[streaming-relay] ✅ ${LIVE_STATE_TABLE} voltou a gravar.`);
  }
}

function scheduleLiveStateFlush(kind: 'position' | 'account') {
  if (liveStateTimer) return;
  const wait = kind === 'position'
    ? LIVE_STATE_POSITION_DEBOUNCE_MS
    : Math.max(LIVE_STATE_POSITION_DEBOUNCE_MS, LIVE_STATE_ACCOUNT_MIN_INTERVAL_MS - (Date.now() - liveStateLastFlushAt));
  liveStateTimer = setTimeout(() => { void flushLiveState(); }, wait);
}

let lastMetaApiTickAt = Date.now();

// ⏱️ Telemetria de latência (log a cada 60s, sem gravar nada no banco): idade do tick no momento em que chega
// ao relay. MetaAPI→relay = agora − `price.time` (hora do tick na corretora); Binance→relay = agora − hora do trade.
// Serve pra medir de verdade cada ajuste de latência em vez de presumir.
const latencySamples: { metaapi: number[]; binance: number[] } = { metaapi: [], binance: [] };
function recordLatency(source: 'metaapi' | 'binance', ms: number) {
  if (!Number.isFinite(ms)) return;
  const bucket = latencySamples[source];
  bucket.push(ms);
  if (bucket.length > 20_000) bucket.splice(0, bucket.length - 20_000);
}
function percentileOf(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];
}
function describeLatency(samples: number[]): string {
  if (samples.length === 0) return 'sem ticks';
  const sorted = [...samples].sort((a, b) => a - b);
  return `n=${sorted.length} p50=${percentileOf(sorted, 0.5).toFixed(0)}ms p90=${percentileOf(sorted, 0.9).toFixed(0)}ms p99=${percentileOf(sorted, 0.99).toFixed(0)}ms max=${sorted[sorted.length - 1].toFixed(0)}ms`;
}
setInterval(() => {
  console.log(`[streaming-relay] ⏱️ latência (últimos 60s) — MetaAPI→relay: ${describeLatency(latencySamples.metaapi)} | Binance→relay: ${describeLatency(latencySamples.binance)}`);
  latencySamples.metaapi = [];
  latencySamples.binance = [];
}, 60_000);

// 🔴 2026-12-16 (medição: MetaAPI→relay p50 ≈ 540 ms, p90 ≈ 1,9 s). O SDK assina quotes com intervalo PADRÃO de
// 2,5 s (`quoteStreamingIntervalInSeconds` da conta, ver metaapi.cloud-sdk/changelog): o terminal manda só a última
// cotação a cada 2,5 s. `intervalInMilliseconds: 0` pede CADA tick. Se o terminal recusar (conta G1 não aceita < 2,5 s),
// o relay cai pro intervalo padrão sem perder a cesta. Rollback sem deploy: RELAY_QUOTE_INTERVAL_MS=-1 (desliga e volta ao padrão).
type QuoteSubscriber = { subscribeToMarketData(symbol: string, subscriptions: any[]): Promise<any> };
const QUOTE_INTERVAL_MS = Number(process.env.RELAY_QUOTE_INTERVAL_MS ?? 0);
let quoteIntervalRefused = false;

async function subscribeQuotes(connection: QuoteSubscriber, symbol: string): Promise<void> {
  if (QUOTE_INTERVAL_MS < 0 || quoteIntervalRefused) {
    await connection.subscribeToMarketData(symbol, [{ type: 'quotes' }]);
    return;
  }
  try {
    await connection.subscribeToMarketData(symbol, [{ type: 'quotes', intervalInMilliseconds: QUOTE_INTERVAL_MS }]);
  } catch (error) {
    // Só cai pro padrão se a assinatura SEM intervalo funcionar: erro de símbolo inexistente continua sendo erro de símbolo.
    await connection.subscribeToMarketData(symbol, [{ type: 'quotes' }]);
    quoteIntervalRefused = true;
    console.warn(`[streaming-relay] ⚠️ Terminal recusou intervalInMilliseconds=${QUOTE_INTERVAL_MS} (${error instanceof Error ? error.message : error}); assinando no intervalo padrão da conta.`);
  }
}

class RelaySynchronizationListener extends SynchronizationListener {
  // Mudanças de posição (abrir/fechar/alterar stop-alvo/volume) -- direto do terminal MT5.
  async onPositionsReplaced() { scheduleLiveStateFlush('position'); }
  async onPositionsUpdated() { scheduleLiveStateFlush('position'); }
  async onPositionUpdated() { scheduleLiveStateFlush('position'); }
  async onPositionRemoved() { scheduleLiveStateFlush('position'); }
  async onPositionsSynchronized() { scheduleLiveStateFlush('position'); }
  // 2026-12-20: ordens PENDENTES (limit/stop) da corretora. Antes o relay só olhava posições, então uma ordem pendente
  // criada no MetaTrader nunca chegava à plataforma. Elas viajam dentro de account_info.pendingOrders (sem migration).
  async onOrdersReplaced() { scheduleLiveStateFlush('position'); }
  async onOrderUpdated() { scheduleLiveStateFlush('position'); }
  async onOrderCompleted() { scheduleLiveStateFlush('position'); }
  async onOrdersSynchronized() { scheduleLiveStateFlush('position'); }
  async onAccountInformationUpdated() { scheduleLiveStateFlush('account'); }

  async onSymbolPriceUpdated(_instanceIndex: string, price: MetatraderSymbolPrice) {
    const unified = brokerSymbolByUnified.get(price.symbol);
    if (!unified) return; // símbolo fora do catálogo real, ignora
    lastMetaApiTickAt = Date.now();
    if (price.time instanceof Date) recordLatency('metaapi', Date.now() - price.time.getTime());

    const prevClose = previousCloseBySymbol.get(price.symbol);
    const change = typeof prevClose === 'number' ? price.bid - prevClose : 0;
    const changePercent = typeof prevClose === 'number' && prevClose > 0 ? (change / prevClose) * 100 : 0;

    relayChannel.send({
      type: 'broadcast',
      event: 'price-update',
      payload: {
        asset_symbol: unified,
        price: price.bid,
        bid: price.bid,
        ask: price.ask,
        change_24h: change,
        change_percent_24h: changePercent,
        volume: 0,
        timestamp: new Date().toISOString(),
        // Horario REAL do tick na corretora (o motor usa pra detectar tick obsoleto).
        tick_time: price.time instanceof Date ? price.time.toISOString() : undefined,
      },
    });
  }
}

// ⚠️ CORRIGIDO 2026-09-07 (causa raiz do incidente de 2026-07-23): a conta
// nunca chegava a sincronizar de verdade ("not connected to broker yet") e
// `waitConnected`/`waitSynchronized` do SDK retry internamente SEM TETO —
// combinado com `launchd`/`KeepAlive` reiniciando o processo a cada crash,
// isso martelou a conta MetaAPI compartilhada 24h/dia por dias, sozinho,
// sem nenhum usuário envolvido. Agora cada tentativa de conectar tem
// timeout próprio (`CONNECT_TIMEOUT_MS`) e, se falhar, o processo espera um
// backoff crescente (`BACKOFF_BASE_MS` dobrando até `BACKOFF_MAX_MS`) ANTES
// de sair — mesmo que o orquestrador (Fly.io) reinicie na hora, não dá pra
// tentar de novo mais rápido que esse piso. Nunca reintroduzir um loop sem
// teto de tentativa nem sem backoff mínimo antes de sair.
const CONNECT_TIMEOUT_MS = 60_000;
const BACKOFF_BASE_MS = 15_000;
const BACKOFF_MAX_MS = 5 * 60_000;

function withTimeoutOuter<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`timeout: ${label}`)), ms)),
  ]);
}

// Símbolos que o app pediu pra assinar em tempo real (gráfico aberto), além da cesta fixa.
// Limite fixo: a conta MetaAPI é compartilhada e não pode ser sobrecarregada.
const WATCH_EXTRA_MAX = 15;
const watchedExtraBrokerSymbols = new Set<string>();
let activeMetaConnection: QuoteSubscriber | null = null;

relayChannel.on('broadcast', { event: 'watch-symbol' }, ({ payload }: any) => {
  const unified = String(payload?.symbol ?? '').toUpperCase();
  if (!unified || !activeMetaConnection) return;
  if ([...brokerSymbolByUnified.values()].includes(unified)) return; // já na cesta ou já assinado
  const broker = getBrokerSymbol(unified, 'infinox');
  if (watchedExtraBrokerSymbols.has(broker)) return;
  if (watchedExtraBrokerSymbols.size >= WATCH_EXTRA_MAX) {
    console.warn(`[streaming-relay] ⚠️ Limite de ${WATCH_EXTRA_MAX} símbolos extras atingido; ignorando ${unified}.`);
    return;
  }
  watchedExtraBrokerSymbols.add(broker);
  brokerSymbolByUnified.set(broker, unified);
  console.log(`[streaming-relay] 👁️ Assinando ${unified} (${broker}) a pedido do gráfico.`);
  void subscribeQuotes(activeMetaConnection, broker).catch((err) =>
    console.error(`[streaming-relay] ⚠️ Falha ao assinar ${unified}:`, err instanceof Error ? err.message : err)
  );
});

async function main() {
  await relayChannel.subscribe();
  console.log('[streaming-relay] ✅ Conectado ao canal Supabase Realtime (turbo-main-channel).');

  if (BTC_SOURCE === 'binance') {
    connectBinanceBtcTicker();
  } else {
    console.log('[streaming-relay] 🟢 BTCUSD via broker (RELAY_BTC_SOURCE=broker): WebSocket Binance desligado.');
  }

  const api = new MetaApi(METAAPI_TOKEN);
  const account = await api.metatraderAccountApi.getAccount(METAAPI_ACCOUNT_ID);
  await withTimeoutOuter(account.waitConnected(), CONNECT_TIMEOUT_MS, 'account.waitConnected');

  // Conexão da conta REAL: posições e saldo (live_account_state). Com conta de feed separada, não assina preço aqui.
  const connection = account.getStreamingConnection();
  connection.addSynchronizationListener(new RelaySynchronizationListener());
  liveStateConnection = connection as any;

  await connection.connect();
  await withTimeoutOuter(connection.waitSynchronized(), CONNECT_TIMEOUT_MS, 'connection.waitSynchronized');
  console.log('[streaming-relay] ✅ Conexão de streaming MetaAPI sincronizada.');

  // Feed: quem assina cotações (e faz o seed de candles). Sem conta separada, é a própria conta real.
  let quoteAccount = account;
  let quoteConnection = connection;
  if (SPLIT_FEED) {
    const feedAccount = await api.metatraderAccountApi.getAccount(FEED_ACCOUNT_ID);
    await withTimeoutOuter(feedAccount.waitConnected(), CONNECT_TIMEOUT_MS, 'feedAccount.waitConnected');
    const feedConnection = feedAccount.getStreamingConnection();
    feedConnection.addSynchronizationListener(new RelaySynchronizationListener());
    await feedConnection.connect();
    await withTimeoutOuter(feedConnection.waitSynchronized(), CONNECT_TIMEOUT_MS, 'feedConnection.waitSynchronized');
    console.log(`[streaming-relay] ✅ Conta de feed separada sincronizada (conta ${FEED_ACCOUNT_ID}).`);
    quoteAccount = feedAccount;
    quoteConnection = feedConnection;
  } else {
    console.log('[streaming-relay] ℹ️ Sem RELAY_FEED_ACCOUNT_ID: cotações seguem na conta real (comportamento anterior).');
  }
  activeMetaConnection = quoteConnection as any;
  scheduleLiveStateFlush('position'); // estado inicial, sem esperar a 1ª mudança
  // Batimento: a cada 20s regrava mesmo sem mudança, pra `updated_at` provar que o relay está vivo (a tela confia na linha enquanto ela é recente).
  setInterval(() => { liveStateLastPayload = ''; void flushLiveState(); }, 20_000);

  // ⚠️ CORRIGIDO 2026-07-14: o seed do previousClose (candle D1) rodava
  // SEQUENCIAL e SEM TIMEOUT antes de qualquer assinatura de preço — se
  // `getHistoricalCandles` travasse (sem erro, sem timeout) pra QUALQUER um
  // dos 219 símbolos, o serviço inteiro ficava preso aí pra sempre e nunca
  // chegava a assinar preço nenhum (sintoma: relay "conectado e sincronizado"
  // no log, mas Dashboard nunca recebendo tick). Fix: assina os preços
  // PRIMEIRO (tick já flui imediatamente) e faz o seed do candle em paralelo,
  // em background, com timeout por chamada — se travar/falhar, só aquele
  // símbolo fica sem seed (change/changePercent começam em 0 até o primeiro
  // fechamento de candle real, já tratado sem piscar no frontend via
  // `rememberIfReal`, ver RealMarketDataService.ts).
  const symbols = [...brokerSymbolByUnified.keys()];
  const CHUNK_SIZE = 40;
  for (let i = 0; i < symbols.length; i += CHUNK_SIZE) {
    const chunk = symbols.slice(i, i + CHUNK_SIZE);
    await Promise.allSettled(chunk.map(async (symbol) => {
      try {
        await subscribeQuotes(quoteConnection, symbol);
      } catch (error) {
        console.error(`[streaming-relay] ⚠️ Falha ao assinar ${symbol} (${brokerSymbolByUnified.get(symbol)}), ignorando:`, error instanceof Error ? error.message : error);
      }
    }));
    console.log(`[streaming-relay] 📡 Assinado lote ${i / CHUNK_SIZE + 1}/${Math.ceil(symbols.length / CHUNK_SIZE)} (${chunk.length} símbolos).`);
  }
  console.log(`[streaming-relay] 🚀 Streaming ativo pra ${symbols.length} símbolos.`);

  // 2026-12-01: a assinatura só rodava na partida; após reconexões/"Failed to subscribe" sobravam 7 de 35 símbolos
  // (processo vivo 18 dias). Reassina todos a cada 3 min (idempotente) e, se ficar 90s sem tick, reassina na hora.
  // Sem nenhum tick por 10 min = estado quebrado: sai (launchd religa, ThrottleInterval 15s) em vez de ficar mudo.
  let resubscribing = false;
  const resubscribeAll = async (motivo: string) => {
    if (resubscribing) return;
    resubscribing = true;
    try {
      for (let i = 0; i < symbols.length; i += CHUNK_SIZE) {
        await Promise.allSettled(symbols.slice(i, i + CHUNK_SIZE).map((sym) => subscribeQuotes(quoteConnection, sym)));
      }
      console.log(`[streaming-relay] 🔁 Reassinatura de ${symbols.length} símbolos (${motivo}).`);
    } finally { resubscribing = false; }
  };
  setInterval(() => { void resubscribeAll('periódica'); }, 3 * 60_000);
  setInterval(() => {
    const quietMs = Date.now() - lastMetaApiTickAt;
    if (quietMs > 10 * 60_000) {
      console.error('[streaming-relay] ❌ 10 min sem nenhum tick da MetaAPI — saindo pro launchd religar.');
      hardExit(1);
    }
    if (quietMs > 90_000) void resubscribeAll('sem tick há 90s');
  }, 30_000);

  const CANDLE_TIMEOUT_MS = 5000;
  function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
    return Promise.race([
      promise,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ]);
  }

  (async () => {
    for (let i = 0; i < symbols.length; i += CHUNK_SIZE) {
      const chunk = symbols.slice(i, i + CHUNK_SIZE);
      await Promise.allSettled(
        chunk.map(async (brokerSymbol) => {
          const candles = await withTimeout(quoteAccount.getHistoricalCandles(brokerSymbol, '1d', undefined, 2), CANDLE_TIMEOUT_MS);
          if (candles.length >= 1) {
            previousCloseBySymbol.set(brokerSymbol, candles[candles.length - 1].close);
          }
        })
      );
    }
    console.log(`[streaming-relay] 📈 Seed de previousClose concluído (${previousCloseBySymbol.size}/${symbols.length} símbolos).`);
  })();
}

// ✅ 2026-09-12 (pedido do Cleber, "melhorar o delay/latência do BTCUSD"):
// BTCUSD é excluído da assinatura MetaAPI acima de propósito (ver comentário
// de 2026-08-31) e até aqui só tinha preço via REST polling em `/mt5-prices`
// (ticker 24hr da Binance, consultado a cada ~1,5-2s pelo frontend) — o
// único ativo da cesta sem push em tempo real. WebSocket público da Binance
// (`@ticker`, sem autenticação, mesmo par BTCUSDT já usado no polling REST)
// publicado no MESMO canal/formato `turbo-main-channel` → `price-update`,
// pra ficar consistente com o resto da cesta (sub-segundo em vez de
// aguardar o próximo ciclo de poll). Não muda o par nem a fonte de preço
// (continua Binance, nunca Infinox/MetaAPI) — só o transporte, de REST pra
// push. Reconecta sozinho com backoff simples se a conexão cair; isolado da
// conexão MetaAPI (falha aqui nunca derruba o restante do relay).
const BINANCE_WS_RECONNECT_BASE_MS = 2_000;
const BINANCE_WS_RECONNECT_MAX_MS = 30_000;
let binanceWsReconnectAttempts = 0;

function connectBinanceBtcTicker() {
  // 🔴 2026-12-16: antes só o @ticker (1 msg/s) → BTCUSD ficava até ~1 s atrás da Binance. Agora 3 streams no mesmo socket:
  // @trade = preço (cada negócio; é o MESMO "último preço" do ticker, então o valor continua Binance-exato),
  // @bookTicker = bid/ask (a cada mudança do topo do livro), @ticker = variação 24h (~1/s, só estatística).
  const ws = new WebSocket('wss://stream.binance.com:9443/stream?streams=btcusdt@trade/btcusdt@bookTicker/btcusdt@ticker');

  let lastTicker = { change: 0, changePercent: 0, volume: 0 };
  let lastBook = { bid: 0, ask: 0 };
  // Teto de ~25 msg/s no canal: BTC num pico pode dar dezenas de negócios por segundo. Quando passa do teto,
  // o relay segura só o ÚLTIMO preço e manda ao fim da janela (no máximo 40 ms de atraso adicional).
  const BTC_MIN_PUBLISH_GAP_MS = 40;
  let lastBtcPublishAt = 0;
  let pendingBtc: { price: number; tradeTimeMs: number } | null = null;
  let btcFlushTimer: ReturnType<typeof setTimeout> | undefined;
  const publishBtc = (price: number, tradeTimeMs: number) => {
    lastBtcPublishAt = Date.now();
    recordLatency('binance', Date.now() - tradeTimeMs);
    relayChannel.send({
      type: 'broadcast',
      event: 'price-update',
      payload: {
        asset_symbol: 'BTCUSD',
        price,
        bid: lastBook.bid > 0 ? lastBook.bid : price,
        ask: lastBook.ask > 0 ? lastBook.ask : price,
        change_24h: lastTicker.change,
        change_percent_24h: lastTicker.changePercent,
        volume: lastTicker.volume,
        timestamp: new Date().toISOString(),
        tick_time: new Date(tradeTimeMs).toISOString(),
      },
    });
  };
  const emitBtc = (price: number, tradeTimeMs: number) => {
    const elapsed = Date.now() - lastBtcPublishAt;
    if (elapsed >= BTC_MIN_PUBLISH_GAP_MS && !btcFlushTimer) {
      publishBtc(price, tradeTimeMs);
      return;
    }
    pendingBtc = { price, tradeTimeMs };
    if (!btcFlushTimer) {
      btcFlushTimer = setTimeout(() => {
        btcFlushTimer = undefined;
        if (pendingBtc) {
          const next = pendingBtc;
          pendingBtc = null;
          publishBtc(next.price, next.tradeTimeMs);
        }
      }, Math.max(0, BTC_MIN_PUBLISH_GAP_MS - elapsed));
    }
  };

  // 2026-12-01: socket meio-aberto (rede/IP do Mac mudou, sleep) nunca dispara 'close' — BTCUSD ficava mudo
  // pra sempre. O ticker da Binance manda ~1 msg/s; sem mensagem por 15s, derruba (terminate) e o close reconecta.
  let lastBinanceMsgAt = Date.now();
  const binanceWatchdog = setInterval(() => {
    if (Date.now() - lastBinanceMsgAt > 15_000) {
      console.warn('[streaming-relay] ⚠️ Binance sem mensagem há 15s — derrubando socket pra reconectar.');
      ws.terminate();
    }
  }, 5_000);
  ws.on('close', () => clearInterval(binanceWatchdog));

  ws.on('open', () => {
    binanceWsReconnectAttempts = 0;
    console.log('[streaming-relay] ✅ WebSocket Binance (BTCUSDT ticker) conectado.');
  });

  ws.on('message', (raw) => {
    lastBinanceMsgAt = Date.now();
    try {
      // Stream combinado: { stream: 'btcusdt@trade', data: {...} }
      const envelope = JSON.parse(raw.toString());
      const stream: string = envelope.stream ?? '';
      const data = envelope.data ?? envelope;
      if (stream.endsWith('@trade')) {
        const price = parseFloat(data.p);
        if (!(price > 0)) return;
        emitBtc(price, Number(data.T) || Date.now());
      } else if (stream.endsWith('@bookTicker')) {
        const bid = parseFloat(data.b);
        const ask = parseFloat(data.a);
        lastBook = { bid: bid > 0 ? bid : 0, ask: ask > 0 ? ask : 0 };
      } else if (stream.endsWith('@ticker')) {
        lastTicker = {
          change: parseFloat(data.p) || 0,
          changePercent: parseFloat(data.P) || 0,
          volume: parseFloat(data.v) || 0,
        };
      }
    } catch (error) {
      console.error('[streaming-relay] ⚠️ Falha ao processar ticker BTCUSDT da Binance:', error instanceof Error ? error.message : error);
    }
  });

  const scheduleReconnect = () => {
    binanceWsReconnectAttempts += 1;
    const backoffMs = Math.min(BINANCE_WS_RECONNECT_BASE_MS * 2 ** (binanceWsReconnectAttempts - 1), BINANCE_WS_RECONNECT_MAX_MS);
    console.warn(`[streaming-relay] ⏳ WebSocket Binance caiu — reconectando em ${Math.round(backoffMs / 1000)}s (tentativa ${binanceWsReconnectAttempts}).`);
    setTimeout(connectBinanceBtcTicker, backoffMs);
  };

  ws.on('close', scheduleReconnect);
  ws.on('error', (error) => {
    console.error('[streaming-relay] ⚠️ Erro no WebSocket Binance:', error.message);
    ws.close();
  });
}

let consecutiveFailures = 0;

function scheduleRestart() {
  consecutiveFailures += 1;
  const backoffMs = Math.min(BACKOFF_BASE_MS * 2 ** (consecutiveFailures - 1), BACKOFF_MAX_MS);
  console.error(`[streaming-relay] ⏳ Falha #${consecutiveFailures} — aguardando ${Math.round(backoffMs / 1000)}s antes de sair (Fly.io reinicia depois disso). Nunca reduzir este piso sem entender o incidente de 2026-07-23.`);
  setTimeout(() => hardExit(1), backoffMs);
}

main()
  .then(() => {
    consecutiveFailures = 0;
  })
  .catch((error) => {
    console.error('[streaming-relay] ❌ Erro fatal:', error instanceof Error ? error.message : error);
    scheduleRestart();
  });
