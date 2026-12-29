import { supabase } from '@/lib/supabaseClient';
import React, { createContext, useContext, ReactNode, useState, useCallback, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useApexLogic, TradeVisual, PendingOrderVisual, PortfolioState, AIConfig, HouseStats, EquityPoint } from '../hooks/useApexLogic';
import { useStrategies } from '../hooks/useStrategies';
import { RiskProfileType } from '../../lib/modules/NeuralRiskGuardian';
import { useMarketContext } from './MarketContext';
import { useLiveAlertStage, LiveAlertEvent } from '../modules/liveAlertStage/useLiveAlertStage';
import {
  useTradeConfirmationStage,
  PendingTradeConfirmation,
  ResolvedTradeConfirmation,
} from '../modules/tradeConfirmationStage/useTradeConfirmationStage';
import { useAutoExecutionStage, AutoExecutedTrade } from '../modules/autoExecutionStage/useAutoExecutionStage';
import { useFullSizeExecutionStage, FullSizeExecutedTrade } from '../modules/fullSizeExecutionStage/useFullSizeExecutionStage';
import { getBrokerCredentialsStatus, deleteBrokerCredentials } from '../services/BrokerClient';
import { setPreferBrokerPrices } from '../services/RealMarketDataService';

interface TradingContextType {
  // State from useApexLogic
  isActive: boolean;
  isPaused: boolean;
  activeOrders: TradeVisual[];
  tradeHistory: TradeVisual[];
  portfolio: PortfolioState;
  recentLogs: string[];
  orderHistory: TradeVisual[];
  houseStats: HouseStats;
  performanceMetrics: any;
  healthStatus: any;
  aiConfig: AIConfig;
  mt5Credentials: any;
  executionMode: 'DEMO' | 'LIVE';
  isConnectedToMT5: boolean;
  mt5AccountId: string | null;
  isSafeMode: boolean;
  safeModeReason: string | null;
  candlesSinceLastTrade: number;
  maxCandlesBeforeForceEntry: number;
  equityHistory: EquityPoint[];
  lastPositionSyncAt: number | null;

