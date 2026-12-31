import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ShieldAlert, Loader2, Link2Off, Settings2, X, Zap, Target, AlertTriangle, Layers } from 'lucide-react';
import { toast } from 'sonner';

import { useTradingContext } from '../../contexts/TradingContext';
import { OpenPositionsSummary } from '../chart/OpenPositionsSummary';
import { BrokerLinkBadge } from './BrokerLinkBadge';
import { getAssetBySymbol } from '../../config/assetDatabase';
import { getContractSpec } from '../../../config/contractSpecs';
import { formatPrice } from '../../utils/priceFormatter';
import { subscribeToSymbol, subscribeToRealtimePrice } from '../../services/RealMarketDataService';
import {
  createMarketBuyOrder,
  createMarketSellOrder,
  createLimitBuyOrder,
  createLimitSellOrder,
  createStopBuyOrder,
  createStopSellOrder,
  createStopLimitBuyOrder,
  createStopLimitSellOrder,
} from '../../services/BrokerClient';
import { LIVE_ALERT_DISCLAIMER } from '../../modules/liveAlertStage/useLiveAlertStage';
import { useAnimatedNumber } from '../../hooks/useAnimatedNumber';
import { computePriceMagnitudePnl, type PendingOrderVisual } from '../../hooks/useApexLogic';
import { calculateRoundTripCost } from '../../services/risk/ExecutionCost';
import { evaluateManualOrder, readStochastics, logGuardDecision, type GuardFinding } from '../../services/risk/manualOrderGuard';

type Side = 'BUY' | 'SELL';
type OrderType = 'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT';

interface OrderTicketProps {
  symbol: string;
  currentPrice: number | null;
  /** 'dock' = faixa de celular abaixo do gráfico; a ficha completa abre como painel. */
  variant?: 'floating' | 'dock';
  onCollapse?: () => void;
}

// 🆕 P&L de posição aberta atualiza a cada 1s (loop em useApexLogic.ts), mas sem
// nenhuma suavização o número saltava direto de um valor pro outro -- "duro",
// bem diferente da sensação contínua do TradingView. Interpola visualmente entre
// os valores recebidos (ver useAnimatedNumber.ts), sem mexer no pipeline de dados.
// 🐛 FIX 2026-09-05 (achado do Cleber: boleta de posição de notional
// pequeno, ex. 1 lote XLMUSD ~$0.18, mostrava PnL "-0.00" mesmo com preço
// já tendo andado -- 2 casas fixas arredondava qualquer PnL real abaixo de
// meio centavo pra zero). Mais casas só quando o valor é genuinamente
// pequeno, mesmo raciocínio do fix em ChartView.tsx/MarketScoreBoard.tsx.
function AnimatedPnl({ value, className }: { value: number; className: string }) {
  const animated = useAnimatedNumber(value);
  const precision = Math.abs(animated) > 0 && Math.abs(animated) < 0.01 ? 4 : 2;
  return (
    <span className={className}>
      {animated >= 0 ? '+' : ''}{animated.toFixed(precision)}
    </span>
  );
}

const ORDER_TYPE_TABS: { type: OrderType; label: string; icon: typeof Zap }[] = [
  { type: 'MARKET', label: 'Execução de Mercado', icon: Zap },
  { type: 'LIMIT', label: 'Ordem Limit', icon: Target },
  { type: 'STOP', label: 'Ordem Stop', icon: AlertTriangle },
  { type: 'STOP_LIMIT', label: 'Ordem Stop Limit', icon: Layers },
];

/**
 * Boleta de ordem, ancorada dentro do gráfico (canto superior direito, estilo
 * "one-click trading" de terminal profissional — MT5/cTrader). Recolhida:
 * barra compacta SELL/BUY a mercado com stepper de volume. Expandida: ficha
 * completa com abas de tipo de ordem (Execução de Mercado / Limit / Stop /
 * Stop Limit), mesmo vocabulário do "New Order" do MT5.
 *
 * DEMO: mercado e limit/stop são reais (posição/ordem virtual persistida,
 * monitorada por preço real na tela — ver checkPendingOrderTriggers em
 * useApexLogic.ts). Stop Limit não tem equivalente DEMO (exigiria simular uma
 * segunda perna de preço-limite sem dado de profundidade real — decisão de
 * não fabricar) — só funciona em LIVE, onde é a própria MetaAPI que resolve.
 * LIVE: todos os 4 tipos são reais via BrokerClient/MetaAPI, mesma rota que
 * já valida risco fail-closed no servidor.
 */
