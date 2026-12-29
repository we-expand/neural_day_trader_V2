import { symbolMappingService } from './SymbolMappingService';
import { supabase } from '@/lib/supabaseClient';
import { isMarketOpen } from '@/app/utils/marketHours';
import { isCustomTimeframe, timeframeMs } from '@/app/utils/customTimeframe';
import { projectId, publicAnonKey } from '/utils/supabase/info';
import { cryptoBrokerSymbol, cryptoUsesBroker } from './brokerPriceMode';
import { ensureSecondSampling, aggregateSecondSamples } from './secondCandleSampler';

const MT5_CANDLES_HISTORY_URL = `https://${projectId}.supabase.co/functions/v1/server/mt5-candles-history`;
const BINANCE_KLINES_URL = `https://${projectId}.supabase.co/functions/v1/server/binance-klines`;

export interface CandleData {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketQuote {
  symbol: string;
  bid: number;
  ask: number;
  timestamp: number;
}

// 🎯 Régua de tempo não é decorativa -- o gráfico ao vivo tinha só `limit`
// (200) candles carregados, sempre a partir de agora pra trás. Pra timeframes
// grosseiros (1D/1W) isso dava só meses de histórico real, muito menos que os
// "no mínimo uns 5 anos" pedidos pra permitir análise (o resto do espaço
// zerado à esquerda, ao dar zoom-out, não era histórico real vazio -- era a
// própria klinecharts extrapolando marcações de tempo pra além do range de
// dado carregado). Calcula quanto tempo pra trás buscar por timeframe: tenta
// sempre pelo menos 5 anos, mas trava num teto de candles (MAX_CANDLES) pra
// não estourar performance/rede em timeframes finos (5 anos de candle de 1
// minuto seriam ~2.6 milhões de barras, inviável) -- nesses casos o teto vira
// o fator limitante, não os 5 anos, e ainda assim sempre busca pelo menos o
// equivalente ao limite antigo (200 barras).
const FIVE_YEARS_MS = 5 * 365 * 24 * 60 * 60 * 1000;
// 🐢 Teto baixado de 10.000 para 2.000 em 2026-08-21: pra timeframes
// intraday (1m/5m/15m/30m/1H/4H) o teto de 10k forçava até 10 páginas
// sequenciais na Binance (150ms de sleep entre cada + latência real) e uma
// paginação equivalente escondida no backend do MetaAPI, deixando a troca de
// ativo/timeframe visivelmente travada para TODOS os ativos. Com 2.000,
// timeframes intraday caem pra no máximo ~2 páginas (rápido), e diário/
// semanal continuam recebendo os 5 anos inteiros normalmente (5 anos de
// candle diário são só ~1825 barras, bem abaixo do teto) -- não regride o
// fix de zoom-out em 1D/1W, só corta o excesso em timeframes finos.
const MAX_CANDLES = 2_000;

function resolveLookbackMs(msPerCandle: number, previousBarCount: number, maxCandlesOverride?: number): number {
  const desired = Math.max(FIVE_YEARS_MS, previousBarCount * msPerCandle);
  const cap = (maxCandlesOverride ?? MAX_CANDLES) * msPerCandle;
  return Math.min(desired, cap);
}

/**
 * 🌐 FETCH CANDLES - ROTEAMENTO INTELIGENTE POR FONTE
 *
 * 🚀 PERF 2026-09-23 (Cleber: "gráfico demora demais pra entrar"): pra
 * forex/índice (MetaAPI), o teto padrão de MAX_CANDLES (2.000, ~5 anos
 * capados) força até 2 páginas sequenciais no backend contra a conta
 * MetaAPI COMPARTILHADA (sujeita a rate-limit, ver CLAUDE.md) antes do
 * 1º candle aparecer — mesmo a tela só precisando de algumas centenas.
 * `maxCandlesOverride` permite ao chamador (ChartView, só na 1ª pintura)
 * pedir uma janela bem mais estreita (1 página só) pra exibir rápido, e
 * completar o histórico de 5 anos depois em 2º plano — ver
 * `extendHistoryInBackground` em ChartView.tsx. Sem o parâmetro, o
 * comportamento é idêntico ao de antes (cap padrão).
 */
export async function fetchCandles(symbol: string, timeframe: string, limit: number = 200, maxCandlesOverride?: number): Promise<CandleData[]> {
  console.log(`[MarketService] 🎯 Fetching candles for ${symbol} ${timeframe} via intelligent routing...`);

  // Minutagem personalizada (ex: 15s, 7m): agrega barras reais da fonte, ver função abaixo.
  if (isCustomTimeframe(timeframe)) {
    return fetchCustomTimeframeCandles(symbol, timeframe, limit, maxCandlesOverride);
  }

  // 🔍 Detectar tipo de ativo
  const mapping = symbolMappingService.findMapping(symbol);
  const assetType = mapping?.type || detectAssetType(symbol);

  console.log(`[MarketService] 📊 Asset type detected: ${assetType} for ${symbol}`);

  // 🔀 ROTEAR PARA FONTE CORRETA
  if (assetType === 'crypto' && cryptoUsesBroker(symbol)) {
    // Sem cair pra Binance em falha: trocar de fonte no meio mistura duas séries ~US$ 25 distantes. O gráfico já tenta de novo.
    return fetchCandlesFromMetaAPI(symbol, timeframe, limit, maxCandlesOverride);
  } else if (assetType === 'crypto') {
    return fetchCandlesFromBinance(symbol, timeframe, limit, maxCandlesOverride);
  } else if (assetType === 'forex' || assetType === 'index' || assetType === 'commodity') {
    // Tentar MetaAPI primeiro, depois fallback
    const metaCandlesAttempt = await fetchCandlesFromMetaAPI(symbol, timeframe, limit, maxCandlesOverride);
    if (metaCandlesAttempt.length > 0) {
      return metaCandlesAttempt;
    }
    console.warn(`[MarketService] ⚠️ Sem candles reais para ${symbol} (MetaAPI indisponível)`);
    return [];
  } else {
    // Stock ou desconhecido: sem fonte real de candles
    console.warn(`[MarketService] ⚠️ ${symbol} asset type ${assetType} sem fonte de candles real`);
    return [];
  }
}

// 🔴 2026-09-06 (achado ao vivo, DOGUSD sem candles no Gráfico): cesta do
// LLM Brain (llm-active-brain/src/assetBasket.ts) usa nomes REAIS da
// corretora que não seguem nenhum padrão de substring óbvio (ex: DOGUSD,
// LNKUSD, ATMUSD, AVAUSD, XETUSD -- nenhum contém "DOGE"/"LINK"/"ATOM"/
// "AVAX"/"ETH"), então caíam no branch 'forex' abaixo (por conterem "USD")
// e eram roteados pra MetaAPI em vez de Binance -- MetaAPI não tinha
// candle-history pra esses símbolos, gráfico ficava "Não foi possível
// carregar os candles reais". Lista explícita evita depender de heurística
// de substring pra estes.
const KNOWN_CRYPTO_BROKER_TICKERS = new Set([
  'DOGUSD', 'DOTUSD', 'LNKUSD', 'UNIUSD', 'TRXUSD', 'ATMUSD', 'XLMUSD', 'FILUSD', 'AVAUSD', 'XETUSD',
]);

/**
 * 🔍 Detectar tipo de ativo pelo símbolo (fallback quando mapping não existe)
 */
function detectAssetType(symbol: string): 'crypto' | 'forex' | 'index' | 'commodity' | 'stock' {
  if (KNOWN_CRYPTO_BROKER_TICKERS.has(symbol)) {
    return 'crypto';
  }
  if (symbol.includes('BTC') || symbol.includes('ETH') || symbol.includes('USDT') ||
      symbol.includes('SOL') || symbol.includes('XRP') || symbol.includes('BNB')) {
    return 'crypto';
  }
  if (symbol.includes('USD') || symbol.includes('EUR') || symbol.includes('GBP') || 
      symbol.includes('JPY') || symbol.includes('CHF') || symbol.includes('AUD')) {
    return 'forex';
  }
  if (symbol.includes('US30') || symbol.includes('NAS') || symbol.includes('SPX') || symbol.includes('US500')) {
    return 'index';
  }
  if (symbol.includes('XAU') || symbol.includes('XAG') || symbol.includes('OIL')) {
    return 'commodity';
  }
  return 'stock';
}

/**
 * 🧩 Minutagem personalizada (ex: 15s, 10s, 7m): agrega barras REAIS da fonte.
 *  - cripto: barras de 1s da Binance (segundos) ou de 1m (minutos)
 *  - demais ativos (MetaAPI): só 1m existe como histórico -- minutos agregam 1m;
 *    segundos não têm histórico na corretora, então devolve [] (nunca inventa).
 * Buckets alinhados ao relógio UTC (múltiplos do próprio tamanho do candle).
 */
async function fetchCustomTimeframeCandles(symbol: string, timeframe: string, limit: number, maxCandlesOverride?: number): Promise<CandleData[]> {
  const targetMs = timeframeMs(timeframe);
  const isSeconds = timeframe.toLowerCase().endsWith('s');
  const baseTf = isSeconds ? '1s' : '1m';
  const baseMs = isSeconds ? 1_000 : 60_000;
  const factor = Math.round(targetMs / baseMs);
  const baseLimit = Math.max(1, limit) * factor;

  const mapping = symbolMappingService.findMapping(symbol);
  const assetType = mapping?.type || detectAssetType(symbol);

  let baseCandles: CandleData[] = [];
  if (assetType === 'crypto' && !isSeconds && cryptoUsesBroker(symbol)) {
    baseCandles = await fetchCandlesFromMetaAPI(symbol, '1m', baseLimit, baseLimit);
  } else if (assetType === 'crypto') {
    // Segundos: a corretora não tem esse histórico, segue Binance (diferença de preço conhecida).
    baseCandles = await fetchCandlesFromBinance(symbol, baseTf, baseLimit, baseLimit);
  } else if (isSeconds) {
    // Corretora sem histórico de segundos: monta a partir das cotações reais da plataforma (amostra de 2s).
    ensureSecondSampling(symbol);
    return aggregateSecondSamples(symbol, targetMs, limit);
  } else if (assetType === 'forex' || assetType === 'index' || assetType === 'commodity') {
    baseCandles = await fetchCandlesFromMetaAPI(symbol, '1m', baseLimit, baseLimit);
  } else {
    return [];
  }

  return aggregateCandles(baseCandles, targetMs).slice(-Math.max(1, limit));
}

/** Agrega barras (ordenadas ou não) em candles de `bucketMs`, alinhados ao relógio UTC. */
function aggregateCandles(bars: CandleData[], bucketMs: number): CandleData[] {
  const sorted = [...bars].sort((a, b) => a.timestamp - b.timestamp);
  const out: CandleData[] = [];
  let current: CandleData | null = null;
  for (const bar of sorted) {
    const key = Math.floor(bar.timestamp / bucketMs) * bucketMs;
    if (!current || current.timestamp !== key) {
      if (current) out.push(current);
      current = { timestamp: key, open: bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume };
    } else {
      current.high = Math.max(current.high, bar.high);
      current.low = Math.min(current.low, bar.low);
      current.close = bar.close;
      current.volume += bar.volume;
    }
  }
  if (current) out.push(current);
  return out;
}

/**
 * 📡 Buscar candles da Binance (crypto)
 */
async function fetchCandlesFromBinance(symbol: string, timeframe: string, limit: number, maxCandlesOverride?: number): Promise<CandleData[]> {
  // Mapear símbolos para formato Binance
  const symbolMap: Record<string, string> = {
    'BTCUSD': 'BTCUSDT',
    'BTCUSDT': 'BTCUSDT',
    'ETHUSD': 'ETHUSDT',
    'ETHUSDT': 'ETHUSDT',
    'XRPUSD': 'XRPUSDT',
    'BNBUSD': 'BNBUSDT',
    'SOLUSD': 'SOLUSDT',
    'ADAUSD': 'ADAUSDT',
    'DOGUSD': 'DOGEUSDT',
    // 🔴 2026-09-06: mesmo fix acima (KNOWN_CRYPTO_BROKER_TICKERS) -- sem
    // entrada aqui, o request pra Binance ia com o nome cru da corretora
    // (ex: "XETUSD"), que a Binance não reconhece (erro 400/símbolo
    // inexistente), mesmo já roteado corretamente pra 'crypto'.
    'DOTUSD': 'DOTUSDT',
    'LNKUSD': 'LINKUSDT',
    'UNIUSD': 'UNIUSDT',
    'TRXUSD': 'TRXUSDT',
    'ATMUSD': 'ATOMUSDT',
    'XLMUSD': 'XLMUSDT',
    'FILUSD': 'FILUSDT',
    'AVAUSD': 'AVAXUSDT',
    'XETUSD': 'ETHUSDT',
  };
  
  // Mapear timeframes para formato Binance
  const timeframeMap: Record<string, string> = {
    '1s': '1s', // só usado por minutagem personalizada em segundos (ver fetchCustomTimeframeCandles)
    '1m': '1m',
    '5m': '5m',
    '15m': '15m',
    '30m': '30m',
    '1H': '1h',
    '2H': '2h',
    '4H': '4h',
    '1D': '1d',
    '1W': '1w',
    '1M': '1M',
  };
  
  const binanceSymbol = symbolMap[symbol] || symbol;
  const binanceInterval = timeframeMap[timeframe] || '1h';

  const msPerCandle: Record<string, number> = {
    '1s': 1_000, '1m': 60_000, '5m': 5 * 60_000, '15m': 15 * 60_000, '30m': 30 * 60_000,
    '1h': 3_600_000, '2h': 2 * 3_600_000, '4h': 4 * 3_600_000,
    '1d': 86_400_000, '1w': 7 * 86_400_000, '1M': 30 * 86_400_000,
  };
  const intervalMs = msPerCandle[binanceInterval] || 3_600_000;
  const lookbackMs = resolveLookbackMs(intervalMs, limit, maxCandlesOverride);
  const endTime = Date.now();
  const startTime = endTime - lookbackMs;

  try {
    console.log(`[MarketService] 🔵 Fetching from BINANCE: ${binanceSymbol} ${binanceInterval} (histórico desde ${new Date(startTime).toISOString()})`);

    // Binance limita 1000 candles por chamada -- pagina pra trás em janelas de
    // 1000 barras até cobrir o lookback inteiro (mesma técnica já validada em
    // BacktestDataService.fetchFromBinance).
    const allCandles: CandleData[] = [];
    let cursor = startTime;
    let iterations = 0;
    const MAX_ITERATIONS = 60; // trava de segurança

    while (cursor < endTime && iterations < MAX_ITERATIONS) {
      iterations++;
      const chunkEnd = Math.min(cursor + 1000 * intervalMs, endTime);
      // 2026-10-23: pelo SERVIDOR (Edge Function /binance-klines), nao direto da Binance -- redes que bloqueiam
      // api.binance.com (DNS sinkhole/firewall) deixavam o grafico de cripto vazio.
      const response = await fetch(
        `${BINANCE_KLINES_URL}?symbol=${binanceSymbol}&interval=${binanceInterval}&startTime=${cursor}&endTime=${chunkEnd}&limit=1000`,
        { method: 'GET', headers: { 'Accept': 'application/json', Authorization: `Bearer ${publicAnonKey}` }, signal: AbortSignal.timeout(15000) }
      );

      if (!response.ok) {
        // Se já temos algum candle de uma página anterior, devolve o que já
        // temos em vez de descartar tudo por causa de uma página tardia.
        if (allCandles.length > 0) break;
        throw new Error(`Binance API error: ${response.status}`);
      }

      const data = await response.json();
      if (!Array.isArray(data) || data.length === 0) break;

      allCandles.push(...data.map((candle: any[]) => ({
        timestamp: candle[0],
        open: parseFloat(candle[1]),
        high: parseFloat(candle[2]),
        low: parseFloat(candle[3]),
        close: parseFloat(candle[4]),
        volume: parseFloat(candle[5]),
      })));

      cursor = chunkEnd;
      if (cursor < endTime) await new Promise(resolve => setTimeout(resolve, 150));
    }

    console.log(`[MarketService] ✅ Got ${allCandles.length} BINANCE candles for ${symbol} (${iterations} página(s))`);

    return allCandles;
  } catch (error) {
    console.error('[MarketService] ❌ Error fetching from Binance:', error);
    return [];
  }
}

// Timeframe do app -> timeframe aceito por /mt5-candles-history (compartilhado entre a busca ao vivo e a leitura de cache).
const MT5_TIMEFRAME_MAP: Record<string, string> = {
  '1m': '1m',
  '5m': '5m',
  '15m': '15m',
  '30m': '30m',
  '1H': '1H',
  '2H': '1H',
  '4H': '4H',
  '1D': '1D',
  '1W': '1W',
  '1M': '1D',
};

const MS_PER_CANDLE: Record<string, number> = {
  '1m': 60_000, '5m': 5 * 60_000, '15m': 15 * 60_000, '30m': 30 * 60_000,
  '1H': 3_600_000, '4H': 4 * 3_600_000, '1D': 86_400_000, '1W': 7 * 86_400_000,
};

/**
 * 🗄️ 2026-10-22 (Cleber: "EURUSD demora demais pra abrir o gráfico"): lê só o CACHE de candles fechados
 * (`ohlcv_data`) direto do Supabase, sem passar pela Edge Function nem pela MetaAPI. Serve pra 1ª pintura do
 * gráfico enquanto a busca ao vivo (`fetchCandles`) roda em paralelo — com a MetaAPI fora do ar (504) a busca ao
 * vivo leva 30s+, o cache responde em ~0,3s.
 *
 * Por que direto do navegador e não via `cacheOnly` da rota `/mt5-candles-history`: medido ao vivo em 22/10, a
 * versão publicada da função `server` ignora `cacheOnly` e vai à MetaAPI mesmo assim (símbolo inexistente +
 * `cacheOnly:true` devolveu METAAPI_ERROR após 42s). A tabela tem RLS com SELECT liberado a `authenticated`.
 *
 * Só dado real já gravado: devolve `[]` (nunca inventa) se não há sessão, se é cripto (Binance, rápido), se o
 * cache está esparso (< 20 barras) ou em qualquer falha/timeout. O cache NÃO tem a barra em formação nem as barras
 * ainda não gravadas — quem chama deve deixar a busca ao vivo corrigir isso depois.
 */
export async function fetchCandlesCacheOnly(symbol: string, timeframe: string, maxCandles: number): Promise<CandleData[]> {
  // Minutagem personalizada não tem cache de ohlcv_data (é agregada na hora) -- sem 1ª pintura rápida.
  if (isCustomTimeframe(timeframe)) return [];
  try {
    const mapping = symbolMappingService.findMapping(symbol);
    const assetType = mapping?.type || detectAssetType(symbol);
    const brokerCrypto = assetType === 'crypto' && cryptoUsesBroker(symbol);
    if (!brokerCrypto && assetType !== 'forex' && assetType !== 'index' && assetType !== 'commodity') return [];

    const mt5Symbol = brokerCrypto ? cryptoBrokerSymbol(symbol) : (mapping?.infinox || symbol);
    const mt5Timeframe = MT5_TIMEFRAME_MAP[timeframe] || '1H';
    const intervalMs = MS_PER_CANDLE[mt5Timeframe] || 3_600_000;

    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) return [];

    // Janela com folga (x2) pra cobrir fins de semana/feriados sem varrer anos de histórico.
    const wanted = Math.max(1, Math.min(maxCandles, 1000));
    const startIso = new Date(Date.now() - wanted * intervalMs * 2).toISOString();
    const { data, error } = await supabase
      .from('ohlcv_data')
      .select('timestamp, open, high, low, close, volume')
      .eq('asset_symbol', mt5Symbol)
      .eq('timeframe', mt5Timeframe.toLowerCase())
      .gte('timestamp', startIso)
      .order('timestamp', { ascending: false })
      .limit(wanted)
      .abortSignal(AbortSignal.timeout(6_000));
    if (error || !Array.isArray(data)) return [];

    // O cache só deveria ter barras FECHADAS; descarta qualquer uma que ainda esteja em formação.
    const lastClosedBarStart = Math.floor(Date.now() / intervalMs) * intervalMs - intervalMs;
    const candles: CandleData[] = data
      .map((c: any) => ({
        timestamp: new Date(c.timestamp).getTime(),
        open: Number(c.open),
        high: Number(c.high),
        low: Number(c.low),
        close: Number(c.close),
        volume: Number(c.volume) || 0,
      }))
      .filter((c) => Number.isFinite(c.timestamp) && c.timestamp <= lastClosedBarStart && c.open > 0 && c.high > 0 && c.low > 0 && c.close > 0)
      .sort((a, b) => a.timestamp - b.timestamp);

    if (candles.length < 20) return [];

    // 🐛 FIX 2026-11-05 (Cleber: "o sinal do gráfico do S&P 500 está vindo errado"): o cache do SPX500 15m parou
    // de ser gravado em 27/10 19:45Z e mesmo assim vencia a corrida da 1ª pintura — o gráfico mostrava velas de
    // 9 dias atrás (~7.700) e as barras ao vivo de hoje (~7.609) coladas na ponta, com um buraco no meio. Cache só
    // serve se estiver em dia: mesma regra da busca ao vivo (até 3 barras de atraso), com folga de fim de semana
    // (sábado, domingo e segunda até 02:00Z aceitam até 3,5 dias, pra cobrir o fechamento de sexta).
    const lastTs = candles[candles.length - 1].timestamp;
    // 🐛 FIX 2026-11-05 (Cleber: "o gráfico do S&P 500 não está aparecendo"): às 22:41Z (pausa diária do CFD) a
    // última vela de 15m era de 21:45Z (56min) e o limite de 3 barras descartava tudo — gráfico em branco.
    // Com o mercado FECHADO não existe vela nova: o limite de 3 barras só vale com o mercado aberto; fechado,
    // aceita até 4 dias (cobre fim de semana e feriado prolongado). Cache de semanas atrás continua barrado.
    const marketOpenNow = isMarketOpen(symbol).isOpen;
    // Mesmo "aberto" tem pausa diária do CFD (~1h): piso de 2h pra não esconder o gráfico nela.
    const maxAgeMs = marketOpenNow ? Math.max(intervalMs * 3, 2 * 3_600_000) : 4 * 86_400_000;
    if (Date.now() - lastTs > maxAgeMs) {
      console.warn(`[MarketService] ⚠️ Cache ohlcv_data de ${mt5Symbol} ${mt5Timeframe} desatualizado (última barra ${new Date(lastTs).toISOString()}) — ignorado, esperando a busca ao vivo.`);
      return [];
    }
    console.log(`[MarketService] 🗄️ Cache ohlcv_data: ${candles.length} candles de ${mt5Symbol} ${mt5Timeframe} (última barra ${new Date(candles[candles.length - 1].timestamp).toISOString()})`);
    return candles;
  } catch (err) {
    console.warn('[MarketService] ⚠️ Leitura de cache de candles falhou (segue só com a busca ao vivo):', err);
    return [];
  }
}

