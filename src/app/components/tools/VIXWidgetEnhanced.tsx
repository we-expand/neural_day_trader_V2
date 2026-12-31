/**
 * 🔥 VIX WIDGET ENHANCED - Versão Completa com TODAS as Funcionalidades
 * 
 * ✅ Gráfico de histórico (últimas 24h)
 * ✅ Alerta quando VIX > 30 (volatilidade extrema)
 * ✅ Comparação MT5 vs Yahoo em tempo real
 * ✅ Animação no badge quando mercado abrir/fechar
 * ✅ Horário de funcionamento
 * ✅ Multi-source (MetaApi → CBOE → Yahoo)
 * 
 * @version 2.0.0
 * @date 21 Janeiro 2026
 */

import React, { useEffect, useState, useRef } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  AlertTriangle, 
  Activity, 
  Clock,
  Zap,
  AlertCircle,
  CheckCircle,
  XCircle,
  BarChart3,
  RefreshCw
} from 'lucide-react';
import { Card } from '@/app/components/ui/card';
import { Badge } from '@/app/components/ui/badge';
import { Button } from '@/app/components/ui/button';
import { fetchVIXData } from '@/app/utils/vixDataSources';
import { toast } from 'sonner';
import { projectId, publicAnonKey } from '/utils/supabase/info';
import { getRealMarketData } from '@/app/services/RealMarketDataService';

interface VIXDataPoint {
  timestamp: Date;
  value: number;
  source: string;
}

interface VIXComparison {
  metaApi: number | null;
  yahoo: number | null;
  difference: number | null;
  divergence: boolean;
}

