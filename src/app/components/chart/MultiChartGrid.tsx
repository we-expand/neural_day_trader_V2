// 2026-12-02 (pedido do Cleber): até 4 gráficos lado a lado na área do Gráfico, cada um
// com seu próprio ativo e tempo gráfico. Aberto pelo botão "Multi-Gráfico" ao lado do Backtest.
// Candles reais (mesmo `fetchCandles` do gráfico principal) — sem dado, o painel diz que não há
// dado; nunca desenha candle inventado. Configuração salva no navegador (localStorage).
import { useEffect, useRef, useState } from 'react';
import { init, dispose } from 'klinecharts';
import type { Chart, KLineData } from 'klinecharts';
import { X } from 'lucide-react';
import { fetchCandles } from '@/app/services/market-service';
import { ALL_ASSETS } from '@/app/config/assetDatabase';

const TIMEFRAMES = ['1m', '5m', '15m', '30m', '1H', '2H', '4H', '1D', '1W'] as const;
type Layout = 1 | 2 | 4;
interface PaneConfig { symbol: string; timeframe: string }

const STORAGE_KEY = 'neural_multichart_v1';
const REFRESH_MS = 15_000;

function loadConfig(fallbackSymbol: string): { layout: Layout; panes: PaneConfig[] } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.panes) && parsed.panes.length === 4) return parsed;
    }
  } catch { /* config corrompida: volta ao padrão */ }
  return {
    layout: 4,
    panes: [
      { symbol: fallbackSymbol, timeframe: '5m' },
      { symbol: fallbackSymbol, timeframe: '15m' },
      { symbol: fallbackSymbol, timeframe: '1H' },
      { symbol: fallbackSymbol, timeframe: '4H' },
    ],
  };
}

function ChartPane({ config, onChange }: { config: PaneConfig; onChange: (c: PaneConfig) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [lastPrice, setLastPrice] = useState<number | null>(null);
  const [symbolDraft, setSymbolDraft] = useState(config.symbol);

  useEffect(() => setSymbolDraft(config.symbol), [config.symbol]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = init(el, {
      styles: {
        grid: { horizontal: { color: '#1f2937' }, vertical: { color: '#1f2937' } },
        candle: { bar: { upColor: '#22c55e', downColor: '#ef4444', noChangeColor: '#9ca3af', upBorderColor: '#22c55e', downBorderColor: '#ef4444', upWickColor: '#22c55e', downWickColor: '#ef4444' } },
      },
    } as any);
    chartRef.current = chart;
    const ro = new ResizeObserver(() => chart?.resize());
    ro.observe(el);
    return () => { ro.disconnect(); dispose(el); chartRef.current = null; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let first = true;
    setStatus('loading');
    setLastPrice(null);
    const load = async () => {
      try {
        const candles = await fetchCandles(config.symbol, config.timeframe, 200);
        if (cancelled) return;
        if (!candles?.length) { if (first) setStatus('error'); return; }
        const data: KLineData[] = candles.map(c => ({ timestamp: c.timestamp, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume }));
        chartRef.current?.applyNewData(data);
        setLastPrice(data[data.length - 1].close);
        setStatus('ok');
        first = false;
      } catch {
        if (!cancelled && first) setStatus('error');
      }
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => { cancelled = true; clearInterval(id); };
  }, [config.symbol, config.timeframe]);

  const commitSymbol = () => {
    const s = symbolDraft.trim().toUpperCase();
    if (s && s !== config.symbol) onChange({ ...config, symbol: s });
  };

  return (
    <div className="relative flex flex-col min-h-0 min-w-0 border border-gray-800 bg-black">
      <div className="flex items-center gap-1 px-2 py-1 border-b border-gray-800 bg-gray-950 text-xs">
        <input
          list="multichart-symbols"
          value={symbolDraft}
          onChange={e => setSymbolDraft(e.target.value)}
          onBlur={commitSymbol}
          onKeyDown={e => { if (e.key === 'Enter') commitSymbol(); }}
          className="w-24 bg-black border border-gray-700 rounded px-1.5 py-0.5 text-white font-bold uppercase"
        />
        <div className="flex gap-0.5 overflow-x-auto">
          {TIMEFRAMES.map(tf => (
            <button
              key={tf}
              onClick={() => onChange({ ...config, timeframe: tf })}
              className={`px-1.5 py-0.5 rounded ${tf === config.timeframe ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'}`}
            >{tf}</button>
          ))}
        </div>
        <span className="ml-auto text-gray-300 font-mono">{lastPrice ?? ''}</span>
      </div>
      {/* o container do klinecharts não pode ter filhos React (mesma regra do ChartView) */}
      <div className="relative flex-1 min-h-0">
        <div ref={containerRef} className="absolute inset-0" />
        {status !== 'ok' && (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-gray-400 pointer-events-none">
            {status === 'loading' ? `Carregando ${config.symbol} ${config.timeframe}...` : `Sem dados para ${config.symbol} ${config.timeframe}`}
          </div>
        )}
      </div>
    </div>
  );
}

export function MultiChartGrid({ initialSymbol, onClose }: { initialSymbol: string; onClose: () => void }) {
  const [state, setState] = useState(() => loadConfig(initialSymbol));

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* sem storage */ }
  }, [state]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const visible = state.panes.slice(0, state.layout);
  const gridClass = state.layout === 1 ? 'grid-cols-1 grid-rows-1' : state.layout === 2 ? 'grid-cols-2 grid-rows-1' : 'grid-cols-1 md:grid-cols-2 grid-rows-4 md:grid-rows-2';

  return (
    <div className="absolute inset-0 z-[230] flex flex-col bg-black">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-gray-800 bg-gray-950 text-xs">
        <span className="font-bold text-white">Multi-Gráfico</span>
        {([1, 2, 4] as Layout[]).map(n => (
          <button
            key={n}
            onClick={() => setState(s => ({ ...s, layout: n }))}
            className={`px-2 py-0.5 rounded border ${state.layout === n ? 'bg-blue-600 border-blue-500 text-white' : 'border-gray-700 text-gray-400 hover:text-white'}`}
          >{n} {n === 1 ? 'gráfico' : 'gráficos'}</button>
        ))}
        <button onClick={onClose} className="ml-auto flex items-center gap-1 text-gray-400 hover:text-white" title="Fechar (Esc)">
          <X className="w-4 h-4" /> Fechar
        </button>
      </div>
      <div className={`flex-1 min-h-0 grid ${gridClass}`}>
        {visible.map((p, i) => (
          <ChartPane
            key={i}
            config={p}
            onChange={c => setState(s => ({ ...s, panes: s.panes.map((x, j) => (j === i ? c : x)) }))}
          />
        ))}
      </div>
      <datalist id="multichart-symbols">
        {ALL_ASSETS.map(a => <option key={a.symbol} value={a.symbol}>{a.name}</option>)}
      </datalist>
    </div>
  );
}
