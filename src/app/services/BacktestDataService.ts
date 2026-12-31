/**
 * 🔄 BACKTEST DATA SERVICE
 *
 * Busca dados históricos REAIS de candles para Backtest e Replay de Mercado,
 * cobrindo o catálogo inteiro de ativos (não só BTCUSDT como antes):
 * - Cripto listada na Binance: klines direto da API pública da Binance.
 * - Forex/índices/commodities/ações: rota /mt5-candles-history (MetaAPI, conta
 *   de plataforma), que pagina o intervalo pedido e NUNCA cai em dado sintético
 *   silencioso — erro explícito quando não há fonte real disponível.
 *
 * Ativos sem fonte real mapeável (não estão na Binance nem são oferecidos pela
 * corretora via MetaAPI) devem ser marcados como indisponíveis pela UI, nunca
 * preenchidos com dado fake.
 */
import { supabase } from '@/lib/supabaseClient';
// Caminho relativo de propósito: o path absoluto '/utils/...' só resolve no Vite,
// deixando o type-check cego para este módulo (que é caminho crítico do motor).
import { projectId, publicAnonKey } from '../../../utils/supabase/info.tsx';
import { getBrokerSymbol } from '@/app/config/brokerRegistry';
import { readCandleWindow, writeCandleWindow } from './candleCache';

export interface CandleData {
  time: number; // timestamp em ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface HistoricalDataResponse {
  candles: CandleData[];
  startTime: number;
  endTime: number;
  totalCandles: number;
  source: 'binance' | 'metaapi';
}

export type Timeframe = '1m' | '5m' | '15m' | '30m' | '1h' | '4h' | '1d';

/** `info` só vem do histórico pedido em partes ao servidor. */
export type FetchProgress = (
  downloaded: number,
  fraction: number,
  info?: { part: number; parts: number; candles: CandleData[] }
) => void;

export class BacktestDataUnavailableError extends Error {
  constructor(public symbol: string, message: string) {
    super(message);
    this.name = 'BacktestDataUnavailableError';
  }
}

// Prefixos/códigos do catálogo (AssetUniverse.tsx) que não batem 1:1 com o
// código base usado pela Binance — mapeamento manual dos casos conhecidos.
// 🔒 2026-08-05: `XBNUSD: 'BTC'` estava ERRADO. XBN é o contrato de **Binance
// Coin** da Infinox (ver assetDatabase.ts:158 e brokerRegistry.ts:192, ambos
// confirmados via /mt5-prices em 2026-07-16, preço ~US$576 vs ~US$64k do BTC) —
// o mapa mandava o backtest de XBNUSD baixar candles de BTCUSDT. Foi isso, e não
// "XBNUSD é duplicata de BTCUSD", que fez as duas séries saírem idênticas na
// medição de taxa base de 2026-08-05; as 15 combinações de XBNUSD daquela tabela
// mediram Bitcoin com o rótulo errado. Mesma família: XET = Ethereum,
// XLC = Litecoin. A chave `XETLC` não correspondia a símbolo nenhum do catálogo
// (o par cruzado da Infinox é `XETXLC`, e não é cotado em USD) — removida.
const CRYPTO_CATALOG_TO_BINANCE_BASE: Record<string, string> = {
  XBNUSD: 'BNB', BTCUSD: 'BTC',
  XETUSD: 'ETH', XETEUR: 'ETH',
  XLCUSD: 'LTC',
  ETCUSD: 'ETC',
};

// Consulta um símbolo por vez (a lista completa da Binance pesa ~18 MB). Só guarda
// resposta definitiva: uma falha de rede não pode desviar a cripto para o servidor
// pelo resto da sessão.
const binanceListedCache = new Map<string, boolean>();
async function isListedOnBinance(ticker: string): Promise<boolean> {
  const cached = binanceListedCache.get(ticker);
  if (cached !== undefined) return cached;
  try {
    const res = await fetch(`https://api.binance.com/api/v3/exchangeInfo?symbol=${encodeURIComponent(ticker)}`, { signal: AbortSignal.timeout(20_000) });
    // 400 = a Binance não tem esse par.
    if (res.ok || res.status === 400) {
      binanceListedCache.set(ticker, res.ok);
      return res.ok;
    }
    console.warn(`[BACKTEST_DATA] ⚠️ Binance HTTP ${res.status} ao consultar ${ticker}`);
  } catch (error) {
    console.warn(`[BACKTEST_DATA] ⚠️ Falha ao consultar ${ticker} na Binance`, error);
  }
  return false;
}

