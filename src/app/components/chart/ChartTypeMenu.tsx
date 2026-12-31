import { CandlestickChart, X } from 'lucide-react';
import { DEFAULT_CHART_TYPE_PREFS, RENKO_PERIODS, type ChartType, type ChartTypePrefs } from './heikinAshi';

interface Props {
  prefs: ChartTypePrefs;
  onChange: (prefs: ChartTypePrefs) => void;
  onClose: () => void;
}

const TYPE_LABEL: Record<ChartType, string> = { candles: 'Candles', 'heikin-ashi': 'Heikin Ashi', renko: 'Renko' };

/** Janela de tipo de gráfico e preferências (desktop e celular). */
export function ChartTypePanel({ prefs, onChange, onClose }: Props) {
  const set = (patch: Partial<ChartTypePrefs>) => onChange({ ...prefs, ...patch });
  const ha = prefs.type === 'heikin-ashi';
  const renko = prefs.type === 'renko';
  const types: ChartType[] = ['candles', 'heikin-ashi', 'renko'];
  return (
    <div className="fixed inset-0 z-[400] flex items-end justify-center bg-black/60 md:items-center" onClick={onClose}>
      <div className="w-full max-w-sm space-y-4 rounded-t-2xl border border-gray-800 bg-[#0a0a0a] p-4 md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-white">Tipo de gráfico</h3>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-gray-400 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {types.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => set({ type: id })}
              className={`rounded-lg border px-2 py-2 text-xs font-bold ${prefs.type === id ? 'border-purple-500 bg-purple-500/15 text-white' : 'border-gray-700 text-gray-400 hover:text-white'}`}
            >
              {TYPE_LABEL[id]}
            </button>
          ))}
        </div>
        {(ha || renko) && (
          <div className="space-y-3 text-xs text-gray-300">
            {([['upColor', 'Cor de alta'], ['downColor', 'Cor de baixa']] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between">
                {label}
                <input type="color" value={prefs[key]} onChange={(e) => set({ [key]: e.target.value })} className="h-7 w-12 cursor-pointer bg-transparent" />
              </label>
            ))}
          </div>
        )}
        {ha && (
          <div className="space-y-3 text-xs text-gray-300">
            {([['hollowUp', 'Candle de alta vazado'], ['wicks', 'Mostrar pavios']] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between">
                {label}
                <input type="checkbox" checked={prefs[key]} onChange={(e) => set({ [key]: e.target.checked })} className="h-4 w-4 accent-purple-500" />
              </label>
            ))}
            <p className="text-[11px] text-gray-500">Heikin Ashi é uma média dos candles. Preço atual, ordens, stop, alvo e indicadores continuam nos valores reais.</p>
          </div>
        )}
        {renko && (
          <div className="space-y-3 text-xs text-gray-300">
            <label className="flex items-center justify-between gap-3">
              Tamanho do bloco
              <input
                value={prefs.renkoBox > 0 ? String(prefs.renkoBox) : ''}
                onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); set({ renkoBox: v > 0 ? v : 0 }); }}
                inputMode="decimal"
                placeholder="automático"
                className="w-28 rounded border border-gray-700 bg-black px-2 py-1 text-right text-white"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <span>Período do ATR (automático)</span>
              <div className="grid grid-cols-3 rounded bg-black/50 p-0.5">
                {RENKO_PERIODS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => set({ renkoPeriod: p })}
                    className={`rounded px-2.5 py-1 tabular-nums ${prefs.renkoPeriod === p ? 'bg-purple-500/25 text-purple-200' : 'text-gray-400 hover:text-white'}`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-gray-500">Renko desenha só blocos de preço; o tempo do eixo segue os candles reais. Sem valor, o bloco é o ATR dos candles fechados.</p>
          </div>
        )}
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => onChange({ ...DEFAULT_CHART_TYPE_PREFS, type: prefs.type })} className="text-purple-300 hover:underline">
            Restaurar padrão
          </button>
        </div>
      </div>
    </div>
  );
}

export function ChartTypeButton({ type, onClick }: { type: ChartType; onClick: () => void }) {
  const on = type !== 'candles';
  return (
    <button
      type="button"
      onClick={onClick}
      title="Tipo de gráfico"
      aria-pressed={on}
      className={`flex shrink-0 items-center gap-2 px-3 py-1.5 text-xs font-bold rounded border transition-all ${on ? 'bg-purple-600 text-white border-purple-400 shadow-[0_0_12px_rgba(168,85,247,0.55)]' : 'bg-black text-gray-400 border-gray-700 hover:text-white hover:bg-gray-800'}`}
    >
      <CandlestickChart className="w-3.5 h-3.5" />
      <span>{TYPE_LABEL[type]}</span>
    </button>
  );
}
