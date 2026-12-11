/**
 * 🎯 HOOK: BACKTEST LIVE PROGRESS
 *
 * Backtest REAL: roda a estratégia escolhida (pronta ou customizada) sobre
 * candles históricos reais (Binance/MetaAPI via BacktestDataService), usando
 * o mesmo motor de avaliação (StrategyEvaluator) e o mesmo cálculo de
 * posição/TP/SL (TradeSizing) que a IA ao vivo usa. Determinístico: mesma
 * estratégia + mesmo período + mesmos dados = mesmo resultado, sempre —
 * nenhum Math.random() em qualquer ponto do cálculo de trades/métricas.
 * A "animação" de progresso é só apresentação: os trades já foram todos
 * calculados de antemão, e o loop de UI apenas revela o resultado aos poucos.
 */

import { useState, useCallback, useRef } from 'react';
import { Candle } from '../services/indicators/TechnicalIndicators';
import { Strategy } from '../types/strategy';
import { backtestDataService, Timeframe as DataTimeframe } from '../services/BacktestDataService';
import { runBacktest, countEntryConditions, type ConditionCount, type Trade } from '../services/strategy/BacktestEngine';
import { getPointValue } from '../services/strategy/TradeSizing';
import { symbolMappingService } from '../services/SymbolMappingService';
import type { AssetClass as CostAssetClass } from '../../../research/CostModel';
import { backtestRoundTripCost } from '../services/risk/backtestCost';

export type { Trade };

interface BacktestMetrics {
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRate: number;
  totalProfit: number;
  totalProfitPercent: number;
  maxDrawdown: number;
  maxDrawdownPercent: number;
  averageWin: number;
  averageLoss: number;
  profitFactor: number;
  sharpeRatio: number;
  currentEquity: number;
  initialCapital: number;
}

interface BacktestProgress {
  currentCandle: number;
  totalCandles: number;
  progress: number;
  elapsedTime: number;
  estimatedTimeRemaining: number;
  candlesPerSecond: number;
}

interface BacktestState {
  isRunning: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  error: string | null;
  progress: BacktestProgress;
  metrics: BacktestMetrics;
  recentTrades: Trade[];
  allTrades: Trade[];
  equityCurve: Array<{ time: number; equity: number }>;
}

export interface BacktestRunConfig {
  strategy: Strategy;
  symbol: string;
  startDate: Date;
  endDate: Date;
  timeframe: DataTimeframe;
  tradeDirection: 'long' | 'short' | 'both';
  initialCapital: number;
  tradingHours?: { enabled: boolean; startTime: string; endTime: string };
}

function emptyMetrics(initialCapital: number): BacktestMetrics {
  return {
    totalTrades: 0, winningTrades: 0, losingTrades: 0, winRate: 0,
    totalProfit: 0, totalProfitPercent: 0, maxDrawdown: 0, maxDrawdownPercent: 0,
    averageWin: 0, averageLoss: 0, profitFactor: 0, sharpeRatio: 0,
    currentEquity: initialCapital, initialCapital,
  };
}

function calculateMetrics(trades: Trade[], currentEquity: number, initialCapital: number, equityCurve: Array<{ equity: number }>): BacktestMetrics {
  const winningTrades = trades.filter(t => t.status === 'win');
  const losingTrades = trades.filter(t => t.status === 'loss');

  const totalProfit = trades.reduce((sum, t) => sum + t.profit, 0);
  const totalWins = winningTrades.reduce((sum, t) => sum + t.profit, 0);
  const totalLosses = Math.abs(losingTrades.reduce((sum, t) => sum + t.profit, 0));

  const avgWin = winningTrades.length > 0 ? totalWins / winningTrades.length : 0;
  const avgLoss = losingTrades.length > 0 ? totalLosses / losingTrades.length : 0;
  const profitFactor = totalLosses > 0 ? totalWins / totalLosses : (totalWins > 0 ? 999 : 0);
  const winRate = trades.length > 0 ? (winningTrades.length / trades.length) * 100 : 0;

  // Maior queda desde um topo em qualquer ponto da curva (não só a queda atual).
  // A curva só tem pontos em trades fechados: a oscilação dentro do trade não entra.
  let peak = initialCapital;
  let maxDrawdown = 0;
  let maxDrawdownPercent = 0;
  for (const { equity } of equityCurve) {
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak - equity);
    maxDrawdownPercent = Math.max(maxDrawdownPercent, ((peak - equity) / peak) * 100);
  }

  const returns = trades.map(t => t.profitPercent);
  const avgReturn = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const stdDev = returns.length > 1
    ? Math.sqrt(returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / returns.length)
    : 0;
  const sharpeRatio = stdDev > 0 ? avgReturn / stdDev : 0;

  return {
    totalTrades: trades.length,
    winningTrades: winningTrades.length,
    losingTrades: losingTrades.length,
    winRate,
    totalProfit,
    totalProfitPercent: (totalProfit / initialCapital) * 100,
    maxDrawdown,
    maxDrawdownPercent,
    averageWin: avgWin,
    averageLoss: avgLoss,
    profitFactor,
    sharpeRatio,
    currentEquity,
    initialCapital,
  };
}

