/**
 * 🎯 REAL MARKET DATA SERVICE - v4.1 PRODUCTION
 *
 * Sistema robusto e estável para 300+ ativos:
 * ✅ Crypto (Binance API DIRETA) - Sem quota limits!
 * ✅ Forex/Índices/Commodities/Ações - MetaAPI (conta de plataforma), com fallback simulado se indisponível
 * ✅ Auto-recovery 24/7
 * ✅ Health check automático
 * ✅ Logs estruturados para monitoramento
 */

// Caminho relativo de propósito: '/utils/...' só resolve no Vite e deixava o
// type-check cego para este módulo (fonte de preço de todo o motor).
import { projectId, publicAnonKey } from '../../../utils/supabase/info.tsx';
import { PriceValidator } from './PriceValidator.ts';
import { fetchDirectBinance, isBinanceSymbol } from './DirectBinanceService.ts';
import { getAssetBySymbol } from '@/app/config/assetDatabase.ts';
import { getBrokerSymbol, isAvailableOnBroker, isCryptoCfdAvailable } from '@/app/config/brokerRegistry';
import { supabase } from '@/lib/supabaseClient';
import { setBrokerPriceMode } from './brokerPriceMode';

const MT5_PRICES_URL = `https://${projectId}.supabase.co/functions/v1/server/mt5-prices`;
const API_BASE = `https://${projectId}.supabase.co/functions/v1/server`;

export interface RealMarketData {
  symbol: string;
  price: number;
  bid?: number;
  ask?: number;
  high?: number;
  low?: number;
  open?: number;
  volume?: number;
  change?: number;
  changePercent?: number;
  previousClose?: number;
  timestamp: number;
  /**
   * Hora (ms) do último tick que a CORRETORA reportou (MetaAPI). Diferente de
   * `timestamp`, que é só o momento em que o app recebeu/guardou o dado: se o
   * preço ficar parado no broker, `quoteTime` envelhece junto. `null` = a
   * corretora não informou a hora. Só preenchido para fonte `metaapi`.
   */
  quoteTime?: number | null;
  source: 'binance' | 'yahoo' | 'twelvedata' | 'metaapi' | 'yahoo-fallback' | 'generated';
  isRealData: boolean;
}

// Alias para compatibilidade
export type MarketDataPoint = RealMarketData;

// 📊 Sistema de Health Check
let lastHealthCheck = Date.now();
let consecutiveFailures = 0;
const MAX_CONSECUTIVE_FAILURES = 5;

// 📈 Cache para evitar chamadas redundantes (TTL: 2 segundos)
const priceCache = new Map<string, { data: RealMarketData; timestamp: number }>();
const CACHE_TTL = 2000; // 2 segundos

// 🔒 Mutex do lote de broker em `getBatchedMT5Data` — ver comentário 2026-08-25
// no corpo da função. Serializa chamadas concorrentes de múltiplos
// componentes contra a mesma conta MetaAPI compartilhada.
let pendingBrokerBatchFetch: Promise<void> | null = null;

/**
 * 🕐 ÚLTIMO PREÇO REAL CONHECIDO — não expira (dura a sessão do navegador).
 *
 * ✅ 2026-07-11: Cleber reportou ativos "oscilando de correto pra errado"
 * (ex: EURJPY) — causa raiz: qualquer falha transitória (rate limit da
 * conta MetaAPI compartilhada, timeout) fazia o preço cair DIRETO pro
 * gerador sintético local, então a UI ficava alternando entre o preço real
 * (quando a chamada tinha sucesso) e um valor fake plausível mas errado
 * (quando falhava) — a cada ciclo de polling. Esse cache guarda o último
 * preço REAL (`isRealData: true`) de cada símbolo; em caso de falha, usamos
 * esse valor em vez do sintético — o preço fica "parado" no último real
 * conhecido (correto, só desatualizado) em vez de errado. Também deixa a
 * troca de ativo mais rápida percebida: ao selecionar um símbolo já visto
 * nesta sessão, a tela pode mostrar esse valor imediatamente em vez de
 * zerar e esperar o round-trip da rede.
 */
const lastRealPriceCache = new Map<string, RealMarketData>();

/**
 * 🛡️ GUARDA DE DESVIO MÁXIMO — 2026-08-21.
 *
 * Achado em auditoria de dado histórico: um trade fechado de SPX500 teve
 * entry_price=6010,13 / exit_price=7536,86 (+25,4%, PnL -$3.810) sem
 * nenhuma rejeição em nenhum ponto do pipeline. Investigação confirmou:
 * nem client nem servidor (`ai-runner/positionManager.ts`, que importa
 * este mesmo módulo) tinham qualquer checagem de variação percentual antes
 * de aceitar um preço como "real" e fechar posição em cima dele — só
 * preço `<= 0`/`NaN` era rejeitado. O clamp "±50%" documentado no CLAUDE.md
 * pra cripto nunca protegeu este caminho (vivia só em `DataQualityMonitor.ts`,
 * código morto usado só por um badge de UI). Prática padrão do setor
 * (requote, "maximum deviation" nativo do MT4/MT5, rejeição de stale price)
 * existe exatamente pra este risco — implementado aqui de forma central,
 * protegendo qualquer chamador (client E servidor, mesmo import).
 *
 * Limiar por classe: cripto genuinamente move mais que forex/índice/
 * commodity/ação num intervalo de poucos segundos a minutos entre polls —
 * limiar mais folgado pra não gerar falso-positivo em dia de notícia real.
 */
const MAX_DEVIATION_BY_CATEGORY: Record<string, number> = {
  CRYPTO: 0.20,
};
const DEFAULT_MAX_DEVIATION = 0.08; // forex/índice/commodity/ação/bond

function maxDeviationFor(symbol: string): number {
  const asset = getAssetBySymbol(symbol.toUpperCase());
  if (asset) return MAX_DEVIATION_BY_CATEGORY[asset.category] ?? DEFAULT_MAX_DEVIATION;
  return DEFAULT_MAX_DEVIATION;
}

/**
 * Só compara contra a referência anterior se ela ainda for "fresca" — um
 * preço parado há horas (feed travado) não é uma referência válida pra
 * detectar salto suspeito: o mercado pode legitimamente ter se movido muito
 * nesse intervalo (retomada depois de gap real). O caso que motivou este
 * guard tinha a referência anterior da MESMA sessão de poll contínuo, não
 * um preço velho de dias.
 */
const RECENT_REFERENCE_MAX_AGE_MS = 10 * 60 * 1000; // 10 minutos

/**
 * Detecta um preço que desviou demais da última referência real e recente
 * pro mesmo símbolo — sinal de tick de má qualidade (feed engasgado,
 * corretora saturada sob rate-limit) mais do que movimento real de mercado.
 * Não decide sozinho o que fazer com o resultado — quem chama decide se
 * rejeita ou aceita mesmo assim.
 */
/**
 * 🛡️ 2026-08-21: os limiares acima (8%/20% de desvio, 10min de referência,
 * 5min de TTL) são estimativa informada pela prática de mercado pesquisada,
 * não calibração contra dado histórico do produto — só havia 1 caso no
 * histórico pra calibrar (ver SESSAO_2026-08-21_GUARDA_DESVIO_PRECO.md,
 * seção "Pendências"). Grava cada rejeição/degradação em
 * `price_guard_events` pra acumular amostra real de produção e permitir essa
 * calibração mais tarde. Fire-and-forget de propósito: telemetria nunca pode
 * atrasar ou quebrar o caminho de preço real.
 */
function logPriceGuardEvent(row: Record<string, unknown>): void {
  try {
    supabase
      .from('price_guard_events')
      .insert(row)
      .then(({ error }: { error: unknown }) => {
        if (error) console.warn('[RealMarketData] Falha ao gravar price_guard_events:', error);
      });
  } catch (err) {
    console.warn('[RealMarketData] Falha ao gravar price_guard_events:', err);
  }
}