/** Resolve o ticker da Binance para um símbolo do catálogo, ou null se não houver correspondência real. */
export async function resolveBinanceTicker(catalogSymbol: string): Promise<string | null> {
  // ✅ 2026-07-17: o símbolo já pode chegar no formato nativo da Binance
  // (ex: 'BTCUSDT' — é o default de `TradingContext.selectedAsset`, distinto
  // do símbolo de catálogo/corretora 'BTCUSD'). `catalogSymbol.endsWith('USD')`
  // é FALSO pra 'BTCUSDT' (termina em "USDT", não "USD") — sem este check, o
  // símbolo nunca resolvia via Binance e caía direto (e incorretamente) na
  // MetaAPI, que não conhece sufixo USDT.
  if (catalogSymbol.endsWith('USDT') && await isListedOnBinance(catalogSymbol)) {
    return catalogSymbol;
  }

  const mapped = CRYPTO_CATALOG_TO_BINANCE_BASE[catalogSymbol];
  const base = mapped ?? (catalogSymbol.endsWith('USD') ? catalogSymbol.slice(0, -3) : null);
  if (!base) return null;

  const candidate = `${base}USDT`;
  return await isListedOnBinance(candidate) ? candidate : null;
}

/**
 * Traduz o símbolo unificado do catálogo pro nome real que a corretora
 * (MetaAPI/Infinox) reconhece, antes de pedir candle histórico.
 *
 * ✅ 2026-07-17: esta função só removia o sufixo "USDT" (notação de exchange
 * cripto) — nunca aplicava o mapeamento real de nome de corretora que já
 * existe em `brokerRegistry.ts` (ex: WHEUSD -> 'Wheat', JP225 -> 'JPN225').
 * Isso fazia o motor de Score (que busca candle histórico via esta rota)
 * mandar o nome unificado cru pra MetaAPI — que respondia
 * "Symbol WHEUSD does not exist" — mesmo com o PREÇO ao vivo do mesmo ativo
 * funcionando normalmente (RealMarketDataService já aplica esse mapeamento
 * corretamente pro preço). Preço certo + Score "sem dados" era o sintoma.
 */
function normalizeForBroker(catalogSymbol: string): string {
  const withoutUsdt = catalogSymbol.endsWith('USDT') ? catalogSymbol.slice(0, -1) : catalogSymbol;
  return getBrokerSymbol(withoutUsdt, 'infinox');
}

class BacktestDataService {
  private cache: Map<string, CandleData[]> = new Map();
  private binanceBaseUrl = 'https://api.binance.com/api/v3';

  private getIntervalFromTimeframe(timeframe: Timeframe): string {
    const map: Record<Timeframe, string> = {
      '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '4h': '4h', '1d': '1d',
    };
    return map[timeframe];
  }

  private cacheKey(symbol: string, timeframe: Timeframe, startDate: Date, endDate: Date): string {
    return `${symbol}_${timeframe}_${startDate.getTime()}_${endDate.getTime()}`;
  }

  /**
   * Busca dados históricos reais para qualquer símbolo do catálogo.
   * Lança `BacktestDataUnavailableError` se não houver fonte real disponível
   * — nunca retorna dado sintético disfarçado de real.
   */
  async fetchHistoricalData(
    catalogSymbol: string,
    startDate: Date,
    endDate: Date,
    timeframe: Timeframe = '1h',
    onProgress?: FetchProgress
  ): Promise<HistoricalDataResponse> {
    const cacheKey = this.cacheKey(catalogSymbol, timeframe, startDate, endDate);
    if (this.cache.has(cacheKey)) {
      const candles = this.cache.get(cacheKey)!;
      return {
        candles,
        startTime: candles[0].time,
        endTime: candles[candles.length - 1].time,
        totalCandles: candles.length,
        source: 'binance',
      };
    }

    const binanceTicker = await resolveBinanceTicker(catalogSymbol);
    let result: HistoricalDataResponse;

    if (binanceTicker) {
      try {
        result = await this.fetchFromBinance(binanceTicker, startDate, endDate, timeframe, onProgress);
      } catch (binanceError) {
        // ✅ 2026-07-17: chamada direta à Binance a partir do NAVEGADOR do
        // usuário pode falhar (CORS/bloqueio geográfico 451, já documentado
        // repetidamente neste projeto pra outros serviços de cripto) mesmo
        // quando o servidor consegue — antes isso derrubava o Score inteiro
        // pra sempre. Cai pra MetaAPI (via broker de plataforma) como
        // segunda fonte real, em vez de desistir.
        console.warn(`[BACKTEST_DATA] ⚠️ Binance falhou pra ${binanceTicker}, tentando MetaAPI:`, binanceError);
        result = await this.fetchFromMetaApiHistory(normalizeForBroker(catalogSymbol), startDate, endDate, timeframe, onProgress);
      }
    } else {
      result = await this.fetchFromMetaApiHistory(normalizeForBroker(catalogSymbol), startDate, endDate, timeframe, onProgress);
    }

    this.cache.set(cacheKey, result.candles);
    return result;
  }

