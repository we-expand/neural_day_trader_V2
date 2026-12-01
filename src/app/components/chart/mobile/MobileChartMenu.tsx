import { useState } from 'react';
import { ChevronLeft, Trash2 } from 'lucide-react';

export interface DrawingItem { id: string; label: string }

interface MenuProps {
  symbol: string;
  ticketOpen: boolean;
  drawingToolsOpen: boolean;
  drawingsHidden: boolean;
  drawingsLocked: boolean;
  gridOn: boolean;
  srOn: boolean;
  getDrawings: () => DrawingItem[];
  onClose: () => void;
  onToggleTicket: () => void;
  onIndicators: () => void;
  onToggleDrawingTools: () => void;
  onDeleteDrawing: (id: string) => void;
  onDeleteAll: () => void;
  onToggleHidden: () => void;
  onToggleLocked: () => void;
  onToggleGrid: () => void;
  onToggleSr: () => void;
  onReplay: () => void;
  onBacktest: () => void;
}

const row = 'flex h-12 w-full items-center justify-between rounded-xl bg-white/5 px-4 text-[15px] font-semibold text-gray-100 active:bg-white/15';

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={`flex h-6 w-10 items-center rounded-full p-0.5 transition-colors ${on ? 'bg-blue-500' : 'bg-gray-700'}`}>
      <span className={`h-5 w-5 rounded-full bg-white transition-transform ${on ? 'translate-x-4' : ''}`} />
    </span>
  );
}

/** Menu do ativo, no padrão do MT5: Negociação, Indicadores, Objetos, Configurações, Cancelar. */
export function MobileChartMenu(p: MenuProps) {
  const [page, setPage] = useState<'main' | 'objects' | 'settings'>('main');
  const [drawings, setDrawings] = useState<DrawingItem[]>([]);
  const act = (fn: () => void) => () => { p.onClose(); fn(); };
  const refresh = () => setDrawings(p.getDrawings());

  return (
    <div className="fixed inset-0 z-[240] flex items-end bg-black/70" onClick={p.onClose}>
      <div
        className="mx-auto w-full max-w-md space-y-2 rounded-t-2xl border-t border-gray-800 bg-[#101010] p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Menu de ${p.symbol}`}
      >
        {page === 'main' ? (
          <>
            <p className="px-1 pb-1 text-xs font-bold uppercase tracking-widest text-gray-500">{p.symbol}</p>
            <button type="button" className={row} onClick={act(p.onToggleTicket)}>
              <span>Negociação</span>
              <span className="text-xs font-bold text-gray-400">{p.ticketOpen ? 'RECOLHER' : 'ABRIR'}</span>
            </button>
            <button type="button" className={row} onClick={act(p.onIndicators)}>Indicadores</button>
            <button type="button" className={row} onClick={() => { refresh(); setPage('objects'); }}>Objetos</button>
            <button type="button" className={row} onClick={() => setPage('settings')}>Configurações</button>
            <button type="button" className="flex h-12 w-full items-center justify-center rounded-xl bg-white/10 text-[15px] font-bold text-gray-300 active:bg-white/20" onClick={p.onClose}>Cancelar</button>
          </>
        ) : (
          <>
            <button type="button" className="flex h-10 items-center gap-1 px-1 text-sm font-bold text-blue-400" onClick={() => setPage('main')}>
              <ChevronLeft className="h-4 w-4" /> {page === 'objects' ? 'Objetos' : 'Configurações'}
            </button>

            {page === 'objects' && (
              <>
                <button type="button" className={row} onClick={act(p.onToggleDrawingTools)}>
                  <span>Ferramentas de desenho</span>
                  <span className="text-xs font-bold text-gray-400">{p.drawingToolsOpen ? 'ESCONDER' : 'MOSTRAR'}</span>
                </button>
                <button type="button" className={row} onClick={p.onToggleHidden}><span>Ocultar objetos</span><Toggle on={p.drawingsHidden} /></button>
                <button type="button" className={row} onClick={p.onToggleLocked}><span>Travar objetos</span><Toggle on={p.drawingsLocked} /></button>
                <div className="max-h-[32dvh] space-y-1 overflow-y-auto">
                  {drawings.length === 0 && <p className="px-2 py-3 text-center text-sm text-gray-500">Nenhum objeto no gráfico.</p>}
                  {drawings.map((d) => (
                    <div key={d.id} className="flex h-11 items-center justify-between rounded-lg bg-white/5 pl-4 pr-1 text-sm text-gray-200">
                      <span className="truncate">{d.label}</span>
                      <button type="button" aria-label={`Apagar ${d.label}`} className="flex h-10 w-10 items-center justify-center text-red-400 active:bg-white/10" onClick={() => { p.onDeleteDrawing(d.id); refresh(); }}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                {drawings.length > 0 && (
                  <button type="button" className="flex h-12 w-full items-center justify-center rounded-xl bg-red-500/15 text-[15px] font-bold text-red-300 active:bg-red-500/25" onClick={() => { p.onDeleteAll(); refresh(); }}>
                    Apagar todos
                  </button>
                )}
              </>
            )}

            {page === 'settings' && (
              <>
                <button type="button" className={row} onClick={p.onToggleGrid}><span>Grade</span><Toggle on={p.gridOn} /></button>
                <button type="button" className={row} onClick={p.onToggleSr}><span>Suportes e resistências</span><Toggle on={p.srOn} /></button>
                <button type="button" className={row} onClick={act(p.onReplay)}>Replay de mercado</button>
                <button type="button" className={row} onClick={act(p.onBacktest)}>Backtest</button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