function isSuspiciousDeviation(symbol: string, candidatePrice: number): { suspicious: boolean; reference?: RealMarketData; deviation?: number } {
  const reference = lastRealPriceCache.get(symbol);
  if (!reference || !reference.isRealData || !(reference.price > 0)) return { suspicious: false };
  if (Date.now() - reference.timestamp > RECENT_REFERENCE_MAX_AGE_MS) return { suspicious: false };

  const deviation = Math.abs(candidatePrice - reference.price) / reference.price;
  const threshold = maxDeviationFor(symbol);
  return { suspicious: deviation > threshold, reference, deviation };
}

/**
 * ✅ 2026-07-11 (2ª parte): Cleber reportou NZDUSD/GBPNZD (e confirmou que
 * deveria acontecer com outros) oscilando a variação diária entre 0% e o
 * valor correto a cada polling — causa raiz diferente da anterior: aqui o
 * PREÇO chega certo (`/mt5-prices` responde HTTP 200 com `price` válido),
 * mas a busca do candle D1 (usada só pra calcular `change`/`changePercent`,
 * uma chamada separada no backend) falha nesse ciclo específico (mesmo
 * congestionamento da conta MetaAPI compartilhada) — o backend já cai pra
 * `change: 0, changePercent: 0` como default nesse caso (ver
 * `supabase/functions/server/index.ts`, rota `/mt5-prices`), indistinguível
 * de um dia genuinamente parado. Sem sinal explícito do backend, a defesa
 * possível no frontend: se a variação chegar EXATAMENTE zerada mas já
 * tínhamos uma variação real (não-zero) recente pra esse símbolo, mantém a
 * variação anterior (o preço novo ainda é usado) em vez de piscar pra 0% —
 * evita a oscilação visual. Não é infalível (um ativo genuinamente parado
 * também teria os dois zerados), mas 0.00000% exato é raro o bastante pra
 * ser um sinal melhor de "falha no candle" do que de "mercado parado".
 */
/**
 * Idade, em segundos, do último tick reportado pela corretora.
 * `null` quando a corretora não informou a hora (não dá para afirmar nada).
 * Atenção: mercado fechado (ex.: CFD no fim de semana) também fica sem tick
 * novo; esta função só mede a idade, quem decide se isso é problema é a UI.
 */
export function quoteAgeSeconds(data: Pick<RealMarketData, 'quoteTime'>): number | null {
  if (!data.quoteTime) return null;
  return Math.max(0, (Date.now() - data.quoteTime) / 1000);
}

function rememberIfReal(data: RealMarketData): RealMarketData {
  if (!data.isRealData) return data;

  // 🛡️ Guarda de desvio máximo (ver comentário acima de MAX_DEVIATION_BY_CATEGORY):
  // preço que salta demais em relação à última referência real e recente é
  // tratado como tick suspeito, não como movimento real — descarta o tick
  // (mantém o último preço real bom, nunca fecha/exibe posição em cima do
  // valor suspeito) em vez de aceitar com a mesma confiança de um preço
  // validado. Isolado por símbolo: não pode contaminar `lastRealPriceCache`
  // com o valor suspeito, senão o PRÓXIMO tick bom (voltando ao normal)
  // dispararia o guard de novo, ao contrário.
  const { suspicious, reference, deviation } = isSuspiciousDeviation(data.symbol, data.price);
  if (suspicious && reference) {
    console.warn(
      `[RealMarketData] 🚨 Preço suspeito descartado para ${data.symbol}: desviou ${((deviation ?? 0) * 100).toFixed(1)}% da última referência real (${reference.price}) em menos de ${RECENT_REFERENCE_MAX_AGE_MS / 60000}min — mantendo última referência.`,
      { recebido: data.price, referencia: reference.price, fonte: data.source },
    );
    logPriceGuardEvent({
      event_type: 'suspicious_deviation',
      symbol: data.symbol,
      category: getAssetBySymbol(data.symbol.toUpperCase())?.category ?? null,
      candidate_price: data.price,
      reference_price: reference.price,
      deviation_pct: deviation != null ? deviation * 100 : null,
      threshold_pct: maxDeviationFor(data.symbol) * 100,
      source: data.source,
    });
    return reference;
  }

  const suspiciousZeroChange = data.change === 0 && data.changePercent === 0;
  if (suspiciousZeroChange) {
    const previous = lastRealPriceCache.get(data.symbol);
    if (previous && (previous.change !== 0 || previous.changePercent !== 0)) {
      data = { ...data, change: previous.change, changePercent: previous.changePercent };
    }
  }

  lastRealPriceCache.set(data.symbol, data);
  return data;
}

/**
 * Fallback em caso de falha: usa o último preço REAL conhecido desse símbolo
 * (ainda que desatualizado) em vez de cair direto pro gerador sintético —
 * evita a oscilação "correto -> fake -> correto -> fake" a cada polling.
 *
 * ✅ CORRIGIDO 2026-07-11 (4ª parte): quando este símbolo NUNCA teve um preço
 * real nesta sessão (primeira vez que é selecionado), o código antigo caía no
 * gerador sintético (`getFallbackData`) — um preço INVENTADO (ex: EURCAD, que
 * não tem entrada na tabela de preços-base, virava $100.00 fixo com variação
 * aleatória) exibido na tela com a MESMA aparência de um preço real, sem
 * nenhum aviso. Cleber reportou exatamente isso: abriu EURCAD, viu preço e
 * variação "totalmente errados", e no ciclo de polling seguinte (2s depois)
 * corrigiu sozinho — sintoma clássico de fallback sintético mascarando uma
 * falha transitória (comum logo após reconectar a conta real, primeira
 * chamada ainda "aquecendo"). Pra dado financeiro, nunca é aceitável mostrar
 * um número inventado com a mesma confiança visual de um número real — agora,
 * sem preço real conhecido, retorna um estado explícito "sem dado ainda"
 * (price: 0, isRealData: false) — a tela deve tratar isso como "carregando",
 * nunca como um preço válido.
 */
/**
 * 🛡️ 2026-08-21: `lastRealPriceCache` não expira por design (comentário
 * acima) — correto pra manter "parado no último real conhecido" em vez de
 * sintético em falhas curtas, mas sem TTL nenhum um feed travado por HORAS
 * (rate-limit 429/504 prolongado da conta MetaAPI compartilhada, risco
 * crônico já documentado no CLAUDE.md) faz esse preço velho continuar
 * sendo servido como `isRealData: true` indefinidamente — incluindo pro
 * `positionManager.ts` do servidor, que fecha posição (TP/SL) direto em
 * cima de `tick.isRealData`. Acima deste limite, o fallback ainda é
 * retornado (pra UI continuar mostrando algo em vez de zerar), mas marcado
 * `isRealData: false` — position manager já trata isso como "sem preço
 * válido, tenta de novo no próximo tick" (nunca fecha posição em cima de
 * preço não confiável).
 */
const LAST_KNOWN_STALE_AFTER_MS = 5 * 60 * 1000; // 5 minutos

// Throttle do log de `stale_fallback`: sem isso, um feed travado por horas
// geraria uma linha por símbolo a CADA poll (1/min × N símbolos), inundando
// a tabela sem agregar amostra nova. Uma linha a cada 5min por símbolo já
// basta pra medir duração/frequência do problema em produção.
const lastStaleLogAt = new Map<string, number>();
const STALE_LOG_THROTTLE_MS = 5 * 60 * 1000;

function getFallbackOrLastKnown(symbol: string): RealMarketData {
  const lastKnown = lastRealPriceCache.get(symbol);
  if (lastKnown) {
    const staleMs = Date.now() - lastKnown.timestamp;
    const isStale = staleMs > LAST_KNOWN_STALE_AFTER_MS;
    if (isStale) {
      const lastLogged = lastStaleLogAt.get(symbol) ?? 0;
      if (Date.now() - lastLogged > STALE_LOG_THROTTLE_MS) {
        lastStaleLogAt.set(symbol, Date.now());
        logPriceGuardEvent({
          event_type: 'stale_fallback',
          symbol,
          category: getAssetBySymbol(symbol.toUpperCase())?.category ?? null,
          reference_price: lastKnown.price,
          source: lastKnown.source,
          stale_ms: staleMs,
        });
      }
      return { ...lastKnown, isRealData: false };
    }
    return lastKnown;
  }
  return {
    symbol,
    price: 0,
    change: 0,
    changePercent: 0,
    timestamp: Date.now(),
    source: 'generated',
    isRealData: false,
  };
}