  private async fetchFromBinance(
    binanceTicker: string,
    startDate: Date,
    endDate: Date,
    timeframe: Timeframe,
    onProgress?: FetchProgress
  ): Promise<HistoricalDataResponse> {
    const interval = this.getIntervalFromTimeframe(timeframe);
    const msPerCandle: Record<Timeframe, number> = {
      '1m': 60_000, '5m': 5 * 60_000, '15m': 15 * 60_000, '30m': 30 * 60_000, '1h': 3_600_000, '4h': 4 * 3_600_000, '1d': 86_400_000,
    };
    const chunkMs = 1000 * msPerCandle[timeframe];

    const allCandles: CandleData[] = [];
    let currentStart = startDate.getTime();
    const finalEnd = endDate.getTime();

    while (currentStart < finalEnd) {
      const currentEnd = Math.min(currentStart + chunkMs, finalEnd);
      const url = `${this.binanceBaseUrl}/klines?symbol=${binanceTicker}&interval=${interval}&startTime=${currentStart}&endTime=${currentEnd}&limit=1000`;
      const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
      if (!response.ok) {
        throw new BacktestDataUnavailableError(binanceTicker, `Binance API HTTP ${response.status}`);
      }
      const rawData: any[] = await response.json();
      allCandles.push(...rawData.map((item: any) => ({
        time: item[0],
        open: parseFloat(item[1]),
        high: parseFloat(item[2]),
        low: parseFloat(item[3]),
        close: parseFloat(item[4]),
        volume: parseFloat(item[5]),
      })));
      currentStart = currentEnd;
      onProgress?.(allCandles.length, (currentStart - startDate.getTime()) / (finalEnd - startDate.getTime()));
      if (finalEnd - currentStart > 0) await new Promise(resolve => setTimeout(resolve, 150));
    }

    if (allCandles.length === 0) {
      throw new BacktestDataUnavailableError(binanceTicker, 'Binance retornou 0 candles para o intervalo pedido');
    }

    return {
      candles: allCandles,
      startTime: allCandles[0].time,
      endTime: allCandles[allCandles.length - 1].time,
      totalCandles: allCandles.length,
      source: 'binance',
    };
  }

  // ✅ 2026-07-28: a conta MetaAPI de plataforma é COMPARTILHADA entre todos os
  // usuários (risco crônico já documentado no CLAUDE.md) — sob carga ela
  // responde 504 (gateway timeout) ou 429 (rate limit), erros TRANSITÓRIOS que
  // antes viravam "indisponível" na primeira tentativa, mesmo quando a conta
  // se recupera em segundos. Retry com backoff aqui ataca a causa raiz (conta
  // sobrecarregada, não falta real de dado) em vez de mascarar com uma fonte
  // de dado paga nova — continua 100% honesto: se as tentativas se esgotarem,
  // o erro real de cada uma é propagado, nunca inventa candle.
  private static readonly METAAPI_RETRY_DELAYS_MS = [800, 2000]; // 2 retries: ~0.8s, depois ~2s
  private static isTransientMetaApiError(status: number): boolean {
    return status === 504 || status === 429 || status === 502 || status === 503 || status === 546;
  }