/**
 * 📡 Buscar candles do MetaAPI (forex, índices, commodities)
 *
 * Usa /mt5-candles-history (a mesma rota já usada pelo Backtest/Replay) em vez
 * da antiga /mt5-candles — aquela cai silenciosamente em candles SIMULADOS
 * (preço-base desatualizado) em qualquer falha, o que fazia o corpo do gráfico
 * mostrar um histórico falso mesmo quando o preço atual no topo (via
 * DataSourceRouter/mt5-prices) era real — os dois nunca combinavam.
 * /mt5-candles-history nunca mente: se não tiver dado real, retorna erro
 * explícito e aqui tratamos como "sem candles" (fallback local assume por
 * cima, mas pelo menos não finge ser real).
 */
async function fetchCandlesFromMetaAPI(symbol: string, timeframe: string, limit: number, maxCandlesOverride?: number): Promise<CandleData[]> {
  try {
    // Mapear timeframe pro formato aceito por /mt5-candles-history
    const mt5Timeframe = MT5_TIMEFRAME_MAP[timeframe] || '1H';
    const msPerCandle = MS_PER_CANDLE;

    // Obter símbolo mapeado para MetaAPI (Infinox)
    const mapping = symbolMappingService.findMapping(symbol);
    const mt5Symbol = cryptoUsesBroker(symbol) ? cryptoBrokerSymbol(symbol) : (mapping?.infinox || symbol);

    // 🎯 Pede uma janela de no mínimo 5 anos (teto de MAX_CANDLES pra
    // timeframes finos) -- o backend (/mt5-candles-history) já pagina sozinho
    // em blocos de 1000 candles até cobrir o intervalo pedido, então só
    // precisamos alargar startTime/endTime, sem chunking aqui no cliente.
    const lookbackMs = resolveLookbackMs(msPerCandle[mt5Timeframe] || 3_600_000, limit, maxCandlesOverride);
    const endTime = new Date();
    const startTime = new Date(endTime.getTime() - lookbackMs);

    console.log(`[MarketService] 🟢 Fetching from METAAPI HISTORY: ${mt5Symbol} ${mt5Timeframe}`);

    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;

    // ⏱️ Timeout de 15s: sem isso, se o backend travar (ex: rate-limit 429/504
    // da conta MetaAPI compartilhada da plataforma -- risco conhecido, ver
    // CLAUDE.md), o fetch fica preso sem limite e o gráfico nunca sai de
    // "carregando". Falha explícita e rápida é melhor que travar a UI.
    const response = await fetch(MT5_CANDLES_HISTORY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${accessToken || publicAnonKey}`,
      },
      body: JSON.stringify({
        symbol: mt5Symbol,
        timeframe: mt5Timeframe,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
      }),
      // 2026-10-14: 15s -> 30s. Medido ao vivo (NAS100 5m): a MetaAPI levou 5,7 a 14,4s por
      // chamada; com 15s o gráfico caía no timeout de vez em quando e ficava no spinner.
      signal: AbortSignal.timeout(30_000),
    });

    const result = await response.json();

    if (!response.ok || !result.success || !Array.isArray(result.candles) || result.candles.length === 0) {
      console.warn(`[MarketService] ⚠️ /mt5-candles-history sem dado real para ${mt5Symbol}:`, result?.message || result?.error);
      return [];
    }

    // 🐛 FIX 2026-09-08 (cronômetro do timeframe travado em 00:00 pro CHINA50):
    // o backend já detecta rate-limit persistente (HTTP 429 na paginação da
    // MetaAPI, confirmado ao vivo no log) e sinaliza `stale: true` explicitamente
    // na resposta
    // (ver `index.ts`, rota /mt5-candles-history), mas esse campo nunca era
    // lido aqui — só a heurística de idade abaixo. Como o cache devolvido
    // sob rate-limit ainda podia cair dentro da janela "recente o
    // suficiente" daquela heurística, o cliente aceitava o mesmo candle
    // congelado a cada refresh de 30s: a âncora do cronômetro
    // (`lastRealCandleTimestampRef`) nunca avançava e o contador travava em
    // 00:00 pra sempre, mesmo com o backend já sabendo que aquele dado
    // estava obsoleto. Tratar `stale: true` igual a "sem candle real" —
    // mesma disciplina de nunca fabricar/aceitar dado velho como atual.
    if (result.stale === true) {
      console.warn(`[MarketService] ⚠️ /mt5-candles-history devolveu stale:true para ${mt5Symbol} (rate-limit persistente na MetaAPI) — tratando como sem dado real.`);
      return [];
    }

    const candles: CandleData[] = result.candles.map((c: any) => ({
      timestamp: c.timestamp,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume || 0,
    }));

    // 🐛 FIX (bug real: "candles desconjuntados do preço atual"): quando a
    // busca AO VIVO no /mt5-candles-history falha (conta MetaAPI
    // compartilhada saturada, ver CLAUDE.md "Risco crônico conhecido"), o
    // backend cai pro fail-open documentado e devolve só o CACHE
    // (`ohlcv_data`) com `success: true` — sem sinalizar que aquilo é
    // histórico velho. O cliente então desenhava esses candles antigos como
    // se fossem o histórico atual, enquanto a linha de "último preço"
    // (nativa da klinecharts, calculada a partir do MESMO último candle)
    // ficava presa num valor/posição de semanas atrás — visualmente
    // "flutuando" longe de onde os candles real deveriam estar, e sem
    // nenhuma barra desenhada entre o cache antigo e agora. Em vez de
    // exibir dado velho como se fosse atual (mesma disciplina de "nunca
    // fabricar dado" do projeto), trata como falha explícita quando o
    // último candle está mais velho que o admissível pro timeframe.
    const lastCandle = candles[candles.length - 1];
    // Mercado fechado (pausa diária, fim de semana, feriado): não há vela nova — ver fix de 2026-11-05 em fetchCandlesCacheOnly.
    const staleThresholdMs = isMarketOpen(symbol).isOpen ? Math.max((msPerCandle[mt5Timeframe] || 3_600_000) * 3, 2 * 3_600_000) : 4 * 86_400_000;
    const candleAgeMs = Date.now() - lastCandle.timestamp;
    if (candleAgeMs > staleThresholdMs) {
      console.warn(
        `[MarketService] ⚠️ Candles de ${mt5Symbol}/${mt5Timeframe} desatualizados ` +
        `(último candle de ${new Date(lastCandle.timestamp).toISOString()}, ` +
        `${Math.round(candleAgeMs / 60_000)}min atrás) — provável fail-open do cache ` +
        `no /mt5-candles-history (busca ao vivo falhou). Tratando como sem dado real ` +
        `em vez de exibir histórico velho desconectado do preço atual.`
      );
      return [];
    }

    console.log(`[MarketService] ✅ Got ${candles.length} METAAPI candles REAIS para ${symbol}`);

    return candles;
  } catch (error) {
    console.error('[MarketService] ❌ Error fetching from MetaAPI history:', error);
    return [];
  }
}

/**
 * 🌐 FETCH QUOTE - DADOS REAIS
 */
export async function fetchQuote(symbol: string): Promise<MarketQuote> {
  console.log(`[MarketService] 🌐 Fetching REAL quote for ${symbol}...`);
  
  // Mapear símbolos para formato Binance
  const symbolMap: Record<string, string> = {
    'BTCUSD': 'BTCUSDT',
    'BTCUSDT': 'BTCUSDT',
    'ETHUSD': 'ETHUSDT',
    'ETHUSDT': 'ETHUSDT',
  };
  
  const binanceSymbol = symbolMap[symbol];
  
  if (!binanceSymbol) {
    // Fallback para forex/índices
    console.warn(`[MarketService] ⚠️ ${symbol} não é crypto, usando fallback`);
    const basePrices: Record<string, number> = {
      'EURUSD': 1.0415, 
      'GBPUSD': 1.2245,
      'USDJPY': 156.24, 
      'XAUUSD': 2678, 
      'US500': 5932, 
      'NAS100': 21345,
    };
    
    const basePrice = basePrices[symbol] || 100;
    const spread = basePrice * 0.0001; // 0.01% spread
    
    return {
      symbol,
      bid: basePrice,
      ask: basePrice + spread,
      timestamp: Date.now()
    };
  }
  
  try {
    const response = await fetch(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${binanceSymbol}`,
      { 
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    );
    
    if (!response.ok) {
      throw new Error(`Binance API error: ${response.status}`);
    }
    
    const data = await response.json();
    
    const price = parseFloat(data.lastPrice);
    const spread = price * 0.0001; // 0.01% spread
    
    console.log(`[MarketService] ✅ Got REAL quote for ${symbol}: $${price.toFixed(2)}`);
    
    return {
      symbol,
      bid: price,
      ask: price + spread,
      timestamp: Date.now()
    };
  } catch (error) {
    console.error('[MarketService] ❌ Error fetching quote:', error);
    
    // Fallback
    return {
      symbol,
      bid: 100,
      ask: 100.01,
      timestamp: Date.now()
    };
  }
}

/**
 * 🌐 CALCULATE DAILY CHANGE - Usando dados reais da Binance
 */
export async function calculateDailyChange(symbol: string): Promise<{ change: number; changePercent: number } | null> {
  console.log(`[MarketService] 🌐 Calculating daily change for ${symbol}...`);
  
  const symbolMap: Record<string, string> = {
    'BTCUSD': 'BTCUSDT',
    'BTCUSDT': 'BTCUSDT',
    'ETHUSD': 'ETHUSDT',
    'ETHUSDT': 'ETHUSDT',
  };
  
  const binanceSymbol = symbolMap[symbol];
  
  if (!binanceSymbol) {
    return null;
  }
  
  try {
    const response = await fetch(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${binanceSymbol}`,
      { 
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      }
    );
    
    if (!response.ok) {
      throw new Error(`Binance API error: ${response.status}`);
    }
    
    const data = await response.json();
    
    const change = parseFloat(data.priceChange);
    const changePercent = parseFloat(data.priceChangePercent);
    
    console.log(`[MarketService] ✅ Daily change for ${symbol}: ${changePercent > 0 ? '+' : ''}${changePercent.toFixed(2)}%`);
    
    return { change, changePercent };
  } catch (error) {
    console.error('[MarketService] ❌ Error calculating daily change:', error);
    return null;
  }
}