export function OrderTicket({ symbol, currentPrice, variant = 'floating', onCollapse }: OrderTicketProps) {
  const dock = variant === 'dock';
  const { isLiveConnected, isLiveStatusKnown, portfolio, activeOrders, orderHistory, aiConfig, openManualPosition, recordLiveManualPosition, openManualPendingOrder, closeManualPosition, setOpenPositionStop, setOpenPositionTarget, closeLiveManualPosition, setSelectedAsset, pendingOrders, cancelManualPendingOrder, updateManualPendingOrder } = useTradingContext();
  const [closingTradeId, setClosingTradeId] = useState<string | null>(null);

  // 🆕 2026-09-14 (pedido do Cleber: "modo edição de ordem pendurada") —
  // id da ordem pendente em edição na ficha (null = nenhuma) + campos de
  // texto do formulário de edição, mesmo padrão de texto-bruto-editável do
  // volume acima (edita string livre, só valida/aplica no Salvar).
  const [editingPendingId, setEditingPendingId] = useState<string | null>(null);
  const [editTriggerPrice, setEditTriggerPrice] = useState('');
  const [editStopLoss, setEditStopLoss] = useState('');
  const [editTakeProfit, setEditTakeProfit] = useState('');
  const [editVolume, setEditVolume] = useState('');

  const asset = useMemo(() => getAssetBySymbol(symbol), [symbol]);
  const contractSpec = useMemo(() => getContractSpec(symbol), [symbol]);

  // 🔴 2026-09-09 (pedido explícito do Cleber: fechar posição real pela
  // boleta): posições deste símbolo, DEMO ou LIVE — `activeOrders` já é
  // sincronizado a partir de `ai_trades` pra ambos os modos (ver
  // `recordLiveManualPosition`/reconcile() em useApexLogic.ts). Fechamento
  // real usa `closeLiveManualPosition` (chama a corretora de verdade);
  // fechamento DEMO continua em `closeManualPosition` (simulado).
  const symbolPositions = useMemo(
    () => activeOrders.filter((o) => o.symbol === symbol),
    [activeOrders, symbol],
  );

  // 🆕 2026-09-14: ordens pendentes (Limit/Stop, DEMO) deste símbolo — só
  // existiam antes via linha arrastável no gráfico (mover preço) ou clique
  // direito (cancelar), sem lista nem edição de SL/TP/volume na própria
  // ficha. Pedido explícito do Cleber: "modo edição de ordem pendurada".
  const symbolPendingOrders = useMemo(
    () => pendingOrders.filter((o) => o.symbol === symbol),
    [pendingOrders, symbol],
  );

  function startEditPendingOrder(order: PendingOrderVisual) {
    setEditingPendingId(order.id);
    setEditTriggerPrice(String(order.triggerPrice));
    setEditStopLoss(order.stopLoss != null ? String(order.stopLoss) : '');
    setEditTakeProfit(order.takeProfit != null ? String(order.takeProfit) : '');
    setEditVolume(String(order.volume));
  }

  function cancelEditPendingOrder() {
    setEditingPendingId(null);
  }

  function saveEditPendingOrder(orderId: string) {
    if (currentPrice == null) {
      toast.error('Aguardando preço do ativo…');
      return;
    }
    const trigger = Number(editTriggerPrice.replace(',', '.'));
    const sl = editStopLoss.trim() === '' ? null : Number(editStopLoss.replace(',', '.'));
    const tp = editTakeProfit.trim() === '' ? null : Number(editTakeProfit.replace(',', '.'));
    const vol = Number(editVolume.replace(',', '.'));
    const result = updateManualPendingOrder(orderId, {
      triggerPrice: trigger > 0 ? trigger : undefined,
      stopLoss: sl != null && sl > 0 ? sl : null,
      takeProfit: tp != null && tp > 0 ? tp : null,
      volume: vol > 0 ? vol : undefined,
    }, currentPrice);
    if (result.success) {
      toast.success('Ordem pendente atualizada');
      setEditingPendingId(null);
    } else {
      toast.error('Não foi possível editar a ordem', { description: result.error });
    }
  }

  function handleCancelPendingOrder(orderId: string) {
    cancelManualPendingOrder(orderId);
    toast.success('Ordem pendente cancelada');
    if (editingPendingId === orderId) setEditingPendingId(null);
  }

  // 🛡️ Total das posições abertas (todos os ativos): a linha no gráfico só existe
  // no ativo da própria posição, então a boleta é onde o risco aberto em outro
  // símbolo continua visível (borda âmbar) e a um clique de distância.
  // Cada informação uma vez só: com uma única posição, deste ativo, a linha dela
  // abaixo já diz tudo e o total não aparece.
  const openSummary = (activeOrders.length > 1 || activeOrders.some((o) => o.symbol !== symbol)) && (
    <OpenPositionsSummary orders={activeOrders} selectedSymbol={symbol} onSelectSymbol={setSelectedAsset} />
  );

  // 🆕 2026-10-15: stop numa posição JÁ aberta (a linha desenhada no gráfico não é ordem -- ver setOpenPositionStop).
  const [stopEditId, setStopEditId] = useState<string | null>(null);
  const [stopEditText, setStopEditText] = useState('');

  function startStopEdit(posId: string, currentSl: number, slIsReal?: boolean) {
    setStopEditId(posId);
    setStopEditText(slIsReal && currentSl > 0 ? String(currentSl) : '');
  }

  function saveStopEdit(posId: string) {
    if (currentPrice == null) {
      toast.error('Aguardando preço do ativo…');
      return;
    }
    const value = Number(stopEditText.replace(',', '.'));
    const result = setOpenPositionStop(posId, value, currentPrice);
    if (result.success) {
      // posição real: o aviso de sucesso/falha vem quando a corretora (MT5) responder
      if (!result.live) toast.success('Stop definido', { description: `${symbol} @ ${formatPrice(value, symbol)} — o motor passa a executá-lo` });
      setStopEditId(null);
    } else {
      toast.error('Stop recusado', { description: result.error });
    }
  }

  // 🔴 2026-10-21: ALVO digitado numa posição já aberta (antes só dava para arrastar a linha). Mesmo padrão do stop.
  const [targetEditId, setTargetEditId] = useState<string | null>(null);
  const [targetEditText, setTargetEditText] = useState('');

  function saveTargetEdit(posId: string) {
    if (currentPrice == null) {
      toast.error('Aguardando preço do ativo…');
      return;
    }
    const value = Number(targetEditText.replace(',', '.'));
    const result = setOpenPositionTarget(posId, value, currentPrice);
    if (result.success) {
      if (!result.live) toast.success('Alvo definido', { description: `${symbol} @ ${formatPrice(value, symbol)} — o motor fecha a posição quando o preço chegar` });
      setTargetEditId(null);
    } else {
      toast.error('Alvo recusado', { description: result.error });
    }
  }

  function renderTargetControl(pos: (typeof symbolPositions)[number]) {
    if (targetEditId === pos.id) {
      return (
        <span className="flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={targetEditText}
            onChange={(e) => setTargetEditText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') saveTargetEdit(pos.id); if (e.key === 'Escape') setTargetEditId(null); }}
            placeholder={pos.side === 'SHORT' ? 'abaixo do preço' : 'acima do preço'}
            className="w-20 rounded bg-white/10 px-1 py-0.5 text-[9px] font-mono text-white outline-none"
          />
          <button type="button" onClick={() => saveTargetEdit(pos.id)} className="text-[9px] font-bold px-1.5 py-1 rounded bg-emerald-600 text-white hover:bg-emerald-500">OK</button>
        </span>
      );
    }
    const hasTarget = pos.tpIsReal && pos.tp > 0;
    return (
      <button
        type="button"
        onClick={() => { setTargetEditId(pos.id); setTargetEditText(hasTarget ? String(pos.tp) : ''); }}
        className={`text-[9px] font-bold px-2 py-1 rounded transition-colors ${hasTarget ? 'bg-white/5 text-slate-300 hover:bg-white/10' : 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'}`}
        title={hasTarget ? `Alvo em ${formatPrice(pos.tp, symbol)} — clique para mover` : 'Posição SEM alvo — clique para definir'}
      >
        {hasTarget ? 'Alvo ✓' : 'Sem alvo'}
      </button>
    );
  }

  function renderStopControl(pos: (typeof symbolPositions)[number]) {
    if (stopEditId === pos.id) {
      return (
        <span className="flex items-center gap-1">
          <input
            type="text"
            inputMode="decimal"
            autoFocus
            value={stopEditText}
            onChange={(e) => setStopEditText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') saveStopEdit(pos.id); if (e.key === 'Escape') setStopEditId(null); }}
            placeholder={pos.side === 'SHORT' ? 'acima do preço' : 'abaixo do preço'}
            className="w-20 rounded bg-white/10 px-1 py-0.5 text-[9px] font-mono text-white outline-none"
          />
          <button type="button" onClick={() => saveStopEdit(pos.id)} className="text-[9px] font-bold px-1.5 py-1 rounded bg-amber-600 text-white hover:bg-amber-500">OK</button>
        </span>
      );
    }
    const hasStop = pos.slIsReal && pos.sl > 0;
    return (
      <button
        type="button"
        onClick={() => startStopEdit(pos.id, pos.sl, pos.slIsReal)}
        className={`text-[9px] font-bold px-2 py-1 rounded transition-colors ${hasStop ? 'bg-white/5 text-slate-300 hover:bg-white/10' : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'}`}
        title={hasStop ? `Stop em ${formatPrice(pos.sl, symbol)} — clique para mover` : 'Posição SEM stop — clique para definir'}
      >
        {hasStop ? 'Stop ✓' : 'Sem stop'}
      </button>
    );
  }

  async function handleClosePosition(tradeId: string, brokerPositionId?: string | null) {
    if (brokerPositionId) {
      setClosingTradeId(tradeId);
      try {
        const result = await closeLiveManualPosition(tradeId);
        if (result.success) {
          toast.success('Posição real fechada', { description: `${symbol} na corretora` });
        } else {
          toast.error('Falha ao fechar na corretora', { description: result.error });
        }
      } finally {
        setClosingTradeId(null);
      }
      return;
    }
    if (currentPrice == null) return;
    closeManualPosition(tradeId, currentPrice);
    toast.success('Posição fechada', { description: `${symbol} @ ${formatPrice(currentPrice, symbol)}` });
  }

  const [expanded, setExpanded] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>('MARKET');
  const [volume, setVolume] = useState<number>(asset ? asset.minLot : 0.01);
  // 🆕 FIX: campo de volume digitável (era um <span> só de leitura, só dava pra
  // mudar a quantidade clicando nas setinhas). `volumeInputText` é o texto bruto
  // que o usuário está digitando (pode estar temporariamente inválido/incompleto,
  // ex: "1." ou vazio, enquanto ele ainda está escrevendo); `volume` (numérico)
  // só é atualizado quando o texto já parseia pra um número válido -- mantidos
  // separados de propósito, sincronizar direto de `volume` reformataria o texto
  // a cada tecla e atrapalharia a digitação.
  const [volumeInputText, setVolumeInputText] = useState<string>(String(asset ? asset.minLot : 0.01));

  function handleVolumeInputChange(raw: string) {
    setVolumeInputText(raw);
    const normalized = raw.trim().replace(',', '.');
    if (normalized === '') return;
    const parsed = Number(normalized);
    if (Number.isFinite(parsed) && parsed > 0) {
      setVolume(parsed);
    }
  }

  // 🐛 FIX: `volume` só era inicializado uma vez, no mount — trocar de ativo no
  // gráfico (ex: BTCUSD minLot 0.01 → SPX500 minLot 0.1) deixava o volume fora
  // do range do NOVO ativo sem nenhum aviso. `volumeValid` virava false,
  // `canTrade` virava false, e o clique em COMPRAR/VENDER simplesmente não
  // fazia nada — sem toast, sem erro, porque o botão nem chegava a disparar
  // o handler (disabled). Resincroniza sempre que o ativo muda.
  React.useEffect(() => {
    if (!asset) return;
    setVolume((v) => {
      const next = Math.min(asset.maxLot, Math.max(asset.minLot, v));
      setVolumeInputText(next.toFixed(2));
      return next;
    });
  }, [asset]);
  const [triggerPrice, setTriggerPrice] = useState('');
  const [stopLimitPrice, setStopLimitPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('0.00');
  const [takeProfit, setTakeProfit] = useState('0.00');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState<Side | null>(null);

  // 🐛 FIX 2026-09-14 (Cleber: "não dá pra adicionar ordem limit/stop/stop
  // limit em DEMO"): o campo de gatilho só mostrava o preço atual como
  // PLACEHOLDER (cinza, nunca vira valor real) — o campo ficava vazio de
  // verdade até o usuário digitar algo. Clicar em Comprar/Vender sem editar
  // o campo (parecia já preenchido, visualmente idêntico ao valor) sempre
  // batia em "Informe o preço de gatilho da ordem", sem nenhuma pista de
  // que o campo estava realmente vazio. Agora pré-preenche com o preço
  // atual ao trocar pra uma aba que precisa de gatilho — mesmo
  // comportamento do MT5 (abre a ficha já com o preço de referência,
  // editável). Só preenche se o campo ainda está vazio, pra não sobrescrever
  // o que o usuário já digitou ao trocar de aba e voltar.
  React.useEffect(() => {
    if ((orderType === 'LIMIT' || orderType === 'STOP' || orderType === 'STOP_LIMIT') && !triggerPrice && currentPrice != null) {
      setTriggerPrice(String(currentPrice));
    }
  }, [orderType, currentPrice]);

  // 🔴 FIX 2026-11-03 (Cleber: "abri uma posição no modo live pela
  // plataforma e ela não abriu no MetaTrader"): a boleta decidia DEMO/LIVE
  // pelo `executionMode` do contexto -- campo legado que nada no client seta
  // mais pra 'LIVE' (ver TradingContext.tsx). Com a corretora conectada e o
  // Header mostrando LIVE, toda ordem caía no ramo DEMO: só gravava em
  // `ai_trades` da sessão DEMO, nunca chegava no MT5. O modo agora vem da
  // mesma fonte de verdade do Header e do motor (`broker_credentials`).
  // Enquanto essa resposta não chega, a ordem fica bloqueada -- melhor travar
  // 1-2s do que mandar pro DEMO uma ordem que o usuário acha que é real.
  const executionMode: 'DEMO' | 'LIVE' = isLiveConnected ? 'LIVE' : 'DEMO';

  const step = asset?.minLot ?? 0.01;
  const volumeValid = asset ? volume > 0 && volume >= asset.minLot && volume <= asset.maxLot : volume > 0;

  const slNum = Number(stopLoss.replace(',', '.'));
  const tpNum = Number(takeProfit.replace(',', '.'));
  const slSet = slNum > 0;
  const tpSet = tpNum > 0;
  const triggerNum = Number(triggerPrice.replace(',', '.'));
  const stopLimitNum = Number(stopLimitPrice.replace(',', '.'));

  const isPending = orderType === 'LIMIT' || orderType === 'STOP';
  const isStopLimit = orderType === 'STOP_LIMIT';
  const demoStopLimitUnsupported = isStopLimit && executionMode === 'DEMO';

  function directionValid(side: Side): { ok: boolean; error?: string } {
    if (slSet) {
      const bad = side === 'BUY' ? slNum >= (currentPrice ?? Infinity) : slNum <= (currentPrice ?? 0);
      if (bad) return { ok: false, error: `Perda máxima inválida para ${side === 'BUY' ? 'compra' : 'venda'}` };
    }
    if (tpSet) {
      const bad = side === 'BUY' ? tpNum <= (currentPrice ?? 0) : tpNum >= (currentPrice ?? Infinity);
      if (bad) return { ok: false, error: `Lucro máximo inválido para ${side === 'BUY' ? 'compra' : 'venda'}` };
    }
    if ((isPending || isStopLimit) && !(triggerNum > 0)) {
      return { ok: false, error: 'Informe o preço de gatilho da ordem' };
    }
    if (isPending && currentPrice != null) {
      const isBuy = side === 'BUY';
      const aboveMarket = triggerNum > currentPrice;
      const ok = orderType === 'LIMIT' ? (isBuy ? !aboveMarket : aboveMarket) : (isBuy ? aboveMarket : !aboveMarket);
      if (!ok) {
        return {
          ok: false,
          error: `${orderType === 'LIMIT' ? 'Limit' : 'Stop'} de ${isBuy ? 'compra' : 'venda'} precisa estar ${
            (orderType === 'LIMIT') === isBuy ? 'abaixo' : 'acima'
          } do preço atual`,
        };
      }
    }
    if (isStopLimit && !(stopLimitNum > 0)) {
      return { ok: false, error: 'Informe o preço-limite da ordem stop limit' };
    }
    return { ok: true };
  }

  // 🔴 FIX 2026-08-28 (auditoria do bug de PnL 20x do NAS100, 27/08):
  // em DEMO a posição REAL que abre daqui usa `amountUsd = volume *
  // asset.lotSize * entryPrice` e depois `calculateEngineConsistentPnL`
  // (useApexLogic.ts) — nunca `contractSpec.tickValue`. Antes deste fix, a
  // prévia de risco/retorno mostrada AQUI, antes do clique, usava a
  // especificação de contrato futuro E-mini da CME (mesma raiz do bug do
  // NAS100), divergindo do valor que a posição de fato mostra depois de
  // aberta — mesmo símbolo, dois números diferentes. LIVE continua usando
  // `contractSpec` de propósito: ali é a MetaAPI/corretora real quem cobra
  // pelo tick, então o valor de contrato é o correto pra essa via.
  const roundTripCostUsd = useMemo(() => {
    if (executionMode !== 'DEMO' || !asset || !currentPrice || !(volume > 0)) return 0;
    return calculateRoundTripCost(symbol, volume * asset.lotSize * currentPrice, currentPrice).costUsd;
  }, [executionMode, asset, currentPrice, volume, symbol]);

  const riskUsd = useMemo(() => {
    if (!slSet || !currentPrice || !(volume > 0)) return null;
    const priceDelta = Math.abs(currentPrice - slNum);
    // Perda LÍQUIDA: o stop perde o movimento + o custo round-trip (o que de fato
    // é gravado no log). Só DEMO -- em LIVE quem cobra é a corretora.
    return computePriceMagnitudePnl(priceDelta, volume, asset, contractSpec, executionMode) + roundTripCostUsd;
  }, [slSet, currentPrice, slNum, volume, contractSpec, executionMode, asset, roundTripCostUsd]);

  const riskPercent = riskUsd != null && portfolio.balance > 0 ? (riskUsd / portfolio.balance) * 100 : null;

  const rewardUsd = useMemo(() => {
    if (!tpSet || !currentPrice || !(volume > 0)) return null;
    const priceDelta = Math.abs(tpNum - currentPrice);
    // Lucro LÍQUIDO do custo round-trip: o usuário só ganha depois de pagar o
    // spread, então a boleta mostra exatamente o que será registrado no log.
    return computePriceMagnitudePnl(priceDelta, volume, asset, contractSpec, executionMode) - roundTripCostUsd;
  }, [tpSet, currentPrice, tpNum, volume, contractSpec, executionMode, asset, roundTripCostUsd]);

  const marginEstimate = useMemo(() => {
    if (!currentPrice || !asset || !(volume > 0)) return null;
    const notional = volume * asset.lotSize * currentPrice;
    return asset.leverage > 0 ? notional / asset.leverage : notional;
  }, [currentPrice, asset, volume]);

  const brokerBlocked = !isLiveStatusKnown;
  const canTrade = currentPrice != null && volumeValid && !submitting && !brokerBlocked && !demoStopLimitUnsupported;

  // Motivo visível do bloqueio — nunca mais um botão desabilitado sem explicação
  // (foi exatamente isso que escondeu o bug do volume dessincronizado ao trocar
  // de ativo: clique não fazia nada, sem toast, sem pista nenhuma na tela).
  const blockedReason = !asset
    // 🐛 FIX 2026-08-03: faltava esse caso — a guarda de executeOrder já
    // checava `!asset`, mas blockedReason nunca cobria isso, então quando o
    // preço carregava (ex: BTCUSDT, que tem cotação via Binance só pro
    // gráfico) mas o ativo não existe no catálogo de trading (assetDatabase
    // só tem 'BTCUSD', sem T), o toast de erro caía no fallback genérico
    // "Motivo desconhecido" em vez de explicar o problema real.
    ? `Ativo desconhecido: ${symbol}`
    : currentPrice == null
    ? 'Aguardando preço do ativo…'
    : !volumeValid
      ? `Volume fora do intervalo permitido (${asset ? `${asset.minLot}–${asset.maxLot}` : '> 0'})`
      : brokerBlocked
        ? 'Verificando conexão com a corretora…'
        : demoStopLimitUnsupported
          ? 'Stop Limit indisponível em DEMO'
          : null;

  function adjustVolume(delta: number) {
    if (!asset) return;
    setVolume((v) => {
      const next = Number((v + delta).toFixed(8));
      const clamped = Math.min(asset.maxLot, Math.max(asset.minLot, next));
      setVolumeInputText(clamped.toFixed(2));
      return clamped;
    });
  }

  function resetOptionalFields() {
    setStopLoss('0.00');
    setTakeProfit('0.00');
    setTriggerPrice('');
    setStopLimitPrice('');
  }

  // 🆕 2026-10-15 — guarda-costas (ver services/risk/manualOrderGuard.ts):
  // alertas pendentes de confirmação do usuário. null = nenhum aberto.
  const [guardPrompt, setGuardPrompt] = useState<{ side: Side; findings: GuardFinding[] } | null>(null);

  function guardLogBase(side: Side) {
    return {
      symbol,
      side: (side === 'BUY' ? 'LONG' : 'SHORT') as 'LONG' | 'SHORT',
      orderType,
      executionMode,
      entryPrice: isPending || isStopLimit ? triggerNum : (currentPrice ?? 0),
      stopLoss: slSet ? slNum : undefined,
      takeProfit: tpSet ? tpNum : undefined,
      volume,
    };
  }

  async function runGuard(side: Side): Promise<GuardFinding[]> {
    const entryPrice = isPending || isStopLimit ? triggerNum : (currentPrice as number);
    // P&L realizado hoje no fuso de Brasília (sem horário de verão desde 2019).
    const todayBrt = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
    const dayStartMs = new Date(`${todayBrt}T00:00:00-03:00`).getTime();
    const dailyPnl = orderHistory
      .filter((t) => t.closedAt && t.closedAt >= dayStartMs)
      .reduce((acc, t) => acc + (t.currentProfit || 0), 0);
    const notional = asset ? volume * asset.lotSize * entryPrice : 0;
    const costUsd = asset && entryPrice > 0 ? calculateRoundTripCost(symbol, notional, entryPrice).costUsd : 0;
    const grossRewardUsd = tpSet ? computePriceMagnitudePnl(Math.abs(tpNum - entryPrice), volume, asset, contractSpec, executionMode) : null;
    const stoch = await readStochastics(symbol);
    return evaluateManualOrder({
      symbol,
      side: side === 'BUY' ? 'LONG' : 'SHORT',
      entryPrice,
      stopLoss: slSet ? slNum : undefined,
      takeProfit: tpSet ? tpNum : undefined,
      riskPercent,
      maxRiskPercent: aiConfig.riskPerTrade,
      costUsd,
      grossRewardUsd,
      balance: portfolio.balance,
      dailyPnl,
      dailyLossLimitPct: aiConfig.dailyLossLimit,
      executionMode,
      openPositions: activeOrders.map((o) => ({ symbol: o.symbol, side: o.side })),
      stoch: stoch.readings,
      stochUnavailable: stoch.unavailable,
      now: new Date(),
    });
  }

  function cancelGuardPrompt() {
    if (guardPrompt) void logGuardDecision({ ...guardLogBase(guardPrompt.side), findings: guardPrompt.findings, decision: 'CANCELADA' });
    setGuardPrompt(null);
  }

  function confirmGuardPrompt() {
    if (!guardPrompt) return;
    const { side, findings } = guardPrompt;
    setGuardPrompt(null);
    void executeOrder(side, { confirmedFindings: findings });
  }

  async function executeOrder(side: Side, opts?: { confirmedFindings?: GuardFinding[] }) {
    // Log explícito de diagnóstico — fica permanente (não é debug temporário):
    // é a única forma de saber, olhando o console, se o clique realmente
    // chegou até aqui e por que parou, sem precisar reproduzir o bug de novo.
    console.error('🟢[OrderTicket] executeOrder chamado', { side, symbol, orderType, executionMode, currentPrice, volume, canTrade, asset: !!asset });
    if (!currentPrice || !asset || !canTrade) {
      console.warn('[OrderTicket] executeOrder abortado — guarda inicial falhou', { currentPrice, asset: !!asset, canTrade, blockedReason });
      // 🐛 FIX 2026-08-03: os botões tinham `disabled={!canTrade}` — um botão
      // desabilitado NUNCA dispara onClick no DOM, então quando o preço
      // ainda não tinha carregado (comum logo após login, antes do primeiro
      // fetch terminar) o clique não produzia log nenhum, nem toast, nada —
      // exatamente o padrão "clico e não acontece nada" que se repetiu a
      // sessão inteira. Removido `disabled` dos botões (ver abaixo); agora
      // TODO clique passa por aqui e sempre dá algum feedback visível.
      toast.error('Não foi possível enviar a ordem', { description: blockedReason || 'Motivo desconhecido — tente novamente em alguns segundos.' });
      return;
    }
    const direction = directionValid(side);
    if (!direction.ok) {
      console.warn('[OrderTicket] executeOrder recusado por direção inválida', direction.error);
      toast.error('Ordem recusada', { description: direction.error });
      return;
    }

    // 🆕 2026-10-15 — guarda-costas: na 1ª passada confere a ordem; com
    // bloqueio ela não sai, com alerta só sai depois da 2ª confirmação
    // (confirmGuardPrompt chama executeOrder de novo com os alertas aceitos).
    if (!opts?.confirmedFindings) {
      setSubmitting(side);
      let findings: GuardFinding[];
      try {
        findings = await runGuard(side);
      } finally {
        setSubmitting(null);
      }
      const blocks = findings.filter((f) => f.severity === 'BLOQUEIO');
      if (blocks.length) {
        void logGuardDecision({ ...guardLogBase(side), findings, decision: 'BLOQUEADA' });
        toast.error('Ordem bloqueada pelo guarda-costas', { description: blocks.map((b) => b.text).join(' ') });
        return;
      }
      // 2026-10-16 (pedido do Cleber): os ALERTAS nao interrompem mais a boleta.
      // So o BLOQUEIO (limite de perda diaria, tratado acima) trava a ordem. Os
      // alertas continuam calculados e REGISTRADOS em manual_order_guard_log para
      // auditoria/analise, mas a ordem sai direto, sem a 2a confirmacao.
      void logGuardDecision({ ...guardLogBase(side), findings, decision: findings.length ? 'ENVIADA_COM_ALERTA' : 'ENVIADA_LIMPA' });
    } else {
      void logGuardDecision({ ...guardLogBase(side), findings: opts.confirmedFindings, decision: 'ENVIADA_COM_ALERTA' });
    }

    setSubmitting(side);
    try {
      // ── Execução a mercado ──
      if (orderType === 'MARKET') {
        if (executionMode === 'DEMO') {
          // Abre no preço do botão: compra no ask, venda no bid. Sem cotação real, no preço atual.
          const live = quote?.symbol === symbol ? quote : null;
          const result = openManualPosition({
            symbol,
            side: side === 'BUY' ? 'LONG' : 'SHORT',
            volume,
            entryPrice: live ? (side === 'BUY' ? live.ask : live.bid) : currentPrice,
            quote: live ? { closePrice: side === 'BUY' ? live.bid : live.ask, midPrice: currentPrice } : undefined,
            stopLoss: slSet ? slNum : undefined,
            takeProfit: tpSet ? tpNum : undefined,
          });
          console.error('🟢[OrderTicket] openManualPosition retornou', result);
          if (result.success) {
            toast.success(result.netted ? 'Posição contrária fechada/reduzida' : `${side === 'BUY' ? 'Compra' : 'Venda'} enviada`, {
              description: result.netted
                ? `${symbol} · ${volume} lote(s) @ ${formatPrice(currentPrice, symbol)} (DEMO, netting: a ordem contrária reduz a posição aberta)`
                : `${symbol} · ${volume} lote(s) @ ${formatPrice(currentPrice, symbol)} (DEMO)`,
            });
            resetOptionalFields();
          } else {
            toast.error('Ordem recusada', { description: result.error });
          }
        } else {
          // 2026-12-17 (pedido do Cleber: "sempre igualzinho à Binance"): para CRIPTO, o gráfico, os
          // sinais e o stop/alvo marcados ficam na base da Binance (currentPrice). A corretora fila no
          // preço do MetaTrader, que tem um deslocamento (basis) em relação à Binance. Aqui o stop/alvo
          // são levados para a base do MetaTrader pelo mesmo deslocamento, usando bid/ask reais no envio.
          // Não cripto: sem conversão, stop/alvo seguem os valores digitados.
          const isCryptoAsset = getAssetBySymbol(symbol)?.category === 'CRYPTO';
          const liveQuote = quote?.symbol === symbol ? quote : null;
          if (isCryptoAsset && (!liveQuote || currentPrice == null)) {
            toast.error('Sem cotação real da corretora', { description: `${symbol}: ordem NÃO enviada (sem bid/ask do MetaTrader no momento).` });
            return;
          }
          const basis = isCryptoAsset && liveQuote && currentPrice != null ? (liveQuote.bid + liveQuote.ask) / 2 - currentPrice : 0;
          const toBroker = (p: number) => p + basis;
          const refFill = liveQuote ? (side === 'BUY' ? liveQuote.ask : liveQuote.bid) : null;
          const slBroker = slSet ? (isCryptoAsset ? toBroker(slNum) : slNum) : undefined;
          const tpBroker = tpSet ? (isCryptoAsset ? toBroker(tpNum) : tpNum) : undefined;
          if (isCryptoAsset && refFill != null) {
            const okSide = side === 'BUY'
              ? (slBroker == null || slBroker < refFill) && (tpBroker == null || tpBroker > refFill)
              : (slBroker == null || slBroker > refFill) && (tpBroker == null || tpBroker < refFill);
            if (!okSide) {
              toast.error('Stop/alvo do lado errado', { description: `Na corretora, ${side === 'BUY' ? 'compra' : 'venda'} com preço ${refFill}: stop e alvo precisam estar nos lados corretos. Ordem NÃO enviada.` });
              return;
            }
          }
          const params = { symbol, volume, stopLoss: slBroker, takeProfit: tpBroker, comment: comment || 'Ordem manual (boleta)' };
          const result = side === 'BUY' ? await createMarketBuyOrder(params) : await createMarketSellOrder(params);
          if (result.success) {
            toast.success(`${side === 'BUY' ? 'Compra' : 'Venda'} executada`, { description: `${symbol} · ${volume} lote(s) na corretora` });
            // 🔴 2026-09-09 (achado ao vivo do Cleber: posição real não
            // aparecia no Gráfico): antes, ordem LIVE só ficava no ledger de
            // auditoria (`broker_order_executions`), nunca em `ai_trades` —
            // Gráfico/Dashboard só desenham posição a partir de `ai_trades`.
            // Grava aqui também, com o id real da posição, pra aparecer
            // automaticamente. Preço de preenchimento real quando a
            // corretora devolve (`result.price`); sem isso, aproxima pelo
            // último preço cotado (mesmo usado pra montar a ordem).
            if (result.positionId) {
              recordLiveManualPosition({
                symbol,
                side: side === 'BUY' ? 'LONG' : 'SHORT',
                volume,
                // Base do gráfico (Binance): preço de preenchimento da corretora menos o deslocamento.
                // Sem preço de preenchimento devolvido pelo servidor, usa o bid/ask enviado (aproximação).
                entryPrice: isCryptoAsset && refFill != null ? refFill - basis : (result.price ?? currentPrice ?? refFill ?? 0),
                brokerPositionId: result.positionId,
                stopLoss: slSet ? slNum : undefined,
                takeProfit: tpSet ? tpNum : undefined,
              });
            } else {
              console.warn('[OrderTicket] Ordem LIVE executada mas sem positionId na resposta — não vai aparecer no Gráfico automaticamente.', result);
            }
            resetOptionalFields();
          } else {
            toast.error((result.riskBlocked || /Validação de risco/.test(result.error || '')) ? 'Ordem bloqueada pelo gate de risco da plataforma' : 'Ordem recusada pela corretora', { description: result.error || result.message });
          }
        }
        return;
      }

      // ── Ordem pendente: Limit / Stop ──
      if (isPending) {
        if (executionMode === 'DEMO') {
          const result = openManualPendingOrder({
            symbol,
            side: side === 'BUY' ? 'LONG' : 'SHORT',
            orderType: orderType as 'LIMIT' | 'STOP',
            volume,
            triggerPrice: triggerNum,
            currentPrice,
            stopLoss: slSet ? slNum : undefined,
            takeProfit: tpSet ? tpNum : undefined,
          });
          if (result.success) {
            toast.success(`Ordem ${orderType.toLowerCase()} criada`, {
              description: `${symbol} · ${side === 'BUY' ? 'compra' : 'venda'} @ ${formatPrice(triggerNum, symbol)} (DEMO, aguardando gatilho)`,
            });
            resetOptionalFields();
          } else {
            toast.error('Ordem recusada', { description: result.error });
          }
        } else {
          const params = { symbol, volume, price: triggerNum, stopLoss: slSet ? slNum : undefined, takeProfit: tpSet ? tpNum : undefined, comment: comment || 'Ordem manual (boleta)' };
          const result = orderType === 'LIMIT'
            ? (side === 'BUY' ? await createLimitBuyOrder(params) : await createLimitSellOrder(params))
            : (side === 'BUY' ? await createStopBuyOrder(params) : await createStopSellOrder(params));
          if (result.success) {
            toast.success(`Ordem ${orderType.toLowerCase()} enviada`, { description: `${symbol} · ${side === 'BUY' ? 'compra' : 'venda'} @ ${formatPrice(triggerNum, symbol)} na corretora` });
            resetOptionalFields();
          } else {
            toast.error((result.riskBlocked || /Validação de risco/.test(result.error || '')) ? 'Ordem bloqueada pelo gate de risco da plataforma' : 'Ordem recusada pela corretora', { description: result.error || result.message });
          }
        }
        return;
      }

      // ── Stop Limit — só LIVE (ver nota da doc do componente) ──
      if (isStopLimit) {
        const params = { symbol, volume, price: triggerNum, stopLimitPrice: stopLimitNum, stopLoss: slSet ? slNum : undefined, takeProfit: tpSet ? tpNum : undefined, comment: comment || 'Ordem manual (boleta)' };
        const result = side === 'BUY' ? await createStopLimitBuyOrder(params) : await createStopLimitSellOrder(params);
        if (result.success) {
          toast.success('Ordem stop limit enviada', { description: `${symbol} · ${side === 'BUY' ? 'compra' : 'venda'} na corretora` });
          resetOptionalFields();
        } else {
          toast.error((result.riskBlocked || /Validação de risco/.test(result.error || '')) ? 'Ordem bloqueada pelo gate de risco da plataforma' : 'Ordem recusada pela corretora', { description: result.error || result.message });
        }
      }
    } catch (err: any) {
      toast.error('Falha ao enviar ordem', { description: err?.message || 'Erro desconhecido' });
    } finally {
      setSubmitting(null);
    }
  }

  // 🆕 2026-09-14 (pedido do Cleber): clicar fora da ficha expandida no
  // gráfico agora recolhe a boleta de volta pra barra compacta — mesmo
  // padrão de qualquer popover/modal do app, faltava aqui porque a ficha
  // não tem backdrop (fica flutuando dentro do gráfico, de propósito, pra
  // não bloquear a visão dos candles). `mousedown` (não `click`) pra fechar
  // antes de qualquer outro handler de clique do gráfico por baixo tratar o
  // mesmo evento.
  const ticketRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!expanded) return;
    function handlePointerDown(e: MouseEvent) {
      if (ticketRef.current && !ticketRef.current.contains(e.target as Node)) {
        setExpanded(false);
      }
    }
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [expanded]);

  const priceLabel = currentPrice != null ? formatPrice(currentPrice, symbol) : '----.--';
  // Venda mostra o bid, compra o ask. Só com cotação real da corretora: sem ela, os dois ficam no preço atual
  // (a fonte direta da Binance devolve bid/ask simulados).
  const [quote, setQuote] = useState<{ symbol: string; bid: number; ask: number } | null>(null);
  React.useEffect(() => {
    const onTick = (d: { source?: string; bid?: number; ask?: number }) => {
      if (d.source !== 'metaapi' || !(d.bid! > 0 && d.ask! > d.bid!)) return;
      setQuote({ symbol, bid: d.bid!, ask: d.ask! });
    };
    const stopPolling = subscribeToSymbol(symbol, onTick, 2000);
    const stopRealtime = subscribeToRealtimePrice(symbol, onTick);
    return () => { stopPolling(); stopRealtime(); };
  }, [symbol]);
  const sidePrice = (side: Side) =>
    quote?.symbol === symbol && currentPrice != null ? formatPrice(side === 'BUY' ? quote.ask : quote.bid, symbol) : priceLabel;

  // 🆕 2026-10-15 — confirmação do guarda-costas. Fica DENTRO da árvore da
  // boleta (fixed, não portal) pra o clique nela não contar como "clique fora"
  // e recolher a ficha expandida (ver handlePointerDown acima).
  const guardPanel = guardPrompt && (
    <div className="fixed inset-0 z-[400] flex items-center justify-center bg-black/60 px-4" data-testid="manual-order-guard">
      <div className="w-full max-w-sm rounded-xl border border-amber-500/40 bg-slate-950 p-4 shadow-2xl">
        <div className="mb-2 flex items-center gap-2 text-amber-300">
          <ShieldAlert className="h-4 w-4" />
          <span className="text-sm font-black">Guarda-costas: confira antes de enviar</span>
        </div>
        <p className="mb-3 text-xs text-slate-400">
          {guardPrompt.side === 'BUY' ? 'Compra' : 'Venda'} de {volume} lote(s) em {symbol}. Esta ordem fura {guardPrompt.findings.length === 1 ? 'uma regra' : `${guardPrompt.findings.length} regras`}:
        </p>
        <ul className="mb-4 space-y-2">
          {guardPrompt.findings.map((f) => (
            <li key={f.id} className="flex items-start gap-2 text-xs text-slate-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>{f.text}</span>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={cancelGuardPrompt} className="h-10 rounded-lg bg-white/10 text-xs font-bold text-white hover:bg-white/20">
            Cancelar
          </button>
          <button type="button" onClick={confirmGuardPrompt} className="h-10 rounded-lg bg-amber-600 text-xs font-bold text-white hover:bg-amber-500">
            Enviar mesmo assim
          </button>
        </div>
      </div>
    </div>
  );

  // ─────────────────────────── Faixa de celular ───────────────────────────
  if (!expanded && dock) {
    const dockSide = (side: Side) => (
      <button
        type="button"
        disabled={submitting !== null}
        onClick={() => executeOrder(side)}
        className={`flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md disabled:opacity-40 ${side === 'SELL' ? 'bg-red-600 active:bg-red-500' : 'bg-emerald-600 active:bg-emerald-500'}`}
      >
        <span className="text-[10px] font-bold tracking-widest text-white/80">{side}</span>
        {submitting === side ? <Loader2 className="h-4 w-4 animate-spin text-white" /> : <span className="font-mono text-sm font-black leading-none text-white">{sidePrice(side)}</span>}
      </button>
    );
    const stepper = 'flex h-7 w-7 items-center justify-center rounded bg-white/5 text-slate-300 active:bg-white/15';
    return (
      <div className="shrink-0 select-none border-b border-gray-800 bg-[#0a0a0a]" data-testid="order-ticket-dock">
        <div className="flex items-center gap-1.5 px-2 pt-2">
          {dockSide('SELL')}
          <div className="flex shrink-0 items-center gap-0.5">
            <button type="button" onClick={() => adjustVolume(-step)} className={stepper} aria-label="Diminuir volume"><ChevronDown className="h-4 w-4" /></button>
            <input
              type="text"
              inputMode="decimal"
              aria-label="Volume em lotes"
              value={volumeInputText}
              onChange={(e) => handleVolumeInputChange(e.target.value)}
              onBlur={() => setVolumeInputText(volume.toFixed(2))}
              className="h-7 w-12 bg-transparent text-center font-mono text-sm text-white outline-none"
            />
            <button type="button" onClick={() => adjustVolume(step)} className={stepper} aria-label="Aumentar volume"><ChevronUp className="h-4 w-4" /></button>
            <button type="button" onClick={() => setExpanded(true)} className={stepper} aria-label="Limit, Stop, perda e lucro máximos"><Settings2 className="h-3.5 w-3.5" /></button>
          </div>
          {dockSide('BUY')}
        </div>

        {blockedReason && (
          <div className="flex items-center gap-1.5 border-t border-amber-500/20 bg-amber-500/10 px-3 py-1 text-[10px] text-amber-300">
            <Link2Off className="h-3 w-3 shrink-0" /> {blockedReason}
          </div>
        )}

        {openSummary}
        <div className="max-h-28 overflow-y-auto">
          {symbolPositions.map((pos) => {
            const pnl = pos.currentProfit ?? 0;
            return (
              <div key={pos.id} className="flex items-center justify-between gap-2 border-t border-white/5 px-3 py-1.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`text-[10px] font-bold ${pos.side === 'LONG' ? 'text-emerald-400' : 'text-rose-400'}`}>{pos.side === 'LONG' ? 'COMPRA' : 'VENDA'}</span>
                  <AnimatedPnl value={pnl} className={`font-mono text-xs font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} />
                </div>
                <div className="flex items-center gap-1">
                  {renderStopControl(pos)}
                  {renderTargetControl(pos)}
                  <button
                    type="button"
                    onClick={() => handleClosePosition(pos.id, pos.brokerPositionId)}
                    disabled={(currentPrice == null && !pos.brokerPositionId) || closingTradeId === pos.id}
                    className="rounded bg-white/5 px-2 py-1 text-[9px] font-bold text-slate-300 disabled:opacity-40"
                  >
                    {closingTradeId === pos.id ? 'Fechando...' : 'Fechar'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {guardPanel}
        {/* Boleta no topo do gráfico: a alça de recolher fica embaixo, seta pra cima. */}
        <button type="button" onClick={onCollapse} className="flex h-7 w-full items-center justify-center gap-2 border-t border-white/5 text-slate-400 active:bg-white/10" aria-label="Recolher boleta">
          <ChevronUp className="h-4 w-4" />
          <span className={`text-[9px] font-bold tracking-widest ${executionMode === 'LIVE' ? 'text-red-300' : 'text-blue-300'}`}>{executionMode}</span>
        </button>
      </div>
    );
  }

  // ─────────────────────────── Modo recolhido ───────────────────────────
  if (!expanded) {
    return (
      <div
        className="flex w-[264px] flex-col bg-black/90 backdrop-blur-sm border border-white/10 rounded-lg overflow-hidden shadow-2xl select-none"
        data-testid="order-ticket-compact"
      >
        {openSummary}
        <div className="flex items-center justify-between gap-3 px-2.5 py-1.5 border-b border-white/5 bg-white/[0.02]">
          <span className="text-[10px] font-black text-white tracking-tight">{symbol}</span>
          <div className="flex items-center gap-1.5">
            <span
              className={`text-[8px] font-bold px-1.5 py-0.5 rounded tracking-widest ${
                executionMode === 'LIVE' ? 'text-red-300 bg-red-500/10' : 'text-blue-300 bg-blue-500/10'
              }`}
            >
              {executionMode}
            </span>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="text-slate-400 hover:text-white transition-colors"
              title="Mais opções (Limit/Stop/SL/TP)"
            >
              <Settings2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center justify-center gap-2 px-2.5 py-1.5 border-b border-white/5">
          <button type="button" onClick={() => adjustVolume(-step)} className="w-5 h-5 flex items-center justify-center rounded bg-white/5 text-slate-300 hover:bg-white/10">
            <ChevronDown className="w-3 h-3" />
          </button>
          {/* 🆕 FIX: era um <span> só de leitura -- o usuário só conseguia mudar o volume
              clicando nas setinhas (um clique por 0.01/0.1/etc, o `step` = minLot do
              ativo), impossível digitar uma quantidade livre direto. Vira input de texto
              editável, mantendo as setinhas funcionando do mesmo jeito. */}
          <input
            type="text"
            inputMode="decimal"
            value={volumeInputText}
            onChange={(e) => handleVolumeInputChange(e.target.value)}
            onBlur={() => setVolumeInputText(volume.toFixed(2))}
            className="text-xs font-mono text-white w-14 text-center bg-transparent outline-none focus:bg-white/5 rounded"
          />
          <button type="button" onClick={() => adjustVolume(step)} className="w-5 h-5 flex items-center justify-center rounded bg-white/5 text-slate-300 hover:bg-white/10">
            <ChevronUp className="w-3 h-3" />
          </button>
          <span className="text-[9px] text-slate-500 font-mono">lotes</span>
        </div>

        <div className="grid grid-cols-2">
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => executeOrder('SELL')}
            className="flex flex-col items-center justify-center gap-0.5 px-2 py-2.5 bg-red-600/90 hover:bg-red-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed border-r border-black/30"
          >
            <span className="text-[9px] font-bold text-red-100 tracking-widest">SELL</span>
            {submitting === 'SELL' ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <span className={dock ? "text-sm font-medium font-mono text-white leading-none" : "text-lg font-black font-mono text-white leading-none"}>{sidePrice('SELL')}</span>}
          </button>
          <button
            type="button"
            disabled={submitting !== null}
            onClick={() => executeOrder('BUY')}
            className="flex flex-col items-center justify-center gap-0.5 px-2 py-2.5 bg-emerald-600/90 hover:bg-emerald-500 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="text-[9px] font-bold text-emerald-100 tracking-widest">BUY</span>
            {submitting === 'BUY' ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <span className={dock ? "text-sm font-medium font-mono text-white leading-none" : "text-lg font-black font-mono text-white leading-none"}>{sidePrice('BUY')}</span>}
          </button>
        </div>

        {blockedReason && (
          <div className="flex items-center gap-1.5 px-2.5 py-1 text-[9px] text-amber-300 bg-amber-500/10 border-t border-amber-500/20">
            <Link2Off className="w-3 h-3 shrink-0" /> {blockedReason}
          </div>
        )}

        {symbolPositions.map((pos) => {
          const pnl = pos.currentProfit ?? 0;
          // 🔴 2026-09-09 (pedido do Cleber): número de contratos/lotes de
          // cada posição na lista — `amount` grava exposição em DÓLAR
          // (convenção do banco, ver openMt5Position/neuralBridge.ts), não
          // lote — reconverte pela mesma fórmula usada pra montar a ordem
          // (amountUsd = volume * lotSize * preço).
          const lots = asset ? pos.amount / (asset.lotSize * pos.price) : null;
          return (
            <div key={pos.id} className="flex flex-col gap-1 px-2.5 py-1.5 border-t border-white/5 bg-white/[0.02]">
              <div className="flex items-center gap-1.5 whitespace-nowrap">
                <span className={`text-[9px] font-bold ${pos.side === 'LONG' ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {pos.side === 'LONG' ? 'COMPRA' : 'VENDA'}
                </span>
                <span className="text-[9px] text-slate-500 font-mono">@ {formatPrice(pos.price, symbol)}</span>
                {lots != null && (
                  <span className="text-[9px] text-slate-500 font-mono">· {lots.toFixed(2)} lote(s)</span>
                )}
                <AnimatedPnl value={pnl} className={`text-[10px] ml-auto font-mono font-bold ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} />
              </div>
              <div className="flex items-center justify-end gap-1">
                {renderStopControl(pos)}
                {renderTargetControl(pos)}
                <button
                  type="button"
                  onClick={() => handleClosePosition(pos.id, pos.brokerPositionId)}
                  disabled={(currentPrice == null && !pos.brokerPositionId) || closingTradeId === pos.id}
                  className="text-[9px] font-bold px-2 py-1 rounded bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                >
                  {closingTradeId === pos.id ? 'Fechando...' : 'Fechar'}
                </button>
              </div>
            </div>
          );
        })}
        {guardPanel}
      </div>
    );
  }

  // ─────────────────────────── Modo expandido ───────────────────────────
  const sideLabels: Record<OrderType, { sell: string; buy: string }> = {
    MARKET: { sell: 'Sell a mercado', buy: 'Buy a mercado' },
    LIMIT: { sell: 'Vender Limit', buy: 'Comprar Limit' },
    STOP: { sell: 'Vender Stop', buy: 'Comprar Stop' },
    STOP_LIMIT: { sell: 'Vender Stop Limit', buy: 'Comprar Stop Limit' },
  };

  // Desktop mais estreito e leve; o celular (dock) mantém as medidas de toque.
  const gap = dock ? 'mb-3' : 'mb-2';
  const fieldLabel = `${dock ? 'text-[10px] tracking-widest font-bold' : 'text-[9px] tracking-wider font-semibold'} text-slate-400 uppercase`;
  const fieldInput = `w-full ${dock ? 'h-8' : 'h-7'} rounded-md border border-white/10 bg-black/40 px-2 text-xs text-white outline-none placeholder:text-slate-600 focus:ring-2 focus:ring-white/20`;
  const stepperButton = `${dock ? 'w-9 h-9' : 'w-7 h-7'} flex items-center justify-center rounded-md bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10`;
  const box = `bg-black/30 rounded-lg ${dock ? 'p-3' : 'px-2.5 py-2'} border border-white/5 ${gap} relative z-10`;
  const infoLabel = `text-[10px] text-slate-400 ${dock ? 'font-mono' : ''}`;
  const infoValue = `${dock ? 'text-xs font-bold' : 'text-[11px] font-semibold'} font-mono`;
  const sendButton = `${dock ? 'h-11 font-black tracking-wide text-xs shadow-lg' : 'h-9 font-bold text-[11px] leading-tight'} rounded-lg flex items-center justify-center gap-2 text-white disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none transition-all px-1`;

  return (
    <div ref={ticketRef} className={dock ? 'fixed inset-x-0 bottom-0 z-[230] max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-white/10 bg-black shadow-2xl' : 'rounded-xl overflow-hidden shadow-2xl border border-white/10'} data-testid="order-ticket-expanded">
      {openSummary}
      {executionMode === 'LIVE' && <BrokerLinkBadge />}
      <div className={`flex bg-gradient-to-br from-neutral-950 to-black ${dock ? 'flex-col' : ''}`}>
      {/* Navegação de tipo de ordem — mesmo padrão da lista lateral do MT5 */}
      <div className={dock ? 'grid grid-cols-2 border-b border-white/10 bg-black/40' : 'w-[146px] border-r border-white/10 bg-black/40 py-1.5 shrink-0'}>
        {ORDER_TYPE_TABS.map(({ type, label, icon: Icon }) => (
          <button
            key={type}
            type="button"
            onClick={() => setOrderType(type)}
            className={`w-full flex items-center text-left transition-colors ${dock ? 'gap-2 px-3 py-2 text-[11px] font-semibold' : 'gap-1.5 px-2 py-1.5 text-[10px] font-medium whitespace-nowrap'} ${
              orderType === type ? 'bg-white/10 text-white border-l-2 border-emerald-500' : 'text-slate-400 hover:bg-white/5 hover:text-slate-200 border-l-2 border-transparent'
            }`}
          >
            <Icon className={`${dock ? 'w-3.5 h-3.5' : 'w-3 h-3'} shrink-0`} />
            {label}
          </button>
        ))}
      </div>

      {/* Ficha */}
      <div className={`${dock ? 'p-2.5' : 'p-3'} relative ${dock ? 'w-full pb-[calc(1rem+env(safe-area-inset-bottom))]' : 'w-[240px]'}`}>
        <div className={`flex items-center justify-between ${gap} relative z-10`}>
          <div>
            <p className={fieldLabel}>{ORDER_TYPE_TABS.find(t => t.type === orderType)?.label}</p>
            <p className="text-sm font-black text-white tracking-tight">{symbol}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <span className={`text-[9px] font-bold px-2 py-1 rounded-md border tracking-widest ${executionMode === 'LIVE' ? 'text-red-300 bg-red-500/10 border-red-400/30' : 'text-blue-300 bg-blue-500/10 border-blue-400/20'}`}>
              {executionMode}
            </span>
            <button type="button" onClick={() => setExpanded(false)} className="w-6 h-6 flex items-center justify-center rounded-md bg-white/5 text-slate-400 hover:text-white hover:bg-white/10" title="Recolher">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className={`${box} flex items-center justify-between`}>
          <span className={fieldLabel}>Referência</span>
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className={`${dock ? 'text-lg font-black' : 'text-sm font-semibold'} font-mono tracking-tight text-white`}>{priceLabel}</span>
          </div>
        </div>

        <div className={`${gap} relative z-10`}>
          <div className="flex items-center justify-between mb-1">
            <label className={fieldLabel}>Volume</label>
            {asset && <span className="text-[10px] text-slate-500 font-mono">mín. {asset.minLot} · máx. {asset.maxLot}</span>}
          </div>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => adjustVolume(-step)} className={stepperButton}>
              <ChevronDown className="w-4 h-4" />
            </button>
            <input
              type="text"
              inputMode="decimal"
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value.replace(',', '.')) || 0)}
              className={`flex-1 min-w-0 ${dock ? 'h-9 px-3 text-sm' : 'h-7 px-2 text-xs'} rounded-md border bg-black/40 font-mono text-white text-center outline-none focus:ring-2 ${volumeValid ? 'border-white/10 focus:ring-white/20' : 'border-red-500/60 focus:ring-red-500/30'}`}
            />
            <button type="button" onClick={() => adjustVolume(step)} className={stepperButton}>
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(isPending || isStopLimit) && (
          <div className={`grid grid-cols-2 gap-2 ${gap} relative z-10`}>
            <div>
              <label className={`${fieldLabel} mb-1 block`}>Preço {isPending ? `(${orderType === 'LIMIT' ? 'limit' : 'stop'})` : '(stop)'}</label>
              <input
                type="text"
                inputMode="decimal"
                value={triggerPrice}
                onChange={(e) => setTriggerPrice(e.target.value)}
                placeholder={priceLabel}
                className={`${fieldInput} font-mono`}
              />
            </div>
            {isStopLimit && (
              <div>
                <label className={`${fieldLabel} mb-1 block`}>Preço limite</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={stopLimitPrice}
                  onChange={(e) => setStopLimitPrice(e.target.value)}
                  placeholder={priceLabel}
                  className={`${fieldInput} font-mono`}
                />
              </div>
            )}
          </div>
        )}

        <div className={`grid grid-cols-2 gap-2 ${gap} relative z-10`}>
          <div>
            <label className={`${fieldLabel} mb-1 block`}>Perda máxima</label>
            <input type="text" inputMode="decimal" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} className={`${fieldInput} font-mono`} />
          </div>
          <div>
            <label className={`${fieldLabel} mb-1 block`}>Lucro máximo</label>
            <input type="text" inputMode="decimal" value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} className={`${fieldInput} font-mono`} />
          </div>
        </div>

        <div className={`${gap} relative z-10`}>
          <label className={`${fieldLabel} mb-1 block`}>Comentário</label>
          <input type="text" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="opcional" className={fieldInput} />
        </div>

        <div className={`${box} ${dock ? 'space-y-1.5' : 'space-y-1'}`}>
          <div className="flex justify-between items-center">
            <span className={infoLabel}>Risco (perda máx.)</span>
            <span className={`${infoValue} ${riskUsd != null ? 'text-red-400' : 'text-slate-600'}`}>{riskUsd != null ? `$${riskUsd.toFixed(2)} (${riskPercent?.toFixed(1)}%)` : '—'}</span>
          </div>
          <div className="flex justify-between items-center">
            <span className={infoLabel}>Retorno (lucro máx.)</span>
            <span className={`${infoValue} ${rewardUsd != null ? 'text-emerald-400' : 'text-slate-600'}`}>{rewardUsd != null ? `$${rewardUsd.toFixed(2)}` : '—'}</span>
          </div>
          <div className="h-px bg-white/5 my-1" />
          <div className="flex justify-between items-center">
            <span className={infoLabel}>Margem estimada</span>
            <span className={`${infoValue} text-slate-300`}>{marginEstimate != null ? `$${marginEstimate.toFixed(2)}` : '—'}</span>
          </div>
        </div>

        {symbolPositions.length > 0 && (
          <div className={`${gap} space-y-1.5 relative z-10`}>
            {symbolPositions.map((pos) => {
              const pnl = pos.currentProfit ?? 0;
              const lots = asset ? pos.amount / (asset.lotSize * pos.price) : null;
              return (
                <div key={pos.id} className={`flex flex-wrap items-center justify-between gap-2 bg-black/30 rounded-lg ${dock ? 'p-2.5' : 'p-2'} border border-white/5`}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${pos.side === 'LONG' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                      {pos.side === 'LONG' ? 'COMPRA' : 'VENDA'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">@ {formatPrice(pos.price, symbol)}</span>
                    {lots != null && (
                      <span className="text-[10px] text-slate-400 font-mono">· {lots.toFixed(2)} lote(s)</span>
                    )}
                    <AnimatedPnl value={pnl} className={`text-xs font-bold font-mono ${pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`} />
                  </div>
                  <button
                    type="button"
                    onClick={() => handleClosePosition(pos.id, pos.brokerPositionId)}
                    disabled={(currentPrice == null && !pos.brokerPositionId) || closingTradeId === pos.id}
                    className={`text-[10px] ${dock ? 'font-bold px-2.5 py-1.5' : 'font-semibold px-2 py-1'} rounded-md bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition-colors`}
                  >
                    {closingTradeId === pos.id ? 'Fechando...' : 'Fechar posição'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {symbolPendingOrders.length > 0 && (
          <div className={`${gap} space-y-1.5 relative z-10`}>
            {symbolPendingOrders.map((order) => {
              const isEditing = editingPendingId === order.id;
              if (isEditing) {
                return (
                  <div key={order.id} className="bg-black/30 rounded-lg p-2.5 border border-white/10 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${order.side === 'LONG' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                        {order.orderType} {order.side === 'LONG' ? 'COMPRA' : 'VENDA'}
                      </span>
                      <span className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">Editando</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="text-[9px] text-slate-400 uppercase tracking-widest font-bold mb-0.5 block">Gatilho</label>
                        <input type="text" inputMode="decimal" value={editTriggerPrice} onChange={(e) => setEditTriggerPrice(e.target.value)} className="w-full h-7 rounded border border-white/10 bg-black/40 px-2 text-[11px] font-mono text-white outline-none focus:ring-2 focus:ring-white/20" />
                      </div>
                      <div>
                        <label className="text-[9px] text-slate-400 uppercase tracking-widest font-bold mb-0.5 block">Volume</label>
                        <input type="text" inputMode="decimal" value={editVolume} onChange={(e) => setEditVolume(e.target.value)} className="w-full h-7 rounded border border-white/10 bg-black/40 px-2 text-[11px] font-mono text-white outline-none focus:ring-2 focus:ring-white/20" />
                      </div>
                      <div>
                        <label className="text-[9px] text-slate-400 uppercase tracking-widest font-bold mb-0.5 block">Perda máx.</label>
                        <input type="text" inputMode="decimal" value={editStopLoss} onChange={(e) => setEditStopLoss(e.target.value)} placeholder="—" className="w-full h-7 rounded border border-white/10 bg-black/40 px-2 text-[11px] font-mono text-white outline-none placeholder:text-slate-600 focus:ring-2 focus:ring-white/20" />
                      </div>
                      <div>
                        <label className="text-[9px] text-slate-400 uppercase tracking-widest font-bold mb-0.5 block">Lucro máx.</label>
                        <input type="text" inputMode="decimal" value={editTakeProfit} onChange={(e) => setEditTakeProfit(e.target.value)} placeholder="—" className="w-full h-7 rounded border border-white/10 bg-black/40 px-2 text-[11px] font-mono text-white outline-none placeholder:text-slate-600 focus:ring-2 focus:ring-white/20" />
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => saveEditPendingOrder(order.id)} className="flex-auto whitespace-nowrap px-2 h-7 rounded-md bg-emerald-600 hover:bg-emerald-500 text-[10px] font-bold text-white transition-colors">Salvar</button>
                      <button type="button" onClick={cancelEditPendingOrder} className="flex-auto whitespace-nowrap px-2 h-7 rounded-md bg-white/5 border border-white/10 hover:bg-white/10 text-[10px] font-bold text-slate-300 transition-colors">Cancelar edição</button>
                      <button type="button" onClick={() => handleCancelPendingOrder(order.id)} className="h-7 px-2 rounded-md bg-rose-600/20 border border-rose-500/30 hover:bg-rose-600/30 text-[10px] font-bold text-rose-300 transition-colors">Fechar ordem</button>
                    </div>
                  </div>
                );
              }
              return (
                <div key={order.id} className={`flex flex-wrap items-center justify-between gap-2 bg-black/30 rounded-lg ${dock ? 'p-2.5' : 'p-2'} border border-white/5`}>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${order.side === 'LONG' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                      {order.orderType} {order.side === 'LONG' ? 'COMPRA' : 'VENDA'}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">@ {formatPrice(order.triggerPrice, symbol)}</span>
                    <span className="text-[10px] text-slate-400 font-mono">· {order.volume.toFixed(2)} lote(s)</span>
                    {(order.stopLoss != null || order.takeProfit != null) && (
                      <span className="text-[9px] text-slate-500 font-mono">
                        {order.stopLoss != null ? `SL ${formatPrice(order.stopLoss, symbol)}` : ''}
                        {order.stopLoss != null && order.takeProfit != null ? ' · ' : ''}
                        {order.takeProfit != null ? `TP ${formatPrice(order.takeProfit, symbol)}` : ''}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditPendingOrder(order)}
                      className={`text-[10px] ${dock ? 'font-bold px-2.5 py-1.5' : 'font-semibold px-2 py-1'} rounded-md bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10 hover:text-white transition-colors`}
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCancelPendingOrder(order.id)}
                      className={`text-[10px] ${dock ? 'font-bold px-2.5 py-1.5' : 'font-semibold px-2 py-1'} rounded-md bg-rose-600/20 border border-rose-500/30 text-rose-300 hover:bg-rose-600/30 transition-colors`}
                    >
                      Fechar ordem
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!volumeValid && (
          <div className={`${gap} flex items-start gap-2 ${dock ? 'text-xs p-2.5' : 'text-[11px] p-2'} text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg relative z-10`}>
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{blockedReason}</span>
          </div>
        )}
        {demoStopLimitUnsupported && (
          <div className={`${gap} flex items-start gap-2 ${dock ? 'text-xs p-2.5' : 'text-[11px] p-2'} text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg relative z-10`}>
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Stop Limit não existe em modo DEMO (exigiria simular preço de execução sem dado real de profundidade). Disponível só em LIVE, onde a corretora resolve de verdade.</span>
          </div>
        )}
        {brokerBlocked && (
          <div className={`${gap} flex items-start gap-2 ${dock ? 'text-xs p-2.5' : 'text-[11px] p-2'} text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg relative z-10`}>
            <Link2Off className="w-4 h-4 shrink-0 mt-0.5" />
            <span>Verificando conexão com a corretora… a ordem libera assim que soubermos se é LIVE ou DEMO.</span>
          </div>
        )}
        {executionMode === 'LIVE' && (
          <div className={`${gap} flex items-start gap-2 relative z-10`}>
            <ShieldAlert className="w-3.5 h-3.5 text-red-400/90 shrink-0 mt-0.5" />
            <p className={`${dock ? 'text-xs font-semibold' : 'text-[11px] font-medium leading-snug'} text-red-400/90`}>{LIVE_ALERT_DISCLAIMER}</p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 relative z-10">
          <button type="button" disabled={submitting !== null} onClick={() => executeOrder('SELL')} className={`${sendButton} bg-red-600 hover:bg-red-500 ${dock ? 'shadow-red-500/30' : ''}`}>
            {submitting === 'SELL' ? <Loader2 className="w-4 h-4 animate-spin" /> : sideLabels[orderType].sell}
          </button>
          <button type="button" disabled={submitting !== null} onClick={() => executeOrder('BUY')} className={`${sendButton} bg-emerald-600 hover:bg-emerald-500 ${dock ? 'shadow-emerald-500/30' : ''}`}>
            {submitting === 'BUY' ? <Loader2 className="w-4 h-4 animate-spin" /> : sideLabels[orderType].buy}
          </button>
        </div>
      </div>
      </div>
      {guardPanel}
    </div>
  );
}