  // Actions from useApexLogic
  startLogic: () => void;
  stopLogic: () => void;
  pauseLogic: () => void;
  resumeLogic: () => void;
  resetLogic: () => void;
  forceCloseAll: () => void;
  openManualPosition: (params: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    volume: number;
    entryPrice: number;
    stopLoss?: number;
    takeProfit?: number;
    quote?: { closePrice: number; midPrice: number };
  }) => { success: boolean; error?: string; tradeId?: string; netted?: boolean; message?: string };
  recordLiveManualPosition: (params: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    volume: number;
    entryPrice: number;
    brokerPositionId: string;
    stopLoss?: number;
    takeProfit?: number;
  }) => { success: boolean; error?: string; tradeId?: string };
  closeManualPosition: (tradeId: string, currentPrice: number) => void;
  setOpenPositionStop: (tradeId: string, newStop: number, currentPrice: number) => { success: boolean; error?: string; live?: boolean };
  setOpenPositionTarget: (tradeId: string, newTp: number, currentPrice: number) => { success: boolean; error?: string; live?: boolean };
  clearOpenPositionLevel: (tradeId: string, which: 'stop' | 'target') => { success: boolean; error?: string };
  closeLiveManualPosition: (tradeId: string) => Promise<{ success: boolean; error?: string }>;
  pendingOrders: PendingOrderVisual[];
  openManualPendingOrder: (params: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    orderType: 'LIMIT' | 'STOP';
    volume: number;
    triggerPrice: number;
    currentPrice: number;
    stopLoss?: number;
    takeProfit?: number;
  }) => { success: boolean; error?: string; orderId?: string };
  cancelManualPendingOrder: (orderId: string) => void;
  updateManualPendingOrderPrice: (orderId: string, newTriggerPrice: number, currentPrice: number) => { success: boolean; error?: string };
  updateManualPendingOrder: (
    orderId: string,
    updates: { triggerPrice?: number; stopLoss?: number | null; takeProfit?: number | null; volume?: number },
    currentPrice: number
  ) => { success: boolean; error?: string };
  checkPendingOrderTriggers: (symbol: string, price: number) => void;
  updateAIConfig: (config: Partial<AIConfig>) => void;
  aiConfigSyncedAt: number | null;
  aiConfigSyncError: string | null;
  connectToMT5: (credentials: any) => Promise<void>;
  disconnectFromMT5: () => void;
  disableSafeMode: () => void;
  updateCandleCounter: (value: number) => void;
  updateMaxCandlesBeforeForceEntry: (value: number) => void;
  updateBalance: (balance: number) => void;
  updatePortfolioFromMT5: (data: { balance: number; equity: number }) => void;
  syncPositionsFromMT5: (positions: any[]) => void;
  setExecutionMode: React.Dispatch<React.SetStateAction<'DEMO' | 'LIVE'>>;
  switchToDemoMode: () => void;

  // 🔴 2026-09-09: fonte de verdade REAL de conexão com corretora — vem de
  // `broker_credentials` (mesma tabela que o backend/llm-active-brain usam
  // pra decidir DEMO vs LIVE dinamicamente), não do `executionMode` acima
  // (campo legado que ninguém mais seta pra 'LIVE' no client desde que a
  // execução real virou dinâmica por usuário — ver liveExecution.ts). Único
  // lugar que faz esse polling; Header/AITrader consomem daqui.
  isLiveConnected: boolean;
  // true depois da 1ª resposta real de `broker_credentials` -- antes disso
  // `isLiveConnected=false` significa "ainda não sei", não "DEMO".
  isLiveStatusKnown: boolean;
  // 2026-12-02: patrimônio REAL da corretora (live_account_state/MT5), separado de
  // portfolio.equity (que a sessão demo também sobrescreve). null = sem leitura real ainda.
  liveAccountEquity: number | null;
  // 2026-12-18: saldo REAL da corretora, separado de portfolio.balance (a sessão do motor também o sobrescreve com o saldo
  // contábil dela; o termômetro de risco alternava entre os dois valores). null = sem leitura real ainda.
  liveAccountBalance: number | null;
  // 2026-12-20: ordens PENDENTES (limit/stop) reais da corretora, vindas do relay (live_account_state.account_info.pendingOrders).
  livePendingOrders: any[];
  isDisconnectingLive: boolean;
  disconnectLive: () => Promise<void>;

  // Legacy compatibility (mapped to useApexLogic functions)
  status: 'idle' | 'running';
  toggleAI: () => void;
  config: AIConfig;
  setConfig: React.Dispatch<React.SetStateAction<AIConfig>>;
  riskProfile: RiskProfileType;
  setRiskProfile: (profile: RiskProfileType) => void;
  assetSelectionMode: 'AI' | 'MANUAL';
  setAssetSelectionMode: (mode: 'AI' | 'MANUAL') => void;
  selectedAsset: string;
  setSelectedAsset: (asset: string) => void;
  // Ativo REALMENTE exibido no Dashboard agora (MarketScoreBoard.tsx tem seu
  // próprio estado local pra ficar independente do Gráfico — ver histórico do
  // projeto — então `selectedAsset` acima não reflete o que o usuário está
  // vendo no Dashboard). Widgets irmãos do Dashboard (ex: RiskThermometer)
  // devem ler ESTE campo, não `selectedAsset`, pra acompanhar a troca de ativo.
  dashboardActiveSymbol: string;
  setDashboardActiveSymbol: (asset: string) => void;
  // Score real já calculado pelo Dashboard pro ativo acima — widgets irmãos
  // (ex: RiskThermometer) devem LER isto, nunca recalcular por conta própria:
  // uma segunda chamada ao MarketScoreEngine pro mesmo símbolo/timeframe dobra
  // a carga na conta MetaAPI compartilhada (rate-limit documentado no projeto)
  // e pode falhar mesmo com o Dashboard principal funcionando normalmente.
  dashboardScoreResult: any | null;
  setDashboardScoreResult: (result: any | null) => void;
  syncWallet: () => Promise<boolean>;
  panicClose: () => Promise<void>;
  applyCommission: (percentage: number) => void;
  resetPortfolio: (balance: number) => void;
  closeHedgedPositions: () => void;

  // Fase 6, estágio 1 — LIVE + somente alerta (ver AI_BRAIN_SPEC.md seção 9.1)
  liveAlertStageEnabled: boolean;
  setLiveAlertStageEnabled: (next: boolean) => void;
  liveAlerts: LiveAlertEvent[];

  // Fase 6, estágio 2 — LIVE + confirmação manual por trade (AI_BRAIN_SPEC.md seção 9.1)
  tradeConfirmationStageEnabled: boolean;
  setTradeConfirmationStageEnabled: (next: boolean) => void;
  pendingTradeConfirmations: PendingTradeConfirmation[];
  tradeConfirmationHistory: ResolvedTradeConfirmation[];
  approveTradeConfirmation: (id: string) => void;
  rejectTradeConfirmation: (id: string) => void;

  // Fase 6, estágio 3 — execução automática, tamanho mínimo travado (AI_BRAIN_SPEC.md seção 9.1)
  autoExecutionStageEnabled: boolean;
  setAutoExecutionStageEnabled: (next: boolean) => void;
  autoExecutionHistory: AutoExecutedTrade[];

  // Fase 6, estágio 4 — execução automática, TAMANHO REAL do motor (exige Estágio 3 ligado, AI_BRAIN_SPEC.md seção 9.1)
  fullSizeExecutionStageEnabled: boolean;
  setFullSizeExecutionStageEnabled: (next: boolean) => void;
  fullSizeExecutionHistory: FullSizeExecutedTrade[];
}

const TradingContext = createContext<TradingContextType | undefined>(undefined);