  // O servidor não aguenta um período longo num pedido só (HTTP 546, "not having
  // enough compute resources"): o histórico é pedido em partes de até ~2.880 candles,
  // uma de cada vez porque a conta MetaAPI é compartilhada.
  private async fetchFromMetaApiHistory(
    catalogSymbol: string,
    startDate: Date,
    endDate: Date,
    timeframe: Timeframe,
    onProgress?: FetchProgress
  ): Promise<HistoricalDataResponse> {
    const minutes: Record<Timeframe, number> = { '1m': 1, '5m': 5, '15m': 15, '30m': 30, '1h': 60, '4h': 240, '1d': 1440 };
    const windowMs = 2880 * minutes[timeframe] * 60_000;
    const start = startDate.getTime();
    const end = endDate.getTime();
    const byTime = new Map<number, CandleData>();

    // Do mais recente para o mais antigo: a corretora só guarda tempo gráfico curto
    // por algumas semanas, então ao acabar o histórico usa o que existe.
    // Os blocos seguem uma grade fixa no tempo para o cache valer em outros dias.
    const lastBlock = Math.floor((end - 1) / windowMs);
    const blocks: number[] = [];
    for (let k = lastBlock; k >= Math.floor(start / windowMs); k--) blocks.push(k);

    const parts = blocks.length;
    let done = 0;
    let emptyInARow = 0;
    let stop = false;
    const sorted = () => [...byTime.values()].sort((a, b) => a.time - b.time);

    onProgress?.(0, 0, { part: 1, parts, candles: [] });
    // 2 por vez e não mais: a conta MetaAPI é a mesma dos preços ao vivo e da IA.
    for (let i = 0; i < blocks.length && !stop; i += 2) {
      const results = await Promise.allSettled(
        blocks.slice(i, i + 2).map(k => this.loadBlock(catalogSymbol, k * windowMs, windowMs, timeframe))
      );
      for (const result of results) {
        if (result.status === 'rejected') {
          // Com dado suficiente já baixado, segue com ele (a tela mostra o período coberto).
          if (byTime.size < 70) throw result.reason;
          console.warn('[BACKTEST_DATA] ⚠️ Histórico interrompido', result.reason);
          stop = true;
          break;
        }
        let inRange = 0;
        for (const candle of result.value) {
          if (candle.time >= start && candle.time <= end) {
            byTime.set(candle.time, candle);
            inRange++;
          }
        }
        emptyInARow = inRange === 0 ? emptyInARow + 1 : 0;
        done++;
        if (emptyInARow >= 3) {
          stop = true;
          break;
        }
      }
      onProgress?.(byTime.size, done / parts, { part: Math.min(done + 1, parts), parts, candles: sorted() });
    }

    const candles = sorted();
    if (candles.length === 0) {
      throw new BacktestDataUnavailableError(catalogSymbol, `MetaAPI retornou 0 candles para ${catalogSymbol} (${timeframe})`);
    }
    return {
      candles,
      startTime: candles[0].time,
      endTime: candles[candles.length - 1].time,
      totalCandles: candles.length,
      source: 'metaapi',
    };
  }

  /** Bloco da grade: do navegador se já foi baixado, senão do servidor. */
  private async loadBlock(catalogSymbol: string, from: number, windowMs: number, timeframe: Timeframe): Promise<CandleData[]> {
    const to = from + windowMs;
    // Só guarda bloco encerrado há mais de 1h; o que ainda está formando é sempre baixado.
    const closed = to < Date.now() - 3_600_000;
    const key = `${catalogSymbol}|${timeframe}|${from}`;
    if (closed) {
      const cached = await readCandleWindow(key);
      if (cached) return cached;
    }
    const candles = await this.fetchMetaApiWindow(catalogSymbol, new Date(from), new Date(Math.min(to, Date.now())), timeframe);
    // Vazio não é guardado: pode ter sido falha passageira.
    if (closed && candles.length > 0) await writeCandleWindow(key, candles);
    return candles;
  }