/**
 * Pra troca instantânea de ativo: último preço real conhecido desse símbolo
 * nesta sessão, se houver (usado pra popular a tela sem esperar o fetch).
 */
// 2026-12-17: conta real conectada → pede o BTCUSD do broker (mesmo tick do MetaTrader) em /mt5-prices.
// Ligado pelo TradingContext a partir de isLiveConnected. Sem isso, o servidor segue usando a Binance.
let preferBrokerPrices = false;
// 2026-12-20: o servidor só devolve o BTCUSD do broker quando recebe accountId junto
// de preferBroker. Antes o cliente nunca mandava o id, então o gráfico seguia na Binance
// (diferença de ~US$ 14 do MetaTrader). Lê a conta do próprio usuário (RLS) uma vez.
let brokerAccountId: string | null = null;
export function setPreferBrokerPrices(value: boolean): void {
  preferBrokerPrices = value;
  setBrokerPriceMode(value); // velas acompanham a fonte do preço
  if (value && !brokerAccountId) {
    supabase
      .from('broker_credentials')
      .select('account_id')
      .not('account_id', 'is', null)
      .maybeSingle()
      .then(({ data }) => { brokerAccountId = (data as any)?.account_id ?? null; }, () => { /* sem conta: segue Binance */ });
  }
}
function brokerPriceExtras(): { preferBroker: boolean; accountId?: string } {
  return preferBrokerPrices && brokerAccountId
    ? { preferBroker: true, accountId: brokerAccountId }
    : { preferBroker: preferBrokerPrices };
}

export function getLastKnownRealPrice(symbol: string): RealMarketData | undefined {
  return lastRealPriceCache.get(symbol.toUpperCase().replace('/', '').replace(' ', ''));
}

/**
 * 🔌 STREAMING (push) — assina o canal `turbo-main-channel` (evento
 * `price-update`) publicado pelo serviço `streaming-relay` (Node sempre-ligado,
 * ver streaming-relay/README.md), que mantém uma conexão de streaming
 * WebSocket direto com a MetaAPI e repassa cada tick real pro Supabase
 * Realtime. Substitui a espera de um ciclo de polling HTTP (até 2s + fila de
 * lotes, que já causou atraso de 20s+ documentado no CLAUDE.md) por
 * atualização assim que a corretora manda o tick.
 *
 * Inicializa o canal uma única vez (singleton do módulo) e mantém um
 * registro de callbacks por símbolo — múltiplos componentes podem assinar o
 * mesmo símbolo sem abrir mais de uma conexão Realtime.
 */
const realtimeListenersBySymbol = new Map<string, Set<(data: RealMarketData) => void>>();
let realtimeChannelInitialized = false;
let turboChannel: any = null;

/**
 * Pede ao streaming-relay que assine (push) o símbolo que o usuário está olhando, mesmo que ele
 * esteja fora da cesta fixa do relay. Sem isso, o gráfico fica só no polling REST (~2s+ de defasagem).
 * O relay limita quantos símbolos extras aceita; o pedido é idempotente.
 */
export function requestRealtimeWatch(symbol: string): void {
  ensureRealtimeStreamingInitialized();
  if (!turboChannel) return;
  try {
    void turboChannel.send({ type: 'broadcast', event: 'watch-symbol', payload: { symbol: symbol.toUpperCase() } });
  } catch (err) {
    console.warn('[RealMarketData] Falha ao pedir push do símbolo:', err);
  }
}

function ensureRealtimeStreamingInitialized(): void {
  if (realtimeChannelInitialized || !supabase) return;
  realtimeChannelInitialized = true;

  turboChannel = supabase
    .channel('turbo-main-channel', { config: { broadcast: { self: true } } })
    .on('broadcast', { event: 'price-update' }, ({ payload }) => {
      if (!payload?.asset_symbol || typeof payload.price !== 'number') return;

      // ✅ 2026-07-15: change/changePercent NUNCA vêm do streaming-relay pro
      // cache compartilhado — o relay usa uma metodologia simplificada de
      // seed (sem a validação de candle recente ≤4 dias / magnitude ≤15% que
      // o backend tem em /mt5-prices) e escreve a cada tick (várias vezes por
      // segundo), sobrescrevendo o valor validado do polling quase
      // continuamente = oscilação visual entre valor certo e errado (achado
      // no BTCUSD, mas afeta qualquer símbolo assinado pelo relay). Mesma
      // causa raiz do "Bug 3" da sessão anterior, só que vazando pelo cache
      // compartilhado em vez do ref direto do Dashboard. O streaming só
      // acelera o PREÇO; change/changePercent continuam exclusivamente do
      // último polling validado já presente no cache.
      const previousReal = lastRealPriceCache.get(payload.asset_symbol.toUpperCase());
      const data: RealMarketData = rememberIfReal({
        symbol: payload.asset_symbol,
        price: payload.price,
        bid: payload.bid,
        ask: payload.ask,
        change: previousReal?.change ?? 0,
        changePercent: previousReal?.changePercent ?? 0,
        volume: payload.volume ?? 0,
        timestamp: payload.timestamp ? new Date(payload.timestamp).getTime() : Date.now(),
        source: 'metaapi',
        isRealData: true,
      });

      realtimeListenersBySymbol.get(data.symbol)?.forEach((cb) => cb(data));
    })
    .subscribe();
}

/**
 * Assina atualização em tempo real (push) de um único símbolo via
 * `streaming-relay`. Chama `callback` assim que um tick chegar pra esse
 * símbolo — sem polling, sem espera de fila de lotes. Retorna função de
 * cleanup (remove o listener; a conexão Realtime em si permanece aberta,
 * compartilhada entre assinantes).
 */
export function subscribeToRealtimePrice(
  symbol: string,
  callback: (data: RealMarketData) => void
): () => void {
  ensureRealtimeStreamingInitialized();

  const normalizedSymbol = symbol.toUpperCase().replace('/', '').replace(' ', '');
  if (!realtimeListenersBySymbol.has(normalizedSymbol)) {
    realtimeListenersBySymbol.set(normalizedSymbol, new Set());
  }
  realtimeListenersBySymbol.get(normalizedSymbol)!.add(callback);

  return () => {
    realtimeListenersBySymbol.get(normalizedSymbol)?.delete(callback);
  };
}

/**
 * 🎯 FUNÇÃO PRINCIPAL - Busca dados de mercado com roteamento inteligente
 */
// Quem pedir o mesmo símbolo enquanto há uma busca em andamento pega carona nela.
// Sem isto o polling (1,5–2s) empilha pedidos quando a corretora demora 1–4s+.
const inFlightPrice = new Map<string, Promise<RealMarketData>>();

export function getRealMarketData(symbol: string): Promise<RealMarketData> {
  const key = symbol.toUpperCase().replace('/', '').replace(' ', '');
  let pending = inFlightPrice.get(key);
  if (!pending) {
    pending = loadRealMarketData(symbol).finally(() => inFlightPrice.delete(key));
    inFlightPrice.set(key, pending);
  }
  return pending;
}