export function useBacktestLiveProgress(initialCapitalDefault: number = 10000) {
  const [state, setState] = useState<BacktestState>({
    isRunning: false,
    isPaused: false,
    isCompleted: false,
    error: null,
    progress: { currentCandle: 0, totalCandles: 0, progress: 0, elapsedTime: 0, estimatedTimeRemaining: 0, candlesPerSecond: 0 },
    metrics: emptyMetrics(initialCapitalDefault),
    recentTrades: [],
    allTrades: [],
    equityCurve: [{ time: 0, equity: initialCapitalDefault }],
  });

  const revealIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(0);
  // O que está acontecendo agora, e o período que os dados reais cobriram.
  const [status, setStatus] = useState('');
  const [coverage, setCoverage] = useState('');
  const [conditionCounts, setConditionCounts] = useState<ConditionCount[]>([]);
  // Muda a cada início/parada: um download antigo que termina depois é descartado.
  const runIdRef = useRef(0);

  const stop = useCallback(() => {
    runIdRef.current++;
    if (revealIntervalRef.current) {
      clearInterval(revealIntervalRef.current);
      revealIntervalRef.current = null;
    }
    // Parada manual (cancelamento) não é a mesma coisa que terminar o backtest —
    // não abre a tela de resultados, só encerra.
    setState(prev => ({ ...prev, isRunning: false, isPaused: false, isCompleted: false }));
  }, []);

  const dismissResults = useCallback(() => {
    setState(prev => ({ ...prev, isCompleted: false }));
  }, []);

  const pause = useCallback(() => {
    if (revealIntervalRef.current) {
      clearInterval(revealIntervalRef.current);
      revealIntervalRef.current = null;
    }
    setState(prev => ({ ...prev, isPaused: true, isRunning: false }));
  }, []);

  const resume = useCallback(() => {
    setState(prev => ({ ...prev, isPaused: false, isRunning: true }));
  }, []);

  const start = useCallback(async (config: BacktestRunConfig) => {
    setState(prev => ({
      ...prev,
      isRunning: true,
      isPaused: false,
      isCompleted: false,
      error: null,
      progress: { currentCandle: 0, totalCandles: 0, progress: 0, elapsedTime: 0, estimatedTimeRemaining: 0, candlesPerSecond: 0 },
      metrics: emptyMetrics(config.initialCapital),
      recentTrades: [],
      allTrades: [],
      equityCurve: [{ time: 0, equity: config.initialCapital }],
    }));

    const runId = ++runIdRef.current;
    const fetchStart = Date.now();
    setStatus('Conectando à fonte de dados...');
    setCoverage('');
    setConditionCounts([]);
    // Relógio andando mesmo enquanto a primeira parte não chega.
    const ticker = setInterval(() => {
      if (runId !== runIdRef.current) return clearInterval(ticker);
      setState(prev => ({ ...prev, progress: { ...prev.progress, elapsedTime: (Date.now() - fetchStart) / 1000 } }));
    }, 1000);

    // Mesma classe de custo e mesmo motor para o parcial e o final.
    let costNote = '';
    const simulate = (data: Candle[]) => {
      const symbolType = symbolMappingService.findMapping(config.symbol)?.type;
      const assetClassForCost: CostAssetClass =
        symbolType === 'crypto' ? 'CRYPTO' :
        symbolType === 'commodity' ? 'COMMODITY' :
        symbolType === 'index' ? 'INDEX' :
        symbolType === 'stock' ? 'STOCK' :
        'FOREX_MAJOR';
      const cost = backtestRoundTripCost(config.symbol, assetClassForCost, data[data.length - 1]?.close ?? 1, getPointValue(config.symbol));
      const roundTripCostPercent = cost.fraction;
      const pct = (cost.fraction * 100).toLocaleString('pt-BR', { maximumFractionDigits: 3 });
      costNote = `custo ${pct}% por operação (${cost.measured ? 'spread real medido' : 'estimativa fixa, sem spread medido'})`;
      return runBacktest(data, config.strategy, config.symbol, config.tradeDirection, config.initialCapital, roundTripCostPercent, config.tradingHours);
    };

    let candles: Candle[];
    try {
      const result = await backtestDataService.fetchHistoricalData(config.symbol, config.startDate, config.endDate, config.timeframe,
        (downloaded, fraction, info) => {
          if (runId !== runIdRef.current) return;
          const elapsedTime = (Date.now() - fetchStart) / 1000;
          setStatus(info ? `Baixando histórico da corretora: parte ${info.part} de ${info.parts}` : 'Baixando histórico...');
          const partial = info && info.candles.length >= 70 ? simulate(info.candles as unknown as Candle[]) : null;
          setState(prev => ({
            ...prev,
            progress: {
              currentCandle: downloaded,
              totalCandles: fraction > 0 ? Math.round(downloaded / fraction) : 0,
              progress: fraction * 100,
              elapsedTime,
              estimatedTimeRemaining: fraction > 0 ? elapsedTime * (1 - fraction) / fraction : 0,
              candlesPerSecond: elapsedTime > 0 ? downloaded / elapsedTime : 0,
            },
            ...(partial && {
              metrics: calculateMetrics(
                partial.trades,
                partial.finalEquity,
                config.initialCapital,
                partial.equityCurve
              ),
              recentTrades: [...partial.trades].reverse().slice(0, 10),
              equityCurve: partial.equityCurve,
            }),
          }));
        });
      clearInterval(ticker);
      if (runId !== runIdRef.current) return;
      candles = result.candles;
      const day = (t: number) => new Date(t).toLocaleDateString('pt-BR');
      setCoverage(`dados de ${day(result.startTime)} a ${day(result.endTime)}`);
      setStatus('Calculando...');
    } catch (err: any) {
      clearInterval(ticker);
      if (runId !== runIdRef.current) return;
      setState(prev => ({
        ...prev,
        isRunning: false,
        error: err?.message || `Sem dado histórico real disponível para ${config.symbol}. Backtest cancelado — nunca roda sobre dado sintético.`,
      }));
      return;
    }

    if (candles.length < 70) {
      setState(prev => ({
        ...prev,
        isRunning: false,
        error: `Período/timeframe escolhido retornou só ${candles.length} candles reais — insuficiente para indicadores estáveis (mínimo ~70). Escolha um período maior.`,
      }));
      return;
    }

    // Resultado líquido: custo do CostModel descontado dentro de `simulate`.
    let backtest: ReturnType<typeof runBacktest>;
    try {
      backtest = simulate(candles);
      setCoverage(prev => `${prev} · ${costNote}`);
    } catch (err: any) {
      setState(prev => ({ ...prev, isRunning: false, error: `Falha ao calcular o backtest: ${err?.message || err}` }));
      return;
    }
    const { trades, equityCurve } = backtest;
    setConditionCounts(countEntryConditions(config.strategy, candles, config.tradeDirection, config.tradingHours));

    // Revela os trades já calculados aos poucos, só para dar sensação de execução ao vivo —
    // os números finais já estão 100% definidos aqui, a animação não afeta o resultado.
    startTimeRef.current = Date.now();
    let revealIndex = 0;
    const totalCandles = candles.length;
    const stepCandles = Math.max(1, Math.floor(totalCandles / 200));

    revealIntervalRef.current = setInterval(() => {
      revealIndex = Math.min(revealIndex + stepCandles, totalCandles);

      const visibleTrades = trades.filter(t => t.candleIndex <= revealIndex);
      const visibleEquityPoints = equityCurve.filter(p => p.time <= revealIndex);
      const currentEquity = visibleEquityPoints.length > 0 ? visibleEquityPoints[visibleEquityPoints.length - 1].equity : config.initialCapital;

      const elapsedTime = (Date.now() - startTimeRef.current) / 1000;
      const progressPercent = (revealIndex / totalCandles) * 100;
      const candlesPerSecond = elapsedTime > 0 ? revealIndex / elapsedTime : 0;
      const estimatedTimeRemaining = candlesPerSecond > 0 ? (totalCandles - revealIndex) / candlesPerSecond : 0;

      setState(prev => ({
        ...prev,
        progress: { currentCandle: revealIndex, totalCandles, progress: progressPercent, elapsedTime, estimatedTimeRemaining, candlesPerSecond },
        metrics: calculateMetrics(visibleTrades, currentEquity, config.initialCapital, visibleEquityPoints),
        recentTrades: [...visibleTrades].reverse().slice(0, 10),
        equityCurve: visibleEquityPoints,
      }));

      if (revealIndex >= totalCandles) {
        if (revealIntervalRef.current) clearInterval(revealIntervalRef.current);
        revealIntervalRef.current = null;
        setState(prev => ({
          ...prev,
          isRunning: false,
          isCompleted: true,
          allTrades: [...trades].reverse(),
        }));
      }
    }, 30);
  }, []);

  return { ...state, status, coverage, conditionCounts, start, pause, resume, stop, dismissResults };
}
