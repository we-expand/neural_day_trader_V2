// 2026-12-02 (pedido do Cleber): até 4 gráficos lado a lado na área do Gráfico, cada um com seu próprio ativo e tempo.
// 2026-12-16 (pedido do Cleber: "tem que estar completamente igual ao gráfico simples"): cada pane agora é o MESMO
// ChartView do gráfico simples (toolbar, menu do botão direito, desenhos, indicadores), em modo `paneMode`.
// Configuração de ativo/tempo de cada pane salva no navegador (localStorage).
import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { ChartView } from '@/app/components/ChartView';
import type { Timeframe } from '@/app/components/ChartView';

type Layout = 1 | 2 | 4;
interface PaneConfig { symbol: string; timeframe: string }

const STORAGE_KEY = 'neural_multichart_v1';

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
      <div className="flex items-center gap-2 h-[30px] px-3 border-b border-white/5 bg-black text-[11px]">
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
          <div key={i} className="relative min-h-0 min-w-0 overflow-hidden border border-gray-800">
            <ChartView
              paneMode
              paneInitialSymbol={p.symbol}
              paneInitialTimeframe={p.timeframe as Timeframe}
              onPaneChange={({ symbol, timeframe }) =>
                setState(s => {
                  const cur = s.panes[i];
                  if (cur && cur.symbol === symbol && cur.timeframe === timeframe) return s;
                  return { ...s, panes: s.panes.map((x, j) => (j === i ? { symbol, timeframe } : x)) };
                })
              }
            />
          </div>
        ))}
      </div>
    </div>
  );
}