async function loadRealMarketData(symbol: string): Promise<RealMarketData> {
  const normalizedSymbol = symbol.toUpperCase().replace('/', '').replace(' ', '');
  
  // Verificar cache primeiro (reduz carga)
  const cached = priceCache.get(normalizedSymbol);
  if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
    return cached.data;
  }
  
  try {
    let data: RealMarketData;

    // ✅ 2026-07-10 (incidente), estendido 2026-07-11: as 3 fontes de preço de
    // cripto via Binance direto estão mortas em produção (CORS/403 — ver
    // BinancePollingService.ts). Cripto com CFD confirmado na Infinox
    // (auditoria em brokerRegistry.ts: BTC, SOL, BNB, XRP, ADA, DOT) roteia
    // pela MetaAPI/MT5 (pipeline saudável) em vez de Binance, até as fontes
    // externas serem restauradas ou substituídas.
    if (isCryptoSymbol(normalizedSymbol) && shouldRouteCryptoViaBroker(normalizedSymbol)) {
      data = await fetchMT5Data(toUnifiedCryptoSymbol(normalizedSymbol));
    }
    // 1. CRYPTO: Binance direto com validação
    else if (isCryptoSymbol(normalizedSymbol)) {
      data = await fetchBinanceDataWithRetry(normalizedSymbol);
    }
    // 2. FOREX/ÍNDICES/COMMODITIES/AÇÕES: MetaAPI (conta de plataforma), com fallback simulado
    else {
      data = await fetchMT5Data(normalizedSymbol);
    }
    
    // Armazenar no cache
    rememberIfReal(data);
    priceCache.set(normalizedSymbol, { data, timestamp: Date.now() });

    // Reset consecutive failures
    consecutiveFailures = 0;
    lastHealthCheck = Date.now();

    return data;

  } catch (error: any) {
    consecutiveFailures++;

    if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
      console.error(`[RealMarketData] 🚨 CRITICAL: ${consecutiveFailures} consecutive failures. System degraded.`);
    }

    // Fallback: último preço real conhecido, se houver; senão, sintético
    const fallbackData = getFallbackOrLastKnown(normalizedSymbol);
    priceCache.set(normalizedSymbol, { data: fallbackData, timestamp: Date.now() });
    return fallbackData;
  }
}

/**
 * 🔍 Verifica se é símbolo de criptomoeda
 *
 * ✅ REESCRITO 2026-07-08: a versão anterior classificava por substring
 * (`symbol.includes('TUSD')` etc.) — bug real confirmado: `XPTUSD` (Platina)
 * virava "cripto" por conter a substring "TUSD" (do stablecoin TrueUSD) no
 * meio do nome, mandando Platina pra Binance (que não tem esse ativo) em vez
 * da MetaAPI/corretora. Agora consulta primeiro o catálogo canônico
 * (`assetDatabase.ts`, categoria real do ativo) — só cai na heurística por
 * substring como último recurso, pra símbolos que ainda não estão cadastrados
 * no catálogo (evita quebrar símbolos exóticos não mapeados ainda).
 */
/**
 * Normaliza uma cripto pro formato unificado USD (BTCUSDT/BTC/BTCUSD -> BTCUSD)
 * pra checar contra `isCryptoCfdAvailable`, que guarda os símbolos auditados
 * no formato do catálogo canônico.
 */
function toUnifiedCryptoSymbol(symbol: string): string {
  if (symbol.endsWith('USDT')) return symbol.slice(0, -1); // USDT -> USD
  if (symbol.endsWith('USD')) return symbol;
  // ✅ 2026-07-16: BTCEUR (e outras variantes cripto/fiat que não seja USD)
  // batia no fallback abaixo e virava "BTCEURUSD" — nunca combinava com
  // nada em CRYPTO_CFD_AVAILABLE, então caía sempre na Binance direta em
  // vez do broker mesmo estando cadastrado. Reconhece outros sufixos fiat
  // conhecidos do catálogo antes de assumir USD.
  if (/^(.+)(EUR|GBP|JPY|CHF)$/.test(symbol)) return symbol;
  // ✅ 2026-07-16: BTCBNB/BTCETH/BTCLTC (cripto cotada em outra cripto, não
  // em fiat) tinham o mesmo problema — viravam "BTCBNBUSD" etc. Reconhece
  // sufixos de cripto-base conhecidos antes de assumir USD.
  if (/^(.+)(BTC|BNB|ETH|LTC)$/.test(symbol)) return symbol;
  // ✅ 2026-07-16: XETXBN/XETXLC (Ethereum/XET cotado nos contratos XBN/XLC
  // da Infinox, não BNB/LTC "puro") — mesmo problema, sufixo de cripto-base
  // ainda não reconhecido.
  if (/^(.+)(XBN|XLC)$/.test(symbol)) return symbol;
  return `${symbol}USD`;
}

/**
 * Essa cripto deve rotear pela MetaAPI/corretora (CFD auditado, pipeline
 * saudável) em vez da Binance direta (as 3 fontes estão mortas em produção
 * desde 2026-07-10, ver `brokerRegistry.ts`)?
 */
function shouldRouteCryptoViaBroker(symbol: string): boolean {
  return isCryptoCfdAvailable(toUnifiedCryptoSymbol(symbol), 'infinox');
}

function isCryptoSymbol(symbol: string): boolean {
  const normalized = symbol.toUpperCase();

  const asset = getAssetBySymbol(normalized);
  if (asset) {
    return asset.category === 'CRYPTO';
  }

  // Símbolo fora do catálogo — fallback heurístico (não deveria acontecer pra
  // ativos que a UI já lista, mas protege contra símbolos digitados à mão).
  const exactCryptos = ['BTCUSDT', 'ETHUSDT', 'BNBUSDT', 'SOLUSDT', 'XRPUSDT', 'ADAUSDT', 'DOGEUSDT', 'DOTUSDT', 'AVAXUSDT', 'LINKUSDT', 'MATICUSDT', 'POLUSDT'];
  if (exactCryptos.includes(normalized)) return true;

  const cryptoPatterns = [
    'USDT', 'BUSD',
    'BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'DOGE', 'POL', 'DOT', 'AVAX',
    'LINK', 'UNI', 'ATOM', 'LTC', 'BCH', 'XLM', 'ALGO', 'VET', 'FIL', 'TRX'
  ];

  const forexExclusions = ['USDCAD', 'EURUSD', 'GBPUSD', 'AUDUSD', 'NZDUSD', 'USDJPY', 'USDCHF'];
  if (forexExclusions.includes(normalized)) return false;

  return cryptoPatterns.some(pattern => normalized.includes(pattern));
}

/**
 * 📊 BINANCE - Crypto com retry automático
 */
async function fetchBinanceDataWithRetry(symbol: string, retries = 1): Promise<RealMarketData> {
  try {
    return await fetchBinanceData(symbol);
  } catch (error: any) {
    // Fallback silencioso — sem spam de logs de retry
    console.warn(`[Binance] ⚠️ Fetch falhou para ${symbol}, usando dados simulados.`);
    throw error;
  }
}

/**
 * 📊 BINANCE - Crypto (chamada direta COM VALIDAÇÃO)
 */