  /** Um pedido ao servidor. Lista vazia é válida (fim de semana, feriado). */
  private async fetchMetaApiWindow(
    catalogSymbol: string,
    startDate: Date,
    endDate: Date,
    timeframe: Timeframe
  ): Promise<CandleData[]> {
    const timeframeMap: Record<Timeframe, string> = {
      '1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1d': '1D',
    };

    // getSession() pode ficar pendurado (trava entre abas do supabase-js). Candle histórico
    // é aceito com a chave pública, então não vale segurar o backtest por causa disso.
    const accessToken = await Promise.race([
      supabase.auth.getSession().then(r => r.data.session?.access_token),
      new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 3000)),
    ]).catch(() => undefined);

    const attempts = BacktestDataService.METAAPI_RETRY_DELAYS_MS.length + 1; // 1 tentativa original + N retries
    let lastError: BacktestDataUnavailableError | null = null;

    for (let attempt = 0; attempt < attempts; attempt++) {
      if (attempt > 0) {
        const delay = BacktestDataService.METAAPI_RETRY_DELAYS_MS[attempt - 1];
        console.warn(`[BACKTEST_DATA] ⏳ MetaAPI instável pra ${catalogSymbol} (tentativa ${attempt + 1}/${attempts} em ${delay}ms) — conta compartilhada sob carga, não é falta de dado.`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }

      // ✅ 2026-07-17: `import.meta.env.VITE_SUPABASE_URL` nunca foi configurada
      // neste projeto (nenhum outro arquivo usa essa env var — todos derivam de
      // `projectId` em utils/supabase/info.ts) — em produção resolvia pra
      // `undefined`, virando a URL literal ".../undefined/functions/v1/..." e
      // batendo HTTP 405 sempre. Também faltava o header `apikey`, exigido pelo
      // CORS da Edge Function (mesmo fix já aplicado nas outras rotas do app).
      let response: Response;
      try {
      response = await fetch(`https://${projectId}.supabase.co/functions/v1/server/mt5-candles-history`, {
        method: 'POST',
        signal: AbortSignal.timeout(90_000),
        headers: {
          'Content-Type': 'application/json',
          'apikey': publicAnonKey,
          Authorization: `Bearer ${accessToken || publicAnonKey}`,
        },
        body: JSON.stringify({
          symbol: catalogSymbol,
          timeframe: timeframeMap[timeframe],
          startTime: startDate.toISOString(),
          endTime: endDate.toISOString(),
        }),
      });
      } catch (error: any) {
        lastError = new BacktestDataUnavailableError(catalogSymbol, `Servidor de candles não respondeu: ${error?.message || error}`);
        continue;
      }

      // ✅ 2026-07-17: resposta não-JSON (ex: erro HTML/vazio de rede, ou 401 sem
      // corpo) fazia `.json()` lançar `SyntaxError: Unexpected end of JSON input`
      // — um erro genérico que escondia a causa real. Lê como texto primeiro e
      // tenta parsear, com mensagem explícita se falhar.
      const rawText = await response.text();
      let data: any;
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        lastError = new BacktestDataUnavailableError(
          catalogSymbol,
          `Resposta inválida do servidor de candles (HTTP ${response.status})`
        );
        if (BacktestDataService.isTransientMetaApiError(response.status) && attempt < attempts - 1) continue;
        throw lastError;
      }

      // 404 = a corretora não tem histórico nessa janela. Não é falha: quem decide é o laço.
      if (response.status === 404) return [];

      if (!response.ok || !data.success) {
        lastError = new BacktestDataUnavailableError(
          catalogSymbol,
          data?.message || `Sem dado histórico real disponível para ${catalogSymbol}`
        );
        if (BacktestDataService.isTransientMetaApiError(response.status) && attempt < attempts - 1) continue;
        throw lastError;
      }

      const candles: CandleData[] = data.candles.map((c: any) => ({
        time: c.timestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        volume: c.volume,
      }));

      // Vazio é confirmado uma vez; o total vazio vira erro explícito em fetchFromMetaApiHistory.
      if (candles.length === 0 && attempt === 0) continue;

      return candles;
    }

    // Chega aqui quando todas as tentativas falharam por rede ou limite de espera.
    throw lastError || new BacktestDataUnavailableError(catalogSymbol, 'Falha desconhecida ao buscar candles reais.');
  }

  /** Checa (sem buscar histórico completo) se um símbolo do catálogo tem fonte real disponível. */
  async hasRealDataSource(catalogSymbol: string): Promise<boolean> {
    const binanceTicker = await resolveBinanceTicker(catalogSymbol);
    if (binanceTicker) return true;
    // Para MetaAPI não dá pra confirmar sem uma chamada real; assume disponível
    // (a UI trata o erro explícito da rota se não for o caso) para os símbolos
    // que a IA já opera de fato hoje.
    return true;
  }

  clearCache(): void {
    this.cache.clear();
  }

  getCachedData(catalogSymbol: string, startDate: Date, endDate: Date, timeframe: Timeframe): CandleData[] | null {
    return this.cache.get(this.cacheKey(catalogSymbol, timeframe, startDate, endDate)) || null;
  }
}

export const backtestDataService = new BacktestDataService();