export function VIXWidgetEnhanced() {
  const [currentVIX, setCurrentVIX] = useState<number>(0);
  const [vixChange, setVixChange] = useState<number>(0);
  const [vixChangePercent, setVixChangePercent] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);
  const [history, setHistory] = useState<VIXDataPoint[]>([]);
  const [comparison, setComparison] = useState<VIXComparison>({
    metaApi: null,
    yahoo: null,
    difference: null,
    divergence: false
  });
  // ✅ 2026-07-19: removido o cálculo de status baseado em relógio estático
  // (checkVIXTradingHours/vixTradingHours.ts, calendário fixo 9:30-16:00 ET
  // seg-sex, o horário de pregão À VISTA da CBOE) — Cleber reportou "mercado
  // fechado" com o VIX se movendo ao vivo no MT5. Causa: a corretora oferece
  // VIX como CFD (horário bem mais amplo, quase 24/5, igual a outros índices
  // — ver marketHours.ts, que já classifica VIX como US_STOCKS/CFD e nunca
  // usa esse relógio fixo), mas este widget ignorava isso e usava um módulo
  // à parte com o calendário estreito da CBOE à vista, nunca migrado pra
  // regra do resto do projeto ("status vem da resposta real da corretora,
  // nunca de um calendário fixo" — mesma correção já aplicada no Dashboard
  // em 2026-07-16). Agora o status é derivado do próprio isRealData/timestamp
  // do tick real (mesmo padrão do Dashboard).
  const [isRealData, setIsRealData] = useState(false);
  const [lastTickAt, setLastTickAt] = useState<Date | null>(null);
  const [extremeVolatility, setExtremeVolatility] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animationRef = useRef<number>(0);

  // 🔥 Buscar VIX real — mesma fonte única já usada pelo box de ativos do
  // Dashboard (MarketScoreBoard.tsx via RealMarketDataService.getRealMarketData).
  // ✅ 2026-07-16: antes disso, esta função tinha a chamada real DESATIVADA de
  // propósito ("MODO OFFLINE: Supabase desabilitado (quota excedida)",
  // provavelmente de uma sessão antiga) e caía SEMPRE num gerador sintético
  // (Math.random determinístico por seed de tempo, base fixa 18.5,
  // completamente desconectado de qualquer dado real) — por isso o widget
  // mostrava "dados errados" comparado ao resto do app. VIX já tem CFD
  // confirmado na Infinox e proteção brokerOnly (nunca cai no Yahoo em falha
  // transitória, ver RealMarketDataService.ts), então reusar essa mesma
  // função garante paridade exata com o box de ativos.
  const fetchAllSources = async () => {
    try {
      const marketData = await getRealMarketData('VIX');

      // 🐛 FIX 2026-11-05 (Cleber: "porque o nosso VIX está zerado?"): com a MetaAPI fora (504), `price` vinha
      // nulo e `?? 0` mostrava VIX = 0,00 (e gravava zero no histórico). Sem cotação real não existe valor:
      // mantém o último valor real, marca "sem dado" e não grava nada no histórico nem dispara alerta.
      if (!(typeof marketData.price === 'number' && marketData.price > 0) || !marketData.isRealData) {
        setIsRealData(false);
        setIsLoading(false);
        return;
      }
      const primaryValue = marketData.price;
      const primaryChange = marketData.change ?? 0;
      const primaryChangePercent = marketData.changePercent ?? 0;

      console.log('[VIX ENHANCED] ✅ Dado real:', {
        value: primaryValue,
        change: primaryChange,
        changePercent: primaryChangePercent,
        source: marketData.source,
        isRealData: marketData.isRealData
      });

      // Atualizar estado principal
      setCurrentVIX(primaryValue);
      setVixChange(primaryChange);
      setVixChangePercent(primaryChangePercent);
      setIsRealData(marketData.isRealData);
      if (marketData.isRealData) {
        setLastTickAt(new Date(marketData.timestamp));
      }

      // Adicionar ao histórico — ✅ 2026-07-16: era 48 pontos (comentário
      // antigo assumia refresh a cada 30min = 24h, mas o refresh real é a
      // cada 1.5s, então 48 pontos cobriam só ~72s). Aumentado pra 240
      // pontos = ~6min de janela real a 1.5s/tick, mais útil pra enxergar
      // tendência sem pesar o redraw do canvas. Rótulo do gráfico agora é
      // calculado dinamicamente a partir do timestamp real (historySpanLabel).
      setHistory(prev => {
        const newHistory = [
          ...prev,
          {
            timestamp: new Date(),
            value: primaryValue,
            source: 'Primary'
          }
        ].slice(-240);

        return newHistory;
      });

      // Comparação entre fontes
      const metaValue = null; // MetaApi não está sendo usado neste exemplo
      
      const yahooValue = null; // Yahoo não está sendo usado neste exemplo

      if (metaValue !== null && yahooValue !== null) {
        const diff = Math.abs(metaValue - yahooValue);
        const divergence = diff > 0.5; // Divergência se > 0.5 pontos
        
        setComparison({
          metaApi: metaValue,
          yahoo: yahooValue,
          difference: diff,
          divergence
        });

        if (divergence) {
          console.warn('[VIX ENHANCED] ⚠️ DIVERGÊNCIA DETECTADA:', {
            metaApi: metaValue,
            yahoo: yahooValue,
            difference: diff
          });
          
          toast.warning('Divergência entre fontes VIX', {
            description: `MT5: ${metaValue.toFixed(2)} | Yahoo: ${yahooValue.toFixed(2)} (Δ ${diff.toFixed(2)})`
          });
        }
      }

      // Checar volatilidade extrema
      if (primaryValue > 30 && !extremeVolatility) {
        setExtremeVolatility(true);
        
        toast.error('🚨 VOLATILIDADE EXTREMA DETECTADA!', {
          description: `VIX em ${primaryValue.toFixed(2)} (acima de 30). Mercado em alta volatilidade!`,
          duration: 10000
        });
        
        console.error('[VIX ENHANCED] 🚨 ALERTA: VIX > 30 (EXTREMO)');
      } else if (primaryValue <= 30 && extremeVolatility) {
        setExtremeVolatility(false);
      }

      setIsLoading(false);

    } catch (error) {
      console.error('[VIX ENHANCED] ❌ Erro ao buscar VIX:', error);
      setIsLoading(false);
    }
  };

  // 🔥 AUTO-REFRESH (ATUALIZAÇÃO DINÂMICA)
  // ✅ 2026-07-23: CAUSA RAIZ REAL do "preço zerado no Dashboard, normal no
  // Gráfico" (achada com evidência real: logs da Edge Function mostraram 44
  // chamadas a /mt5-prices em 29s, vindas de UMA ÚNICA aba). Este widget
  // (só renderizado no Dashboard, nunca no Gráfico — por isso a diferença)
  // disparava fetchAllSources() a cada 1.5s SEM NENHUMA trava contra
  // sobreposição — como a resposta real da MetaAPI leva 5-9s (confirmado nos
  // logs), a cada 1.5s uma chamada NOVA empilhava em cima de 4-6 anteriores
  // ainda em voo, só desse widget, continuamente, sozinho gerando a maior
  // parte da carga real na conta compartilhada. O comentário antigo "1.5s
  // pra alta volatilidade" era uma otimização que piorou tudo — mais rápido
  // que o próprio round-trip nunca ajuda, só empilha requisição.
  // Fix: mesma trava "pula o próximo tick se o anterior ainda não respondeu"
  // já usada no MarketScoreBoard, com intervalo realista (5s).
  useEffect(() => {
    let isFetching = false;

    const tick = async () => {
      if (isFetching) return;
      isFetching = true;
      try {
        await fetchAllSources();
      } finally {
        isFetching = false;
      }
    };

    tick(); // Primeira busca imediata

    const refreshInterval = setInterval(tick, 30000); // 🔴 2026-12-29: 5s -> 30s (cota MetaAPI dedicada, HTTP 429)

    return () => clearInterval(refreshInterval);
  }, []);

  // 🎨 Desenhar gráfico no canvas
  useEffect(() => {
    if (!canvasRef.current || history.length < 2) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Responsive canvas
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * window.devicePixelRatio;
    canvas.height = rect.height * window.devicePixelRatio;
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    const width = rect.width;
    const height = rect.height;

    // Clear
    ctx.clearRect(0, 0, width, height);

    // Calcular min/max para escala
    const values = history.map(h => h.value);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const range = maxValue - minValue || 1;

    // Padding
    const padding = 20;
    const chartWidth = width - padding * 2;
    const chartHeight = height - padding * 2;

    // Desenhar linha
    ctx.beginPath();
    ctx.strokeStyle = '#a855f7'; // Purple
    ctx.lineWidth = 2;

    history.forEach((point, i) => {
      const x = padding + (i / (history.length - 1)) * chartWidth;
      const y = padding + chartHeight - ((point.value - minValue) / range) * chartHeight;

      if (i === 0) {
        ctx.moveTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });

    ctx.stroke();

    // Desenhar pontos
    history.forEach((point, i) => {
      const x = padding + (i / (history.length - 1)) * chartWidth;
      const y = padding + chartHeight - ((point.value - minValue) / range) * chartHeight;

      ctx.beginPath();
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#a855f7';
      ctx.fill();
    });

    // Área de preenchimento
    ctx.beginPath();
    ctx.fillStyle = 'rgba(168, 85, 247, 0.1)';
    
    history.forEach((point, i) => {
      const x = padding + (i / (history.length - 1)) * chartWidth;
      const y = padding + chartHeight - ((point.value - minValue) / range) * chartHeight;

      if (i === 0) {
        ctx.moveTo(x, height - padding);
        ctx.lineTo(x, y);
      } else {
        ctx.lineTo(x, y);
      }
    });

    ctx.lineTo(width - padding, height - padding);
    ctx.closePath();
    ctx.fill();

    // Grid horizontal
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    
    for (let i = 0; i <= 4; i++) {
      const y = padding + (i / 4) * chartHeight;
      ctx.beginPath();
      ctx.moveTo(padding, y);
      ctx.lineTo(width - padding, y);
      ctx.stroke();
    }

    // Labels Y-axis
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    
    for (let i = 0; i <= 4; i++) {
      const value = maxValue - (i / 4) * range;
      const y = padding + (i / 4) * chartHeight;
      ctx.fillText(value.toFixed(1), padding - 5, y + 3);
    }

  }, [history]);

  // ✅ 2026-07-20: removido o toast/banner de mudança de status ("Mercado VIX
  // ABERTO/FECHADO", pop-up no canto da tela) a pedido do Cleber — poluía o
  // Dashboard. O badge de status dentro do próprio card do VIX (mais abaixo
  // no JSX) continua refletindo aberto/fechado normalmente, só o pop-up saiu.
  const STALE_TICK_MS = 10 * 60 * 1000; // mesmo limiar já usado no Dashboard
  const isOpen = isRealData && lastTickAt !== null && (Date.now() - lastTickAt.getTime()) < STALE_TICK_MS;

  // ✅ 2026-07-16 (2ª correção): a 1ª tentativa comparava o valor absoluto
  // com a média do próprio histórico — errado. O Cleber esclareceu: o que
  // importa é a MAGNITUDE DA VARIAÇÃO DO DIA (vixChangePercent), não o nível
  // absoluto. Pra um índice de volatilidade, um movimento diário "normal" é
  // até ~1,5-2%; além disso (pra cima OU pra baixo) já é um sinal forte de
  // mudança de regime de risco. +9,88% no dia é um salto grande — tem que
  // acusar ALTO, não "normal" só porque o histórico de sessão (curto,
  // poucos pontos) também já reflete esse mesmo salto.
  const getRiskLevel = (changePercent: number) => {
    const NORMAL_THRESHOLD = 2; // ✅ combinado com o Cleber: até ±2% é normal

    // ✅ 2026-07-16 (3ª correção): cor segue a mesma convenção direcional do
    // badge de variação (positivo=verde, negativo=vermelho) — ALTO
    // correlaciona com variação positiva, BAIXO com negativa.
    if (changePercent > NORMAL_THRESHOLD) return { label: 'ALTO', color: 'emerald', severity: 3 };
    if (changePercent < -NORMAL_THRESHOLD) return { label: 'BAIXO', color: 'red', severity: 1 };
    return { label: 'NORMAL', color: 'yellow', severity: 2 };
  };

  const riskLevel = getRiskLevel(vixChangePercent);
  const isPositive = vixChangePercent >= 0;

  // ✅ 2026-07-16: o rótulo "Últimas 24h" ficou de uma versão antiga que
  // atualizava a cada 30min (48 pontos × 30min = 24h) — o refresh real hoje
  // é a cada 1.5s, então os mesmos 48 pontos cobrem só ~72 segundos, não
  // 24h. Rótulo agora reflete o intervalo real coberto pelo histórico
  // acumulado, calculado a partir dos timestamps reais.
  const historySpanLabel = (() => {
    if (history.length < 2) return 'coletando...';
    const spanMs = history[history.length - 1].timestamp.getTime() - history[0].timestamp.getTime();
    const spanSeconds = Math.round(spanMs / 1000);
    if (spanSeconds < 60) return `últimos ${spanSeconds}s`;
    const spanMinutes = Math.round(spanSeconds / 60);
    return `últimos ${spanMinutes}min`;
  })();

  // ✅ 2026-07-16: o container pai (ModularDashboard.tsx) tem altura fixa
  // (h-[490px]) e este Card não tinha limite/scroll interno — o conteúdo
  // (header + badge de status + alerta + valor principal + gráfico +
  // rodapé) ultrapassava 490px e "estourava" o box visualmente.
  // overflow-y-auto garante que role internamente em vez de vazar.
  return (
    <Card className="p-6 bg-gradient-to-br from-slate-900 via-slate-900 to-purple-900/20 border-slate-800 h-full flex flex-col overflow-y-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-purple-500/20">
            <Activity className="w-5 h-5 text-purple-400" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">VIX S&P 500</h3>
            <p className="text-xs text-slate-400">Índice de Volatilidade Enhanced</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Risk Level Badge — posicionamento dinâmico (Alto/Normal/Baixo)
              relativo à média do histórico real recente, ver getRiskLevel */}
          <Badge
            variant="outline"
            className={`text-xs ${
              riskLevel.color === 'emerald' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400' :
              riskLevel.color === 'yellow' ? 'bg-yellow-500/10 border-yellow-500/30 text-yellow-400' :
              riskLevel.color === 'red' ? 'bg-red-500/10 border-red-500/30 text-red-400' :
              'bg-slate-500/10 border-slate-500/30 text-slate-400'
            }`}
          >
            <AlertTriangle className="w-3 h-3 mr-1" />
            {riskLevel.label}
          </Badge>

          {/* Refresh Button */}
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2"
            onClick={() => fetchAllSources()}
          >
            <RefreshCw className="w-3 h-3" />
          </Button>
        </div>
      </div>

      {/* Market Status Badge — Animated. Status vem do dado real (isRealData +
          idade do tick), nunca de um relógio de pregão fixo — ver comentário
          acima de `isRealData`/`STALE_TICK_MS`. */}
      <div
        className={`
          mb-4 px-4 py-2 rounded-lg border flex items-center gap-2 transition-all duration-300
          ${isOpen
            ? 'bg-emerald-500/20 border-emerald-500/30 animate-pulse'
            : 'bg-slate-500/20 border-slate-500/30'
          }
        `}
        style={{
          transform: animationRef.current > 0 && animationRef.current < 30
            ? `scale(${1 + Math.sin(animationRef.current * 0.2) * 0.1})`
            : 'scale(1)'
        }}
      >
        <Clock className="w-4 h-4" />
        <span className="text-xs font-bold uppercase tracking-wider">
          {isOpen ? '🟢 MERCADO ABERTO' : '🔒 MERCADO FECHADO'}
        </span>
        <span className="text-xs text-slate-400 ml-auto">
          {lastTickAt ? `último negócio: ${lastTickAt.toLocaleTimeString('pt-BR')}` : 'aguardando...'}
        </span>
      </div>

      {/* Extreme Volatility Alert */}
      {extremeVolatility && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/10 border border-red-500/30 animate-pulse">
          <div className="flex items-center gap-2">
            <Zap className="w-5 h-5 text-red-400" />
            <div>
              <p className="text-sm font-bold text-red-400">VOLATILIDADE EXTREMA</p>
              <p className="text-xs text-red-400/70">VIX acima de 30 - Alto risco no mercado</p>
            </div>
          </div>
        </div>
      )}

      {/* Main Value */}
      <div className="mb-4">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8">
            <div className="w-2 h-2 bg-purple-400 rounded-full animate-pulse" />
            <span className="text-sm text-slate-400">Carregando...</span>
          </div>
        ) : (
          <>
            {/* VIX Value */}
            <div className="text-center mb-3">
              <div className="text-5xl font-mono font-bold text-white mb-1">
                {currentVIX > 0 ? currentVIX.toFixed(2) : '—'}
              </div>
              {!isRealData && (
                <div className="text-xs text-amber-400 mb-1">
                  {currentVIX > 0 ? 'Sem cotação nova — mostrando o último valor real' : 'Sem dado real da corretora no momento'}
                </div>
              )}
              <div className="text-xs text-slate-500 uppercase tracking-wider font-bold">
                Índice de Volatilidade
              </div>
            </div>

            {/* Change Today — ✅ 2026-07-16: convenção direcional padrão
                (positivo = verde, negativo = vermelho), igual todo o resto
                do app. Antes era invertido de propósito (VIX subindo = ruim
                pro apetite a risco = vermelho), mas isso confundia — o
                Cleber espera a mesma convenção visual de qualquer outro
                ativo: sobe = verde, cai = vermelho. */}
            <div className={`
              flex items-center justify-center gap-2 px-4 py-2 rounded-lg border
              ${isPositive
                ? 'bg-emerald-500/10 border-emerald-500/30'
                : 'bg-rose-500/10 border-rose-500/30'
              }
            `}>
              {isPositive ? (
                <TrendingUp className="w-5 h-5 text-emerald-400" />
              ) : (
                <TrendingDown className="w-5 h-5 text-rose-400" />
              )}
              <div className="flex items-baseline gap-2">
                <span className={`text-2xl font-mono font-bold ${
                  isPositive ? 'text-emerald-400' : 'text-rose-400'
                }`}>
                  {isPositive ? '+' : ''}{vixChangePercent.toFixed(2)}%
                </span>
                <span className={`text-sm font-mono ${
                  isPositive ? 'text-emerald-400/70' : 'text-rose-400/70'
                }`}>
                  ({isPositive ? '+' : ''}{vixChange.toFixed(2)})
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Chart */}
      <div className="mb-4">
        <div className="flex items-center gap-2 mb-2">
          <BarChart3 className="w-4 h-4 text-purple-400" />
          <span className="text-xs font-bold text-slate-400 uppercase">{historySpanLabel}</span>
          <span className="text-xs text-slate-500">({history.length} pontos)</span>
        </div>
        <div className="relative h-24 bg-slate-900/50 rounded-lg border border-slate-800 p-2">
          <canvas 
            ref={canvasRef} 
            className="w-full h-full"
            style={{ width: '100%', height: '100%' }}
          />
        </div>
      </div>

      {/* Source Comparison */}
      {(comparison.metaApi !== null || comparison.yahoo !== null) && (
        <div className="mb-4 p-3 rounded-lg bg-slate-800/50 border border-slate-700">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="w-4 h-4 text-blue-400" />
            <span className="text-xs font-bold text-slate-300 uppercase">Comparação de Fontes</span>
          </div>
          
          <div className="grid grid-cols-2 gap-2 text-xs">
            {comparison.metaApi !== null && (
              <div className="flex items-center justify-between">
                <span className="text-slate-400">MT5:</span>
                <span className="font-mono font-bold text-white">{comparison.metaApi.toFixed(2)}</span>
              </div>
            )}
            {comparison.yahoo !== null && (
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Yahoo:</span>
                <span className="font-mono font-bold text-white">{comparison.yahoo.toFixed(2)}</span>
              </div>
            )}
          </div>

          {comparison.difference !== null && (
            <div className="mt-2 pt-2 border-t border-slate-700 flex items-center justify-between">
              <span className="text-xs text-slate-400">Diferença:</span>
              <div className="flex items-center gap-2">
                <span className={`text-xs font-mono font-bold ${
                  comparison.divergence ? 'text-yellow-400' : 'text-emerald-400'
                }`}>
                  {comparison.difference.toFixed(2)}
                </span>
                {comparison.divergence ? (
                  <AlertCircle className="w-3 h-3 text-yellow-400" />
                ) : (
                  <CheckCircle className="w-3 h-3 text-emerald-400" />
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Footer Info */}
      <div className="mt-auto pt-3 border-t border-slate-800">
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="text-slate-500 block mb-1">Sessão:</span>
            <span className="font-mono font-bold text-white">{isOpen ? 'ABERTO' : 'FECHADO'}</span>
          </div>
          <div>
            <span className="text-slate-500 block mb-1">Fonte:</span>
            <span className="font-mono font-bold text-white">{isRealData ? 'Corretora (real)' : 'sem dado real'}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}