async function fetchBinanceData(symbol: string): Promise<RealMarketData> {
  try {
    // ✅ Normalizar símbolo para formato Binance (XXXUSDT)
    let binanceSymbol = symbol.toUpperCase().trim();

    // Casos especiais conhecidos
    // 🔴 2026-09-06: mesmo achado catalogado em market-service.ts (candles) --
    // vários símbolos reais da cesta do LLM Brain são o nome CURTO da
    // corretora, sem relação de substring com o par real da Binance (DOGUSD
    // não contém "DOGE", LNKUSD não contém "LINK", ATMUSD não contém "ATOM",
    // AVAUSD não contém "AVAX"). Sem entrada aqui, o fallback abaixo
    // (`USD`→`USDT`) gerava um símbolo que a Binance não reconhece (ex:
    // "DOGUSDT", 404/erro), fazendo esta função devolver o último preço
    // conhecido (ou o de entrada) pra sempre -- reproduzido ao vivo: card de
    // posição do Dashboard mostrando "Atual" == "Entrada" indefinidamente
    // pra DOGUSD, e um fechamento manual usando esse mesmo preço congelado
    // como preço de saída (PnL fabricado ~$0 quando o preço real já tinha
    // se movido).
    const manualMapping: Record<string, string> = {
      'BTCUSD': 'BTCUSDT',
      'ETHUSD': 'ETHUSDT',
      'SOLUSD': 'SOLUSDT',
      'BNBUSD': 'BNBUSDT',
      'XRPUSD': 'XRPUSDT',
      'ADAUSD': 'ADAUSDT',
      'DOTUSD': 'DOTUSDT',
      'DOGUSD': 'DOGEUSDT',
      'LNKUSD': 'LINKUSDT',
      'UNIUSD': 'UNIUSDT',
      'TRXUSD': 'TRXUSDT',
      'ATMUSD': 'ATOMUSDT',
      'XLMUSD': 'XLMUSDT',
      'FILUSD': 'FILUSDT',
      'AVAUSD': 'AVAXUSDT',
      'XETUSD': 'ETHUSDT',
      'BTC': 'BTCUSDT',
      'ETH': 'ETHUSDT'
    };

    if (manualMapping[binanceSymbol]) {
      binanceSymbol = manualMapping[binanceSymbol];
    } else if (!binanceSymbol.endsWith('USDT')) {
      // Se termina com USD, troca por USDT
      if (binanceSymbol.endsWith('USD')) {
        binanceSymbol = binanceSymbol.replace(/USD$/, 'USDT');
      }
      // Se não tem USDT, adiciona
      else if (!binanceSymbol.includes('USDT')) {
        binanceSymbol = binanceSymbol + 'USDT';
      }
    }

    // 🚀 PRIORIDADE 1: SEMPRE Binance DIRETA (sem servidor!)
    if (isBinanceSymbol(binanceSymbol)) {
      const directData = await fetchDirectBinance(binanceSymbol);

      if (directData) {
        return rememberIfReal({
          symbol: binanceSymbol,
          price: directData.price,
          bid: directData.price * 0.9999, // Simula bid/ask
          ask: directData.price * 1.0001,
          high: directData.high,
          low: directData.low,
          open: directData.price - directData.change,
          volume: directData.volume,
          change: directData.change,
          changePercent: directData.changePercent,
          previousClose: directData.price - directData.change,
          timestamp: directData.timestamp,
          source: 'binance',
          isRealData: true
        });
      }
    }

    // 🔄 Se Binance direta falhou, usar fallback silencioso (sem lançar erro)
    console.warn(`[Binance] ⚠️ Binance indisponível para ${symbol}, usando fallback.`);
    return getFallbackOrLastKnown(binanceSymbol);

  } catch (error: any) {
    console.warn(`[Binance] ⚠️ ${symbol}: usando dados simulados.`);
    throw error;
  }
}

/**
 * 📊 MT5 (MetaAPI) - Forex/índices/commodities/ações via conta de plataforma
 *
 * Usa a rota /mt5-prices do backend, que autentica com METAAPI_TOKEN (conta única
 * de plataforma, configurada como secret no Supabase — não é a credencial do usuário).
 * Se o token não estiver configurado ou a chamada falhar, a própria rota já responde
 * com preços simulados (source: 'SIMULATED'), e aqui tratamos isso como fallback local.
 */
async function fetchMT5Data(symbol: string): Promise<RealMarketData> {
  // ✅ 2026-07-08: checar disponibilidade ANTES de chamar a corretora — pra
  // ativos já confirmados indisponíveis (auditoria em `brokerRegistry.ts`),
  // evita um round-trip que sempre vai dar 404 e vai direto pro Yahoo real.
  if (!isAvailableOnBroker(symbol, 'infinox')) {
    console.warn(`[MT5] ⚠️ ${symbol} não é ofertado pela Infinox (confirmado em auditoria), usando Yahoo Finance.`);
    return await fetchYahooData(symbol);
  }

  // ✅ 2026-07-14: Cleber confirmou que o preço do Yahoo (futuro CC=F/PL=F)
  // diverge "brutalmente" do MT5 real pra Platina — o ativo TEM CFD
  // confirmado na Infinox, então nunca deve cair no Yahoo; em qualquer falha
  // transitória da corretora, prefere manter o último preço real da própria
  // corretora (nunca mistura fonte) em vez de mostrar um número de fonte
  // diferente que não bate com o terminal MT5 do usuário.
  // ✅ 2026-07-14: VIX também tem CFD confirmado na Infinox (testado direto,
  // bate com o MT5 do Cleber: -3.03% vs -3.11%) — o fallback Yahoo estava
  // sendo usado sempre (marcado errado como "sem CFD" numa sessão anterior)
  // e divergia bastante do MT5 real (-4.43% vs -3.11%). Mesma regra do XPTUSD.
  //
  // ✅ 2026-07-15: mesma causa raiz, achada no BTCUSD (Cleber reportou preço
  // E variação oscilando entre certo e errado) — qualquer engasgo transitório
  // da conta MetaAPI compartilhada (rate-limit 429, documentado várias vezes
  // neste arquivo/CLAUDE.md) fazia QUALQUER cripto com CFD confirmado
  // (BTC/SOL/BNB/XRP/ADA/DOT/BAT, ver isCryptoCfdAvailable) cair pro Yahoo
  // Finance — fonte e metodologia de variação totalmente diferentes da
  // corretora — até o próximo polling bem-sucedido voltar pra corretora.
  // Isso brigava tanto com o polling seguinte quanto com o tick em tempo real
  // do streaming-relay (que sempre vem direto da corretora via WS), causando
  // preço/variação alternando entre dois valores reais mas de fontes
  // diferentes. Cripto com CFD confirmado nunca deve cair no Yahoo — mesma
  // regra do XPTUSD/VIX.
  //
  // ✅ 2026-07-15: mesmo sintoma no NAS100 ("preço pulando milhares de
  // pontos", vídeo do Cleber) — tinha CFD confirmado na corretora mas não
  // estava nesta lista, então qualquer engasgo transitório da MetaAPI
  // (rate-limit, documentado várias vezes neste arquivo) mandava pro Yahoo.
  // Corrigido primeiro o ticker errado do Yahoo pro NAS100 (^IXIC, Nasdaq
  // Composite, por ^NDX, Nasdaq-100 — ver supabase/functions/server/index.ts),
  // mas o padrão "começa certo, depois degringola" persistiu mesmo depois —
  // Yahoo continua sendo uma fonte/metodologia diferente da corretora mesmo
  // com o ticker certo (índice cash vs CFD do broker).
  //
  // ✅ 2026-07-15 (generalizado): mesmo sintoma achado de novo no XAUUSD —
  // cada sessão vinha adicionando mais um símbolo nesta lista (XPTUSD → VIX →
  // cripto → NAS100 → XAUUSD...), sempre ficando desatualizada pro próximo
  // ativo real. A função já garante, no topo (`isAvailableOnBroker`, linha
  // 430), que só chega até aqui símbolo com CFD confirmado na corretora —
  // então não existe caso em que faz sentido cair no Yahoo por aqui. Sempre
  // `true`: numa falha transitória, mantém o último preço real da própria
  // corretora, nunca mistura com uma fonte/metodologia diferente.
  const brokerOnly = true;

  // Nome real do ativo na corretora — pode ser diferente do símbolo unificado
  // que o resto do app usa (ex: JP225 unificado -> 'JPN225' na Infinox).
  const brokerSymbol = getBrokerSymbol(symbol, 'infinox');

  try {
    // ✅ 2026-07-23: sem timeout, uma conta MetaAPI compartilhada saturada
    // podia deixar essa chamada pendurada por MINUTOS (fetch nativo não tem
    // timeout próprio) — o preço do Dashboard ficava em 0000.00 esperando
    // uma resposta que nunca vinha rápido, em vez de cair no último preço
    // real conhecido em segundos. 8s é generoso (latência normal já
    // documentada é 3-8s) mas nunca deixa a UI travada indefinidamente.
    const res = await fetch(MT5_PRICES_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${publicAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ symbols: [brokerSymbol], ...brokerPriceExtras() }),
      signal: AbortSignal.timeout(20000), // 2026-10-14: 8s -> 20s (MetaAPI levando 4-14s; estourar zerava preço/variação)
    });

    if (!res.ok) {
      if (brokerOnly) {
        console.warn(`[MT5] ⚠️ HTTP ${res.status} para ${symbol} (${brokerSymbol}) — nunca usa Yahoo pra este ativo, mantendo último preço real da corretora.`);
        return getFallbackOrLastKnown(symbol);
      }
      console.warn(`[MT5] ⚠️ HTTP ${res.status} para ${symbol} (${brokerSymbol}), tentando Yahoo Finance.`);
      return await fetchYahooData(symbol);
    }

    const result = await res.json();
    const tick = Array.isArray(result?.prices) ? result.prices[0] : null;

    // ✅ CORRIGIDO 2026-07-08: alguns ativos (Cocoa, Coffee, Wheat, ações
    // americanas) simplesmente não existem na conta MetaAPI/broker atual —
    // a rota responde HTTP 200 mas com esse símbolo específico em erro
    // (`price: null`, `error: "HTTP 404"`), não `!res.ok`. Antes disso caía
    // direto no gerador sintético local; agora tenta o Yahoo Finance (fonte
    // real) primeiro, só cai pro sintético se o Yahoo também falhar.
    if (!tick || !isValidPrice(tick.price) || result.source === 'SIMULATED') {
      if (brokerOnly) {
        console.warn(`[MT5] ⚠️ ${symbol} sem tick válido da corretora neste ciclo — nunca usa Yahoo pra este ativo, mantendo último preço real da corretora.`);
        return getFallbackOrLastKnown(symbol);
      }
      console.warn(`[MT5] ⚠️ ${symbol} indisponível na MetaAPI/broker, tentando Yahoo Finance.`);
      return await fetchYahooData(symbol);
    }

    return rememberIfReal({
      symbol,
      price: tick.price,
      bid: tick.bid ?? tick.price,
      ask: tick.ask ?? tick.price,
      change: tick.change || 0,
      changePercent: tick.changePercent || 0,
      previousClose: tick.price - (tick.change || 0),
      timestamp: tick.timestamp ? new Date(tick.timestamp).getTime() : Date.now(),
      quoteTime: tick.tickTime ? new Date(tick.tickTime).getTime() : null,
      source: 'metaapi',
      isRealData: true,
    });
  } catch (error: any) {
    if (brokerOnly) {
      console.warn(`[MT5] ⚠️ Falha ao buscar ${symbol} via MetaAPI — nunca usa Yahoo pra este ativo, mantendo último preço real da corretora.`, error?.message);
      return getFallbackOrLastKnown(symbol);
    }
    console.warn(`[MT5] ⚠️ Falha ao buscar ${symbol} via MetaAPI, tentando Yahoo Finance.`, error?.message);
    return await fetchYahooData(symbol);
  }
}

