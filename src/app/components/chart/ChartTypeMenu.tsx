import { CandlestickChart, X } from 'lucide-react';
import { DEFAULT_CHART_TYPE_PREFS, type ChartTypePrefs } from './heikinAshi';

interface Props {
  prefs: ChartTypePrefs;
  onChange: (prefs: ChartTypePrefs) => void;
  onClose: () => void;
}

/** Janela de tipo de gráfico e preferências (desktop e celular). */
export function ChartTypePanel({ prefs, onChange, onClose }: Props) {
  const set = (patch: Partial<ChartTypePrefs>) => onChange({ ...prefs, ...patch });
  const ha = prefs.type === 'heikin-ashi';
  return (
    <div className="fixed inset-0 z-[400] flex items-end justify-center bg-black/60 md:items-center" onClick={onClose}>
      <div className="w-full max-w-sm space-y-4 rounded-t-2xl border border-gray-800 bg-[#0a0a0a] p-4 md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Tipo de gráfico</h3>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-gray-400 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {([['candles', 'Candles'], ['heikin-ashi', 'Heikin Ashi']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => set({ type: id })}
              className={`rounded-lg border px-3 py-2 text-xs font-bold ${prefs.type === id ? 'border-blue-500 bg-blue-500/15 text-white' : 'border-gray-700 text-gray-400 hover:text-white'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {ha && (
          <div className="space-y-3 text-xs text-gray-300">
            {([['upColor', 'Cor de alta'], ['downColor', 'Cor de baixa']] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between">
                {label}
                <input type="color" value={prefs[key]} onChange={(e) => set({ [key]: e.target.value })} className="h-7 w-12 cursor-pointer bg-transparent" />
              </label>
            ))}
            {([['hollowUp', 'Candle de alta vazado'], ['wicks', 'Mostrar pavios']] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between">
                {label}
                <input type="checkbox" checked={prefs[key]} onChange={(e) => set({ [key]: e.target.checked })} className="h-4 w-4 accent-blue-500" />
              </label>
            ))}
            <button type="button" onClick={() => onChange({ ...DEFAULT_CHART_TYPE_PREFS, type: 'heikin-ashi' })} className="text-blue-400 hover:underline">
              Restaurar padrão
            </button>
            <p className="text-[11px] text-gray-500">Heikin Ashi é uma média dos candles. Preço atual, ordens, stop, alvo e indicadores continuam nos valores reais.</p>
          </div>
        )}
      </div>
    </div>
  );
}

export function ChartTypeButton({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="Tipo de gráfico"
      className={`flex shrink-0 items-center gap-2 px-3 py-1.5 text-xs font-bold rounded border transition-all ${active ? 'bg-gray-700 text-white border-gray-600' : 'bg-black text-gray-400 border-gray-700 hover:text-white hover:bg-gray-800'}`}
    >
      <CandlestickChart className="w-3.5 h-3.5" />
      <span>{active ? 'Heikin Ashi' : 'Candles'}</span>
    </button>
  );
}