export const ApexTradingProvider = ({ children }: { children: ReactNode }) => {
  // We need MarketContext to feed real prices into the Logic Engine
  // ⚠️ SAFETY: Durante hot reload, pode retornar valores padrão
  const marketContext = useMarketContext();
  
  // ✅ CORREÇÃO: Todos useState ANTES de custom hooks (Rules of Hooks)
  // Legacy state for compatibility
  const [assetSelectionMode, setAssetSelectionMode] = useState<'AI' | 'MANUAL'>('AI');

  // Espelha o estado local de ativo do MarketScoreBoard (Dashboard) — session-only,
  // sem localStorage (não precisa sobreviver a reload, só sincronizar irmãos vivos).
  const [dashboardActiveSymbol, setDashboardActiveSymbol] = useState<string>('BTCUSD');
  const [dashboardScoreResult, setDashboardScoreResult] = useState<any | null>(null);
  
  // 🔥 PERSISTÊNCIA GLOBAL: Ativo selecionado sincronizado entre todas as páginas
  const [selectedAsset, setSelectedAsset] = useState<string>(() => {
    // 🐛 FIX 2026-08-03: default era 'BTCUSDT' (formato Binance, com T) — esse
    // símbolo NUNCA existiu em assetDatabase.ts (só 'BTCUSD', sem T), então
    // todo usuário novo (sem preferência salva) caía num ativo que tem
    // cotação pro gráfico (via Binance) mas nunca conseguia abrir ordem —
    // getAssetBySymbol('BTCUSDT') sempre undefined, bloqueava a boleta em
    // silêncio antes do fix de blockedReason. 'BTCUSD' é o símbolo unificado
    // real, usado em todo o motor (contractSpecs, brokerRegistry, etc).
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('selectedAsset');
      return saved || 'BTCUSD';
    }
    return 'BTCUSD';
  });
  
  // 🔥 Atualizar localStorage sempre que o ativo mudar
  const setSelectedAssetPersistent = useCallback((asset: string) => {
    setSelectedAsset(asset);
    if (typeof window !== 'undefined') {
      localStorage.setItem('selectedAsset', asset);
      console.log(`[TradingContext] 💾 Ativo selecionado salvo: ${asset}`);
    }
  }, []);
  
  // 🆕 Estratégias reais (prontas + customizadas) — a IA ao vivo roda exatamente
  // a estratégia selecionada em aiConfig.activeStrategyId, mesma lógica do Backtest
  const { strategies } = useStrategies();

  // Fase 6, estágio 1 (ver research/AI_BRAIN_SPEC.md seção 9.1): o motor
  // (useApexLogic) invoca `onLiveDecision` assim que decide uma entrada — esse
  // wrapper indireto existe porque o hook do estágio 1 (useLiveAlertStage)
  // precisa de `logic.executionMode`, que só existe DEPOIS de useApexLogic ser
  // chamado. O ref resolve a dependência circular sem acoplar os dois hooks.
  const liveDecisionHandlerRef = useRef<(decision: TradeVisual) => void>(() => {});
  const confirmationStageHandlerRef = useRef<(decision: TradeVisual) => void>(() => {});
  const autoExecutionHandlerRef = useRef<(decision: TradeVisual) => void>(() => {});
  const fullSizeExecutionHandlerRef = useRef<(decision: TradeVisual) => void>(() => {});
  // Precedência quando mais de um estágio está ligado ao mesmo tempo em LIVE
  // (não deveria acontecer via UI normal, mas o motor não pode assumir isso):
  // Estágio 4 (execução automática, tamanho real) > Estágio 3 (execução
  // automática, lote mínimo) > Estágio 2 (confirmação manual) > Estágio 1
  // (só alerta) — do mais consequente pro menos, cada decisão só é tratada
  // por um estágio, nunca duplicada entre eles. Estágio 4 só pode vencer essa
  // precedência se o Estágio 3 também estiver ligado (pré-requisito rígido,
  // reforçado de novo dentro do próprio `useFullSizeExecutionStage`).
  // Refs porque `logic`/os estados de enabled só existem depois desses hooks.
  const tradeConfirmationStageEnabledRef = useRef(false);
  const autoExecutionStageEnabledRef = useRef(false);
  const fullSizeExecutionStageEnabledRef = useRef(false);
  const executionModeRef = useRef<'DEMO' | 'LIVE'>('DEMO');
  // 🔴 2026-09-11 (achado ao vivo, Cleber testando dinheiro real): esta
  // função é alimentada pelo `runTradingCycle` (motor mecânico ANTIGO,
  // rodando no navegador a cada 5s via useApexLogic.ts) -- não pela LLM
  // (`llm-active-brain`, processo Node separado, que hoje só decide dentro
  // da sessão DEMO). Ou seja: os Estágios 1-4 de execução LIVE estavam
  // conectados ao motor errado, nunca à LLM. Até a ponte real LLM→execução
  // LIVE ser desenhada e implementada, nenhuma decisão do motor mecânico
  // pode virar ordem real -- decisão de segurança, não flag de produto.
  const forwardLiveDecision = useCallback((decision: TradeVisual) => {
    if (executionModeRef.current === 'LIVE') {
      console.warn('[forwardLiveDecision] Decisão do motor mecânico antigo ignorada em LIVE -- fonte de decisão real é a LLM (llm-active-brain), não este motor. Ver comentário 2026-09-11.', decision);
      return;
    }
    liveDecisionHandlerRef.current(decision);
  }, []);

  // Estágio 1 é opt-in, desligado por padrão — persiste localmente por ser
  // uma preferência de UI, não um dado sensível.
  const [liveAlertStageEnabled, setLiveAlertStageEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('neural_live_alert_stage_enabled') === 'true';
  });
  const setLiveAlertStageEnabledPersistent = useCallback((next: boolean) => {
    setLiveAlertStageEnabled(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('neural_live_alert_stage_enabled', String(next));
    }
  }, []);

  // Estágio 2, mesmo padrão do Estágio 1 — chave de localStorage própria.
  const [tradeConfirmationStageEnabled, setTradeConfirmationStageEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('neural_trade_confirmation_stage_enabled') === 'true';
  });
  const setTradeConfirmationStageEnabledPersistent = useCallback((next: boolean) => {
    setTradeConfirmationStageEnabled(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('neural_trade_confirmation_stage_enabled', String(next));
    }
  }, []);
  tradeConfirmationStageEnabledRef.current = tradeConfirmationStageEnabled;

  // Estágio 3, mesmo padrão — chave de localStorage própria. Desligado por
  // padrão: ligar isto é a única forma de dinheiro real se mover sem
  // aprovação humana por trade, então nunca pode nascer ligado.
  const [autoExecutionStageEnabled, setAutoExecutionStageEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('neural_auto_execution_stage_enabled') === 'true';
  });
  const setAutoExecutionStageEnabledPersistent = useCallback((next: boolean) => {
    setAutoExecutionStageEnabled(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('neural_auto_execution_stage_enabled', String(next));
    }
  }, []);
  autoExecutionStageEnabledRef.current = autoExecutionStageEnabled;

  // Estágio 4, mesmo padrão — chave de localStorage própria. Desligado por
  // padrão. Pré-requisito rígido: se o Estágio 3 for desligado enquanto o 4
  // estiver ligado, o 4 desliga junto (nunca fica "ligado" sem o pré-requisito
  // — reforçado abaixo com um efeito, além do próprio hook do Estágio 4 checar
  // `stage3Enabled` a cada decisão).
  const [fullSizeExecutionStageEnabled, setFullSizeExecutionStageEnabledState] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('neural_full_size_execution_stage_enabled') === 'true';
  });
  const setFullSizeExecutionStageEnabledPersistent = useCallback((next: boolean) => {
    setFullSizeExecutionStageEnabledState(next);
    if (typeof window !== 'undefined') {
      localStorage.setItem('neural_full_size_execution_stage_enabled', String(next));
    }
  }, []);
  fullSizeExecutionStageEnabledRef.current = fullSizeExecutionStageEnabled;

  useEffect(() => {
    if (!autoExecutionStageEnabled && fullSizeExecutionStageEnabled) {
      setFullSizeExecutionStageEnabledPersistent(false);
    }
  }, [autoExecutionStageEnabled, fullSizeExecutionStageEnabled, setFullSizeExecutionStageEnabledPersistent]);

  // Initialize the hook once here, so it persists across page navigations
  // ✅ SEMPRE chamar hooks na mesma ordem (Rules of Hooks)
  const logic = useApexLogic({
    prices: marketContext?.marketState?.prices || {}, // ✅ Fallback seguro
    mt5Offset: 0
  }, strategies, forwardLiveDecision);

  executionModeRef.current = logic.executionMode;

  const liveAlertStage = useLiveAlertStage({
    executionMode: logic.executionMode,
    enabled: liveAlertStageEnabled,
  });
  useEffect(() => {
    liveDecisionHandlerRef.current = liveAlertStage.onLiveDecision;
  }, [liveAlertStage.onLiveDecision]);

  const tradeConfirmationStage = useTradeConfirmationStage({
    executionMode: logic.executionMode,
    enabled: tradeConfirmationStageEnabled,
    isSafeMode: logic.isSafeMode,
  });
  useEffect(() => {
    confirmationStageHandlerRef.current = tradeConfirmationStage.onLiveDecision;
  }, [tradeConfirmationStage.onLiveDecision]);

  const autoExecutionStage = useAutoExecutionStage({
    executionMode: logic.executionMode,
    enabled: autoExecutionStageEnabled,
    isSafeMode: logic.isSafeMode,
  });
  useEffect(() => {
    autoExecutionHandlerRef.current = autoExecutionStage.onLiveDecision;
  }, [autoExecutionStage.onLiveDecision]);

  const fullSizeExecutionStage = useFullSizeExecutionStage({
    executionMode: logic.executionMode,
    enabled: fullSizeExecutionStageEnabled,
    stage3Enabled: autoExecutionStageEnabled,
    isSafeMode: logic.isSafeMode,
  });
  useEffect(() => {
    fullSizeExecutionHandlerRef.current = fullSizeExecutionStage.onLiveDecision;
  }, [fullSizeExecutionStage.onLiveDecision]);

  // Legacy functions mapped to new logic - memoized to prevent infinite loops
  const toggleAI = useCallback(() => {
    if (logic.isActive) {
      logic.stopLogic();
    } else {
      logic.startLogic();
    }
  }, [logic.isActive, logic.stopLogic, logic.startLogic]);
  
  // 🔁 2026-12-28: só envia para a nuvem os campos que MUDARAM em relação ao estado
  // local. Antes o objeto inteiro era gravado a cada alteração; uma aba desatualizada
  // (ex: celular) reenviava todos os valores antigos e sobrescrevia o que outro
  // dispositivo já tinha salvo.
  const setConfig = useCallback((configOrUpdater: AIConfig | ((prev: AIConfig) => AIConfig)) => {
    const next = typeof configOrUpdater === 'function'
      ? configOrUpdater(logic.aiConfig)
      : configOrUpdater;
    const prevConfig = logic.aiConfig as unknown as Record<string, unknown>;
    const nextConfig = next as unknown as Record<string, unknown>;
    const changed: Record<string, unknown> = {};
    for (const key of Object.keys(nextConfig)) {
      if (JSON.stringify(nextConfig[key]) !== JSON.stringify(prevConfig[key])) {
        changed[key] = nextConfig[key];
      }
    }
    if (Object.keys(changed).length > 0) {
      logic.updateAIConfig(changed as Partial<AIConfig>);
    }
  }, [logic.aiConfig, logic.updateAIConfig]);
  
  const setRiskProfile = useCallback((profile: RiskProfileType) => {
    logic.updateAIConfig({ riskProfile: profile });
  }, [logic.updateAIConfig]);
  
  const syncWallet = useCallback(async () => {
    // Legacy function - no-op for now
    return true;
  }, []);

  // Único caminho pra voltar de LIVE pra DEMO (2026-07-27) — antes existia
  // duplicado em AITrader.tsx e em Header.tsx, com comportamento divergente
  // (o do Header não resetava saldo nem salvava 'neural_execution_mode').
  // Ir de DEMO pra LIVE não tem equivalente aqui de propósito: exige
  // credenciais reais, então só existe um caminho — o modal de conexão MT5
  // dentro do AI Trader.
  const switchToDemoMode = useCallback(() => {
    logic.setExecutionMode('DEMO');
    logic.resetLogic();
    if (typeof window !== 'undefined') {
      localStorage.setItem('neural_execution_mode', 'DEMO');
    }
    toast.info('🟢 Modo DEMO ativado', {
      description: 'Voltou para negociação simulada | Saldo resetado: $100'
    });
  }, [logic.setExecutionMode, logic.resetLogic]);

  // 🔴 2026-09-09 (pedido do Cleber): badge/botão "MODO DEMO" continuava
  // aparecendo com a corretora já conectada em LIVE porque `executionMode`
  // (acima) é campo legado que nada mais seta pra 'LIVE' no client -- checa
  // direto `broker_credentials`, mesma fonte que o Header já usava sozinho
  // (agora centralizado aqui pra não duplicar polling/lógica divergente).
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const [isLiveStatusKnown, setIsLiveStatusKnown] = useState(false);
  // 2026-12-17: com a conta real conectada, o BTCUSD vem do broker (mesmo preço do MetaTrader).
  // useLayoutEffect: precisa valer ANTES do efeito do gráfico, que recarrega as velas quando a conta real conecta.
  useLayoutEffect(() => { setPreferBrokerPrices(isLiveConnected); }, [isLiveConnected]);
  const [liveAccountEquity, setLiveAccountEquity] = useState<number | null>(null);
  const [liveAccountBalance, setLiveAccountBalance] = useState<number | null>(null);
  const [livePendingOrders, setLivePendingOrders] = useState<any[]>([]);
  const [isDisconnectingLive, setIsDisconnectingLive] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const checkConnected = async () => {
      try {
        const status = await getBrokerCredentialsStatus();
        if (!cancelled) {
          setIsLiveConnected(!!status.configured);
          setIsLiveStatusKnown(true);
        }
      } catch {
        // falha transitória -- mantém o último estado conhecido.
      }
    };
    checkConnected();
    const interval = setInterval(checkConnected, 10000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  // === RECONCILIAÇÃO CONTÍNUA DE POSIÇÕES/SALDO REAIS (2026-09-11) ===
  // 🔴 Achado do Cleber: posição real aberta no MT5 não aparecia no Dashboard,
  // mesmo depois de uma 1ª tentativa de fix (removida de useApexLogic.ts) que
  // checava `logic.executionMode === 'LIVE'` -- campo legado que, pelo
  // comentário logo acima (linha ~398), NADA no client mais seta pra 'LIVE'
  // (confirmado: nenhuma chamada a `setExecutionMode('LIVE')` existe no
  // repo). O sinal real de "corretora conectada" é `isLiveConnected`, aqui
  // mesmo, lido de `broker_credentials`. `syncPositionsFromMT5`/
  // `updatePortfolioFromMT5` (useApexLogic) só eram chamados uma vez, no
  // clique de "Conectar corretora" (AITrader.tsx) -- uma posição aberta
  // direto no MT5 (fora do app) ou já existente antes dessa sincronização
  // inicial nunca aparecia até desconectar/reconectar. Usa as variantes
  // `OrThrow` (não engolem erro de rede) pra não confundir falha transitória
  // com "0 posições" e apagar a tela à toa. Só leitura -- nunca fecha/decide
  // nada aqui.
  useEffect(() => {
    if (!isLiveConnected) return;
    let cancelled = false;
    let inFlight = false;
    let lastPushAt = 0;
    let nextRestAt = 0;
    // 2026-12-28 (cota da MetaAPI compartilhada): fallback REST por aba ficou mais espaçado (era 15s/60s).
    const REST_BASE_MS = 30_000; // intervalo mínimo entre leituras REST na corretora (fallback sem push)
    const REST_MAX_MS = 240_000; // teto do backoff quando a corretora não responde
    let restBackoffMs = REST_BASE_MS;
    const POLL_MS = 3_000; // checagem barata da linha do banco; a leitura REST respeita nextRestAt acima
    const PUSH_FRESH_MS = 8_000; // com push recente o polling vira só rede de segurança e fica quieto

    // 2026-12-20: assinatura da última lista de pendentes. Sem isso, cada push (vários por segundo) criava um array novo
    // e re-renderizava o provedor inteiro, mesmo sem nenhuma ordem pendente mudar.
    let lastPendingOrdersSig = '';
    const applyLiveState = (positions: any[], accountInfo: any) => {
      logic.syncPositionsFromMT5(positions);
      // Ordens pendentes só vêm do relay (push). Leitura REST de reserva não as traz: nesse caso mantém a última lista.
      if (Array.isArray(accountInfo?.pendingOrders)) {
        const sig = JSON.stringify(accountInfo.pendingOrders);
        if (sig !== lastPendingOrdersSig) {
          lastPendingOrdersSig = sig;
          setLivePendingOrders(accountInfo.pendingOrders);
        }
      }
      if (accountInfo && Number.isFinite(Number(accountInfo.balance))) {
        const eq = Number(accountInfo.equity ?? accountInfo.balance);
        if (Number.isFinite(eq)) setLiveAccountEquity(eq);
        setLiveAccountBalance(Number(accountInfo.balance));
        logic.updatePortfolioFromMT5({
          balance: Number(accountInfo.balance),
          equity: Number(accountInfo.equity ?? accountInfo.balance),
        });
      }
    };

    // 🔴 2026-11-03 (Cleber: "o delay tem que ser muito baixo"): o streaming-relay grava posições/saldo reais em
    // `live_account_state` a cada mudança que a MetaAPI empurra (<1s do terminal MT5), e o Realtime entrega aqui na hora.
    // RLS: só o dono da conta enxerga a linha. O polling abaixo só roda quando NÃO chega push (ver PUSH_FRESH_MS).
    // Nome único por execução do efeito + try/catch: com o mesmo nome, uma re-execução do efeito (as deps mudam) pegava o canal
    // antigo ainda não removido e `.on()` lançava "cannot add callbacks after subscribe()", derrubando o efeito inteiro --
    // inclusive o polling de reserva, e nenhuma posição aparecia. O push nunca pode impedir o polling de rodar.
    let channel: ReturnType<typeof supabase.channel> | null = null;
    try {
      channel = supabase
        .channel(`live-account-state-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'live_account_state' }, (payload: any) => {
          const row = payload?.new;
          if (cancelled || !row || !Array.isArray(row.positions)) return;
          lastPushAt = Date.now();
          applyLiveState(row.positions, row.account_info);
        })
        .subscribe();
    } catch (err) {
      console.warn('[TradingContext] Push de posições indisponível, usando só polling:', err);
    }

    const pollLivePositions = async () => {
      if (inFlight) return;
      inFlight = true; // chamadas à corretora levam 1-3s (às vezes 10s+): nunca empilhar uma em cima da outra
      try {
        // 1) Lê a linha do relay direto do banco (~100ms). Reaplica SEMPRE, mesmo sem mudança: outro código pode ter apagado as
        // posições da tela (o push só dispara quando algo muda no MT5, então nada as repunha). Linha recente = relay vivo.
        const { data: liveRow } = await supabase
          .from('live_account_state')
          .select('positions, account_info, updated_at')
          .limit(1)
          .maybeSingle();
        if (cancelled) return;
        if (liveRow && Array.isArray(liveRow.positions) && Date.now() - new Date(liveRow.updated_at).getTime() < 90_000) {
          lastPushAt = Date.now();
          applyLiveState(liveRow.positions, liveRow.account_info);
          return;
        }
        // 2) Relay fora do ar / linha velha: REST na corretora. Com backoff: cada leitura REST pesa na conta
        // MetaAPI compartilhada, então, se falhar, espera cada vez mais (15s → 60s) em vez de martelar a cada 3s.
        if (Date.now() < nextRestAt) return;
        const { getPositionsOrThrow, getAccountInfoOrThrow } = await import('../services/BrokerClient');
        const [positions, accountInfo] = await Promise.all([
          getPositionsOrThrow(),
          getAccountInfoOrThrow(),
        ]);
        if (cancelled) return;
        applyLiveState(positions, accountInfo);
        restBackoffMs = REST_BASE_MS;
        nextRestAt = Date.now() + REST_BASE_MS;
      } catch (err) {
        restBackoffMs = Math.min(restBackoffMs * 2, REST_MAX_MS);
        nextRestAt = Date.now() + restBackoffMs;
        console.warn('[TradingContext] Falha ao reconciliar posições LIVE (mantendo último estado):', err);
      } finally {
        inFlight = false;
      }
    };

    pollLivePositions();
    const poll = setInterval(pollLivePositions, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(poll);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [isLiveConnected, logic.syncPositionsFromMT5, logic.updatePortfolioFromMT5]);

  // Desconectar da corretora real NÃO é o mesmo que `switchToDemoMode` acima:
  // aquele reseta a sessão DEMO pra $100 (semântica de "começar do zero",
  // usada pelo botão de reset explícito). Aqui a sessão DEMO nunca foi
  // desmontada -- ficou hidratada em segundo plano o tempo todo (ver
  // hidratação em useApexLogic, roda sempre que executionMode==='DEMO', que
  // é o valor que esse campo sempre teve desde que a execução real virou
  // dinâmica). Desconectar só remove a credencial e deixa a sessão DEMO já
  // carregada (saldo/posições) aparecer -- pedido explícito do Cleber pra
  // não "entrar numa tela de demo zerada".
  const disconnectLive = useCallback(async () => {
    if (isDisconnectingLive) return;
    setIsDisconnectingLive(true);
    try {
      const result = await deleteBrokerCredentials();
      if (result.success) {
        setIsLiveConnected(false);
        logic.setExecutionMode('DEMO');
        if (typeof window !== 'undefined') {
          localStorage.setItem('neural_execution_mode', 'DEMO');
        }
        toast.success('Desconectado da corretora', { description: 'Voltando pro modo DEMO — sessão anterior mantida.' });
        // 2026-12-02 (Cleber): nada da conta real pode ficar na tela do DEMO -- recarrega pra hidratar o DEMO limpo.
        if (typeof window !== 'undefined') setTimeout(() => window.location.reload(), 800);
      } else {
        toast.error('Falha ao desconectar', { description: 'Tente de novo em alguns segundos.' });
      }
    } catch (error) {
      toast.error('Falha ao desconectar', { description: error instanceof Error ? error.message : 'Erro desconhecido' });
    } finally {
      setIsDisconnectingLive(false);
    }
  }, [isDisconnectingLive, logic.setExecutionMode]);
  
  const panicClose = useCallback(async () => {
    logic.forceCloseAll();
  }, [logic.forceCloseAll]);
  
  const applyCommission = useCallback((percentage: number) => {
    // Legacy function - no-op for now
  }, []);
  
  // 2026-08-18: reset iniciado pelo USUÁRIO — só DEMO. `resetLogic` zera o saldo pra
  // $100, apaga o histórico e sai do Safe Mode: semântica de conta de treino, sem
  // sentido sobre dinheiro real (em LIVE o saldo vem da corretora via MetaAPI, não de
  // um default local). O botão já fica escondido em LIVE (AITrader.tsx) e Funds.tsx já
  // tinha guarda equivalente — esta é a barreira de verdade, no caminho único que a UI
  // usa, pra que esconder o botão não seja a única proteção.
  // NOTA: `switchToDemoMode` chama `logic.resetLogic()` direto de propósito, sem passar
  // por aqui — lá o reset é justamente o efeito desejado, e o estado de executionMode
  // ainda não propagou no instante da chamada.
  const resetPortfolio = useCallback((balance: number) => {
    if (logic.executionMode !== 'DEMO') {
      toast.error('Reinicialização Total é exclusiva do modo DEMO', {
        description: 'Em conta real o saldo vem da corretora. Para sair do Safe Mode sem mexer no saldo, use o botão "Sair" no card de risco.'
      });
      return;
    }
    logic.resetLogic();
  }, [logic.resetLogic, logic.executionMode]);
  
  const closeHedgedPositions = useCallback(() => {
    // Legacy function - no-op for now
  }, []);
  
  const value: TradingContextType = useMemo(() => ({
    // State from useApexLogic
    isActive: logic.isActive,
    isPaused: logic.isPaused,
    activeOrders: logic.activeOrders,
    orderHistory: logic.orderHistory,
    portfolio: logic.portfolio,
    recentLogs: logic.recentLogs,
    houseStats: logic.houseStats,
    performanceMetrics: logic.performanceMetrics,
    healthStatus: logic.healthStatus,
    aiConfig: logic.aiConfig,
    mt5Credentials: logic.mt5Credentials,
    executionMode: logic.executionMode,
    isConnectedToMT5: logic.isConnectedToMT5,
    mt5AccountId: logic.mt5AccountId,
    isSafeMode: logic.isSafeMode,
    safeModeReason: logic.safeModeReason,
    candlesSinceLastTrade: logic.candlesSinceLastTrade,
    maxCandlesBeforeForceEntry: logic.maxCandlesBeforeForceEntry,
    equityHistory: logic.equityHistory,
    lastPositionSyncAt: logic.lastPositionSyncAt,

    // Actions from useApexLogic
    startLogic: logic.startLogic,
    stopLogic: logic.stopLogic,
    pauseLogic: logic.pauseLogic,
    resumeLogic: logic.resumeLogic,
    resetLogic: logic.resetLogic,
    forceCloseAll: logic.forceCloseAll,
    openManualPosition: logic.openManualPosition,
    recordLiveManualPosition: logic.recordLiveManualPosition,
    closeManualPosition: logic.closeManualPosition,
    setOpenPositionStop: logic.setOpenPositionStop,
    setOpenPositionTarget: logic.setOpenPositionTarget,
    clearOpenPositionLevel: logic.clearOpenPositionLevel,
    closeLiveManualPosition: logic.closeLiveManualPosition,
    pendingOrders: logic.pendingOrders,
    openManualPendingOrder: logic.openManualPendingOrder,
    cancelManualPendingOrder: logic.cancelManualPendingOrder,
    updateManualPendingOrderPrice: logic.updateManualPendingOrderPrice,
    updateManualPendingOrder: logic.updateManualPendingOrder,
    checkPendingOrderTriggers: logic.checkPendingOrderTriggers,
    updateAIConfig: logic.updateAIConfig,
    aiConfigSyncedAt: logic.aiConfigSyncedAt,
    aiConfigSyncError: logic.aiConfigSyncError,
    connectToMT5: logic.connectToMT5,
    disconnectFromMT5: logic.disconnectFromMT5,
    disableSafeMode: logic.disableSafeMode,
    updateCandleCounter: logic.updateCandleCounter,
    updateMaxCandlesBeforeForceEntry: logic.updateMaxCandlesBeforeForceEntry,
    updateBalance: logic.updateBalance,
    updatePortfolioFromMT5: logic.updatePortfolioFromMT5,
    syncPositionsFromMT5: logic.syncPositionsFromMT5,
    setExecutionMode: logic.setExecutionMode,
    switchToDemoMode,
    isLiveConnected,
    isLiveStatusKnown,
    liveAccountEquity,
    liveAccountBalance,
    livePendingOrders,
    isDisconnectingLive,
    disconnectLive,

    // Legacy compatibility
    status: logic.isActive ? 'running' : 'idle',
    toggleAI,
    tradeHistory: logic.orderHistory,
    config: logic.aiConfig,
    setConfig,
    riskProfile: logic.aiConfig.riskProfile,
    setRiskProfile,
    assetSelectionMode,
    setAssetSelectionMode,
    selectedAsset,
    setSelectedAsset: setSelectedAssetPersistent,
    dashboardActiveSymbol,
    setDashboardActiveSymbol,
    dashboardScoreResult,
    setDashboardScoreResult,
    syncWallet,
    panicClose,
    applyCommission,
    resetPortfolio,
    closeHedgedPositions,
    liveAlertStageEnabled,
    setLiveAlertStageEnabled: setLiveAlertStageEnabledPersistent,
    liveAlerts: liveAlertStage.alerts,
    tradeConfirmationStageEnabled,
    setTradeConfirmationStageEnabled: setTradeConfirmationStageEnabledPersistent,
    pendingTradeConfirmations: tradeConfirmationStage.pending,
    tradeConfirmationHistory: tradeConfirmationStage.history,
    approveTradeConfirmation: tradeConfirmationStage.approve,
    rejectTradeConfirmation: tradeConfirmationStage.reject,
    autoExecutionStageEnabled,
    setAutoExecutionStageEnabled: setAutoExecutionStageEnabledPersistent,
    autoExecutionHistory: autoExecutionStage.history,
    fullSizeExecutionStageEnabled,
    setFullSizeExecutionStageEnabled: setFullSizeExecutionStageEnabledPersistent,
    fullSizeExecutionHistory: fullSizeExecutionStage.history,
  }), [
    logic.isActive,
    logic.isPaused,
    logic.activeOrders,
    logic.orderHistory,
    logic.portfolio,
    logic.recentLogs,
    logic.houseStats,
    logic.performanceMetrics,
    logic.healthStatus,
    logic.aiConfig,
    logic.mt5Credentials,
    logic.executionMode,
    logic.isConnectedToMT5,
    logic.mt5AccountId,
    logic.isSafeMode,
    logic.safeModeReason,
    logic.candlesSinceLastTrade,
    logic.maxCandlesBeforeForceEntry,
    logic.equityHistory,
    logic.lastPositionSyncAt,
    logic.startLogic,
    logic.stopLogic,
    logic.pauseLogic,
    logic.resumeLogic,
    logic.resetLogic,
    logic.forceCloseAll,
    logic.openManualPosition,
    logic.recordLiveManualPosition,
    logic.closeManualPosition,
    logic.setOpenPositionStop,
    logic.setOpenPositionTarget,
    logic.clearOpenPositionLevel,
    logic.closeLiveManualPosition,
    logic.pendingOrders,
    logic.openManualPendingOrder,
    logic.cancelManualPendingOrder,
    logic.updateManualPendingOrderPrice,
    logic.updateManualPendingOrder,
    logic.checkPendingOrderTriggers,
    logic.updateAIConfig,
    logic.aiConfigSyncedAt,
    logic.aiConfigSyncError,
    logic.connectToMT5,
    logic.disconnectFromMT5,
    logic.disableSafeMode,
    logic.updateCandleCounter,
    logic.updateMaxCandlesBeforeForceEntry,
    logic.updateBalance,
    logic.updatePortfolioFromMT5,
    logic.syncPositionsFromMT5,
    logic.setExecutionMode,
    switchToDemoMode,
    isLiveConnected,
    isLiveStatusKnown,
    liveAccountEquity,
    liveAccountBalance,
    livePendingOrders,
    isDisconnectingLive,
    disconnectLive,
    toggleAI,
    setConfig,
    setRiskProfile,
    assetSelectionMode,
    setAssetSelectionMode,
    selectedAsset,
    setSelectedAssetPersistent,
    dashboardActiveSymbol,
    dashboardScoreResult,
    syncWallet,
    panicClose,
    applyCommission,
    resetPortfolio,
    closeHedgedPositions,
    liveAlertStageEnabled,
    setLiveAlertStageEnabledPersistent,
    liveAlertStage.alerts,
    tradeConfirmationStageEnabled,
    setTradeConfirmationStageEnabledPersistent,
    tradeConfirmationStage.pending,
    tradeConfirmationStage.history,
    tradeConfirmationStage.approve,
    tradeConfirmationStage.reject,
    autoExecutionStageEnabled,
    setAutoExecutionStageEnabledPersistent,
    autoExecutionStage.history,
    fullSizeExecutionStageEnabled,
    setFullSizeExecutionStageEnabledPersistent,
    fullSizeExecutionStage.history,
  ]);

  return (
    <TradingContext.Provider value={value}>
      {children}
    </TradingContext.Provider>
  );
};

export const useTradingContext = () => {
  const context = useContext(TradingContext);
  if (!context) {
    // 🔥 DETECTAR SE É ERRO DE CACHE ANTIGO
    const isOldCacheError = typeof window !== 'undefined' && 
      (window.location.href.includes('ai-trader') || 
       document.querySelector('[data-view="ai-trader"]'));
    
    if (isOldCacheError) {
      console.error(`
╔════════════════════════════════════════════════════════════╗
║  🔥 ERRO DE CACHE DETECTADO!                              ║
║                                                            ║
║  Seu navegador está usando código ANTIGO em cache.        ║
║                                                            ║
║  SOLUÇÃO:                                                  ║
║  Mac: Cmd + Shift + R                                     ║
║  Windows: Ctrl + Shift + R                                ║
║                                                            ║
║  Isso forçará o download da versão mais recente.          ║
╚════════════════════════════════════════════════════════════╝
      `);
    }
    
    throw new Error('useTradingContext must be used within an ApexTradingProvider');
  }
  return context;
};