/**
 * 📊 YAHOO FINANCE - Fallback real (não sintético) para ativos que a
 * MetaAPI/broker atual não oferece (Cocoa, Coffee, Wheat, ações americanas...).
 * Rota `/real/yahoo/:symbol` já existente no backend (dados reais, sem chave).
 * Só cai no gerador sintético local se o Yahoo também não tiver o símbolo.
 */
async function fetchYahooData(symbol: string): Promise<RealMarketData> {
  try {
    const res = await fetch(`${API_BASE}/real/yahoo/${encodeURIComponent(symbol)}`, {
      headers: { 'Authorization': `Bearer ${publicAnonKey}` },
    });

    if (!res.ok) {
      console.warn(`[Yahoo] ⚠️ HTTP ${res.status} para ${symbol}, usando fallback local.`);
      return getFallbackOrLastKnown(symbol);
    }

    const data = await res.json();

    if (!isValidPrice(data.price)) {
      return getFallbackOrLastKnown(symbol);
    }

    // ✅ 2026-07-13: rede de segurança contra ticker do Yahoo errado/ausente no
    // mapa do backend (achado real: XPTUSD/XPDUSD caíam no ticker literal
    // "XPTUSD"/"XPDUSD", que não existe no Yahoo — quando não dava erro
    // limpo, podia devolver preço de outro instrumento, sintoma relatado como
    // "oscila entre preço certo e completamente errado"). Se o preço desviar
    // mais de 20% do último preço REAL conhecido desse símbolo, é mais
    // provável ser ticker errado do que um movimento real — descarta e usa o
    // último preço real conhecido em vez de arriscar mostrar dado de outro
    // ativo com a mesma confiança visual de um preço real.
    const lastKnown = lastRealPriceCache.get(symbol);
    if (lastKnown && lastKnown.isRealData && lastKnown.price > 0) {
      const deviation = Math.abs(data.price - lastKnown.price) / lastKnown.price;
      if (deviation > 0.20) {
        console.warn(`[Yahoo] ⚠️ Preço de ${symbol} desviou ${(deviation * 100).toFixed(1)}% do último real conhecido (possível ticker errado) — mantendo último preço real.`, { recebido: data.price, ultimoReal: lastKnown.price });
        return lastKnown;
      }
    }

    return rememberIfReal({
      symbol,
      price: data.price,
      bid: data.bid ?? data.price,
      ask: data.ask ?? data.price,
      high: data.high,
      low: data.low,
      change: data.change || 0,
      changePercent: data.changePercent || 0,
      previousClose: data.previousClose,
      volume: data.volume || 0,
      timestamp: data.timestamp || Date.now(),
      source: 'yahoo',
      isRealData: true,
    });
  } catch (error: any) {
    console.warn(`[Yahoo] ⚠️ Falha ao buscar ${symbol}, usando fallback local.`, error?.message);
    return getFallbackOrLastKnown(symbol);
  }
}

/**
 * 📡 SUBSCRIPTION - Subscreve a atualizações de mercado em tempo real
 * 
 * Esta função cria um polling interval que busca dados periodicamente
 * @param symbols - Array de símbolos para monitorar
 * @param callback - Função chamada quando há novos dados
 * @param intervalMs - Intervalo entre atualizações (padrão: 5000ms)
 * @returns Função para cancelar a subscrição
 */
export function subscribeToMarketData(
  symbols: string[],
  callback: (symbol: string, data: MarketDataPoint) => void,
  intervalMs: number = 5000
): () => void {
  console.log(`[RealMarketData] 📡 Subscribing to ${symbols.length} symbols (interval: ${intervalMs}ms)`);
  
  const activeSymbols = new Set(symbols);
  let isActive = true;
  
  // Função para buscar dados de todos os símbolos
  const fetchAll = async () => {
    if (!isActive) return;
    // 🐛 FIX 2026-09-03: aba em background (usuário com várias abas do app
    // abertas, ex: gráfico de NAS100 aberto em 2-3 abas ao mesmo tempo)
    // continuava rodando este polling a todo vapor mesmo escondida —
    // multiplicava as requisições no símbolo focado em cada aba contra a
    // MESMA conta MetaAPI compartilhada, até estourar 429 (achado ao vivo:
    // >30 chamadas avulsas de "NAS100" em 37s, rate-limitando só esse
    // símbolo). Pular fetch com a aba oculta corta esse multiplicador sem
    // remover o polling da aba realmente em uso.
    if (typeof document !== 'undefined' && document.hidden) return;

    const promises = Array.from(activeSymbols).map(async (symbol) => {
      try {
        const data = await getRealMarketData(symbol);
        if (isActive) {
          callback(symbol, data);
        }
      } catch (error) {
        console.error(`[RealMarketData] Error fetching ${symbol}:`, error);
      }
    });
    
    await Promise.all(promises);
  };
  
  // Buscar dados imediatamente
  fetchAll();
  
  // Configurar polling
  const intervalId = setInterval(fetchAll, intervalMs);
  
  // Retornar função de cleanup
  return () => {
    console.log(`[RealMarketData] 🛑 Unsubscribing from ${symbols.length} symbols`);
    isActive = false;
    clearInterval(intervalId);
  };
}

/**
 * 📊 SINGLE SUBSCRIPTION - Subscreve a um único símbolo
 */
export function subscribeToSymbol(
  symbol: string,
  callback: (data: MarketDataPoint) => void,
  intervalMs: number = 5000
): () => void {
  return subscribeToMarketData([symbol], (sym, data) => {
    if (sym === symbol) {
      callback(data);
    }
  }, intervalMs);
}

/**
 * 🔍 GET MULTIPLE - Busca dados de múltiplos símbolos
 *
 * ⚠️ Cada chamada aqui dentro ainda bate individualmente em `/mt5-prices`
 * (uma requisição HTTP por símbolo não-cripto). Pra qualquer chamador que
 * precise de VÁRIOS símbolos de forex/índice/commodity ao mesmo tempo (ex: o
 * loop de P&L do AITradingEngine, que roda a cada 5s em background em
 * qualquer tela do app), usar `getBatchedMT5Data()` em vez desta função —
 * agrupa tudo numa ÚNICA requisição, em vez de N requisições concorrentes na
 * mesma conta MetaAPI compartilhada (confirmado em produção 2026-07-08:
 * várias chamadas concorrentes de 3-8s cada degradavam a conta e deixavam o
 * preço do Dashboard instável/zerado).
 */
export async function getMultipleMarketData(
  symbols: string[]
): Promise<Record<string, RealMarketData>> {
  const results: Record<string, RealMarketData> = {};

  const promises = symbols.map(async (symbol) => {
    try {
      results[symbol] = await getRealMarketData(symbol);
    } catch (error) {
      console.error(`[RealMarketData] Error fetching ${symbol}:`, error);
      results[symbol] = getFallbackOrLastKnown(symbol);
    }
  });

  await Promise.all(promises);

  return results;
}

/**
 * 📦 BATCH REAL — busca vários símbolos NUMA ÚNICA requisição a `/mt5-prices`
 *
 * ✅ ADICIONADO 2026-07-08: causa raiz de instabilidade generalizada de preço
 * (inclusive o Dashboard mostrando preço zerado) — o loop de P&L do AI
 * Trading Engine (`useApexLogic.ts`) roda globalmente em toda tela a cada 5s
 * e buscava o preço de cada posição aberta com uma chamada HTTP SEPARADA por
 * símbolo. Com resposta levando 3-8s cada (latência normal da MetaAPI),
 * múltiplas chamadas ficavam concorrentes na mesma conta compartilhada,
 * degradando TODAS as chamadas simultâneas — inclusive a do Dashboard pro
 * ativo selecionado. Esta função agrupa cripto (via Binance, em paralelo,
 * barato) e forex/índice/commodity/ação (numa única chamada a `/mt5-prices`,
 * já traduzindo pro nome real de cada símbolo na corretora).
 */
export async function getBatchedMT5Data(symbols: string[]): Promise<Record<string, RealMarketData>> {
  const results: Record<string, RealMarketData> = {};
  if (symbols.length === 0) return results;

  const allNormalizedSymbols = symbols.map(s => s.toUpperCase().replace('/', '').replace(' ', ''));

  // 🔁 2026-08-25: leitura compartilhada do `priceCache` — antes, cada
  // chamador (MarketTicker, MarketDataContext, MarketScoreBoard,
  // useApexLogic, ChartView, VIXWidgetEnhanced) disparava sua PRÓPRIA
  // requisição de lote pra mesma conta MetaAPI compartilhada, mesmo pedindo
  // símbolos que acabaram de ser respondidos por outro chamador segundos
  // antes. Achado ao investigar Dashboard zerado ("$---"/"0000.00" no
  // footer inteiro): a soma de todos os pollers concorrentes (5+ componentes,
  // cada um com seu próprio setInterval) estourava o rate-limit documentado
  // no CLAUDE.md ("conta MetaAPI compartilhada... sujeita a rate-limit sob
  // carga"), sobretudo no burst de montagem inicial da página. Reusa o
  // `priceCache` já existente (TTL 2s, usado por getRealMarketData) como
  // cache de leitura entre TODOS os chamadores de getBatchedMT5Data —
  // símbolo já respondido por qualquer chamador nos últimos 2s não gera
  // nova requisição de rede.
  const normalizedSymbols: string[] = [];
  for (const s of allNormalizedSymbols) {
    const cached = priceCache.get(s);
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
      results[s] = cached.data;
    } else {
      normalizedSymbols.push(s);
    }
  }
  if (normalizedSymbols.length === 0) return results;

  // Cripto com CFD confirmado na Infinox (BTC/SOL/BNB/XRP/ADA/DOT) entra no
  // lote da corretora, igual forex/índices — as 3 fontes de Binance direta
  // estão mortas em produção (ver brokerRegistry.ts). As demais cripto
  // continuam na Binance (sem alternativa confirmada ainda).
  const cryptoSymbols = normalizedSymbols.filter(s => isCryptoSymbol(s) && !shouldRouteCryptoViaBroker(s));
  const brokerSymbols = normalizedSymbols
    .filter(s => !isCryptoSymbol(s) || shouldRouteCryptoViaBroker(s))
    .map(s => isCryptoSymbol(s) ? toUnifiedCryptoSymbol(s) : s);

  // Cripto sem CFD na corretora: Binance direto, em paralelo (barato, não usa a conta MetaAPI)
  await Promise.all(cryptoSymbols.map(async (symbol) => {
    try {
      results[symbol] = await fetchBinanceDataWithRetry(symbol);
    } catch {
      results[symbol] = getFallbackOrLastKnown(symbol);
    }
    priceCache.set(symbol, { data: results[symbol], timestamp: Date.now() });
  }));

  if (brokerSymbols.length === 0) return results;

  // Forex/índices/commodities/ações/cripto-com-CFD: UMA chamada só, com todos
  // os símbolos disponíveis na corretora; os indisponíveis (confirmados via
  // brokerRegistry) vão direto pro Yahoo em paralelo, sem entrar no lote.
  let availableSymbols = brokerSymbols.filter(s => isAvailableOnBroker(s, 'infinox'));
  const unavailableSymbols = brokerSymbols.filter(s => !isAvailableOnBroker(s, 'infinox'));

  await Promise.all(unavailableSymbols.map(async (symbol) => {
    results[symbol] = await fetchYahooData(symbol);
    priceCache.set(symbol, { data: results[symbol], timestamp: Date.now() });
  }));

  // 🔒 2026-08-25: mutex — se OUTRA chamada já está no meio do lote pro
  // broker agora, espera ela terminar (em vez de disparar em paralelo) e
  // então reaproveita o que ela já colocou no `priceCache` acima. Sem isso,
  // o cache de leitura (fix anterior nesta mesma sessão) só evita requisição
  // duplicada se a chamada anterior já tiver TERMINADO — um lote de 40
  // símbolos pode levar vários segundos (latência normal documentada:
  // 3-8s), então dois componentes montando quase ao mesmo tempo (burst de
  // carregamento da página) ainda disparavam duas requisições concorrentes
  // à mesma conta MetaAPI compartilhada antes que qualquer uma delas
  // tivesse chance de popular o cache.
  if (pendingBrokerBatchFetch) {
    await pendingBrokerBatchFetch;
    const stillMissing = availableSymbols.filter(s => {
      const cached = priceCache.get(s);
      if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
        results[s] = cached.data;
        return false;
      }
      return true;
    });
    availableSymbols = stillMissing;
  }

  if (availableSymbols.length > 0) {
    // ✅ 2026-07-11: mandar TODOS os símbolos disponíveis (podem passar de 200,
    // ex. lista completa do InfinoxAssetsBrowser) numa única requisição rate-
    // limitava a conta MetaAPI compartilhada — confirmado via teste direto:
    // 207 símbolos numa chamada só, só 48 respondem com preço real, 139 vêm
    // HTTP 429. O resto caía no Yahoo por símbolo (Promise.all de ~190
    // chamadas em paralelo) e, sem mapeamento pra maioria dos pares/ações,
    // acabava tudo no gerador sintético local — o "preço fake repetido"
    // (~$99.90) em dezenas de ativos sem relação nenhuma entre si. Fix:
    // mesmo padrão de lotes pequenos que `scripts/audit-broker-symbols.mjs`
    // já usa (chunks de 40, com pausa entre eles) pra não sobrecarregar a
    // conta compartilhada.
    const CHUNK_SIZE = 40;
    const DELAY_BETWEEN_CHUNKS_MS = 500;

    const brokerNames = availableSymbols.map(s => getBrokerSymbol(s, 'infinox'));
    const priceByBrokerName = new Map<string, any>();
    let anyChunkSucceeded = false;

    const runChunks = async () => {
      for (let i = 0; i < brokerNames.length; i += CHUNK_SIZE) {
        const chunk = brokerNames.slice(i, i + CHUNK_SIZE);

        try {
          // ✅ 2026-07-23: mesmo timeout do fetchMT5Data single-symbol — sem
          // isso, um chunk pendurado numa conta MetaAPI saturada bloqueava os
          // chunks seguintes por minutos (chunks rodam em sequência, não em
          // paralelo, ver o for acima).
          // ✅ 2026-09-04: 10s dava match quase exato com o pior caso real
          // medido em produção pra um chunk de 40 símbolos (~10-10.3s, 5
          // ondas de concorrência no backend) — o chunk abortava por uma
          // margem mínima e todos os ~40 símbolos caíam no fallback Yahoo
          // (sem cobertura do catálogo Infinox), aparecendo como "Sem dados"
          // no Navegador de Ativos mesmo com o backend respondendo com dado
          // real segundos depois. Subido pra 20s de folga (concorrência do
          // backend também subiu no mesmo commit, então o caso comum deve
          // ficar bem abaixo disso).
          const res = await fetch(MT5_PRICES_URL, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ symbols: chunk, ...brokerPriceExtras() }),
            signal: AbortSignal.timeout(20000),
          });

          const body = res.ok ? await res.json() : null;
          const prices = Array.isArray(body?.prices) ? body.prices : [];
          prices.forEach((p: any) => priceByBrokerName.set(p.symbol, p));
          // ✅ 2026-09-14 (achado real, pedido do Cleber -- Navegador de
          // Ativos aparecia "Sem dados" pra TODO ativo, testado ao vivo: o
          // endpoint /mt5-prices confirmadamente responde HTTP 429/504 em
          // rajadas curtas quando a conta MetaAPI compartilhada satura (ex.
          // motor LLM Brain rodando ciclo no mesmo momento), mas se recupera
          // sozinha em segundos (confirmado retestando o mesmo lote 3x
          // seguidas: falhou na 1a, 200/200/200 nas 3 seguintes). O bug real
          // aqui era contar `prices.length > 0` como sucesso mesmo quando
          // TODO item do lote vinha com `price: null` + campo `error` (HTTP
          // 429/504 por símbolo) -- o array nunca vem vazio nesse caso, só
          // com preço nulo, entao `anyChunkSucceeded` ficava true por engano
          // e nenhuma tentativa nova acontecia; o modal ficava com "Sem
          // dados" pro resto da sessao, sem nunca se recuperar sozinho ate
          // fechar/reabrir. Corrigido pra só contar como sucesso quem de
          // fato tem price valido.
          if (prices.some((p: any) => isValidPrice(p?.price))) anyChunkSucceeded = true;
        } catch (error: any) {
          console.warn('[RealMarketData] ⚠️ Falha num lote de /mt5-prices.', error?.message);
        }

        if (i + CHUNK_SIZE < brokerNames.length) {
          await new Promise(resolve => setTimeout(resolve, DELAY_BETWEEN_CHUNKS_MS));
        }
      }

      // ✅ 2026-09-14: retry UNICO, so pros simbolos que ainda nao tem preco
      // valido depois da 1a passada -- o teste ao vivo mostrou que o 429/504
      // e transitorio (rajada curta de rate-limit), nao permanente. Espera
      // 3s (tempo real observado pra conta MetaAPI compartilhada liberar de
      // novo) e tenta so o que faltou, uma vez -- nao substitui o Yahoo pros
      // simbolos indisponiveis no broker (isso ja acontece antes, linha
      // ~982), so evita "Sem dados" permanente por uma rajada curta.
      const stillMissing = brokerNames.filter((name) => !isValidPrice(priceByBrokerName.get(name)?.price));
      if (stillMissing.length > 0) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
        try {
          const retryRes = await fetch(MT5_PRICES_URL, {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ symbols: stillMissing, ...brokerPriceExtras() }),
            signal: AbortSignal.timeout(20000),
          });
          const retryBody = retryRes.ok ? await retryRes.json() : null;
          const retryPrices = Array.isArray(retryBody?.prices) ? retryBody.prices : [];
          retryPrices.forEach((p: any) => priceByBrokerName.set(p.symbol, p));
          if (retryPrices.some((p: any) => isValidPrice(p?.price))) anyChunkSucceeded = true;
        } catch (error: any) {
          console.warn('[RealMarketData] ⚠️ Retry de /mt5-prices tambem falhou.', error?.message);
        }
      }
    };

    // 🔒 mutex: enquanto este lote roda, outra chamada concorrente de
    // getBatchedMT5Data espera aqui em vez de disparar sua própria requisição
    // em paralelo (ver comentário 2026-08-25 acima).
    const chunksPromise = runChunks();
    pendingBrokerBatchFetch = chunksPromise;
    try {
      await chunksPromise;
    } finally {
      if (pendingBrokerBatchFetch === chunksPromise) pendingBrokerBatchFetch = null;
    }

    if (!anyChunkSucceeded) {
      console.warn('[RealMarketData] ⚠️ Nenhum lote de /mt5-prices respondeu, usando Yahoo por símbolo.');
    }

    await Promise.all(availableSymbols.map(async (unified) => {
      const brokerName = getBrokerSymbol(unified, 'infinox');
      const tick = priceByBrokerName.get(brokerName);

      if (!tick || !isValidPrice(tick.price)) {
        // ✅ 2026-07-15: generalizado. Cada sessão anterior adicionava mais um
        // símbolo (XPTUSD, VIX, cripto com CFD, NAS100...) numa lista fixa de
        // "nunca cai no Yahoo" — sempre ficava desatualizada pro próximo
        // ativo real (achado agora: XAUUSD, mesmo sintoma). `unified` aqui já
        // veio de `availableSymbols`, filtrado por `isAvailableOnBroker`
        // (linha ~736) — ou seja, TODO símbolo que chega neste bloco já tem
        // CFD confirmado na corretora. Não existe motivo pra cair no Yahoo
        // (fonte/metodologia sempre diferente do MT5 real) — numa falha
        // transitória, mantém sempre o último preço real da própria
        // corretora. Elimina de vez o padrão "corrige um ativo, quebra o
        // próximo" que se repetiu XPTUSD → VIX → cripto → NAS100 → XAUUSD.
        results[unified] = getFallbackOrLastKnown(unified);
        priceCache.set(unified, { data: results[unified], timestamp: Date.now() });
        return;
      }

      results[unified] = rememberIfReal({
        symbol: unified,
        price: tick.price,
        bid: tick.bid ?? tick.price,
        ask: tick.ask ?? tick.price,
        change: tick.change || 0,
        changePercent: tick.changePercent || 0,
        previousClose: tick.price - (tick.change || 0),
        timestamp: tick.timestamp ? new Date(tick.timestamp).getTime() : Date.now(),
        quoteTime: tick.tickTime ? new Date(tick.tickTime).getTime() : null,
        source: 'metaapi',
        isRealData: true,
      });
      priceCache.set(unified, { data: results[unified], timestamp: Date.now() });
    }));
  }

  return results;
}

/**
 * 🎯 CHECK AVAILABILITY - Verifica se um símbolo tem dados reais disponíveis
 */
export function isRealDataAvailable(symbol: string): boolean {
  const normalized = symbol.toUpperCase().replace('/', '').replace(' ', '');
  
  // Crypto sempre tem dados reais (Binance)
  if (isCryptoSymbol(normalized)) {
    return true;
  }
  
  // Outros ativos usam fallback
  return false;
}

/**
 * ✅ VALIDATE PRICE - Verifica se um preço é válido
 */
export function isValidPrice(price: any): boolean {
  if (price === null || price === undefined) return false;
  if (typeof price !== 'number') return false;
  if (isNaN(price)) return false;
  if (!isFinite(price)) return false;
  if (price <= 0) return false;
  return true;
}

/**
 * 🔧 NORMALIZE PRICE - Normaliza um preço para número válido
 */
export function normalizePrice(price: any): number {
  if (typeof price === 'number' && isValidPrice(price)) {
    return price;
  }
  if (typeof price === 'string') {
    const parsed = parseFloat(price);
    if (isValidPrice(parsed)) {
      return parsed;
    }
  }
  return 0;
}