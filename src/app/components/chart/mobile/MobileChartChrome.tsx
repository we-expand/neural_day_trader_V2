import { useState } from 'react';
import { SlidersHorizontal, Activity, ArrowDownUp, CandlestickChart, ChevronDown, History, LayoutDashboard, Menu, MoreHorizontal, Pencil, Settings as SettingsIcon } from 'lucide-react';

interface TopBarProps {
  symbol: string;
  price: string | null;
  changePercent: number;
  isStale: boolean;
  mode: 'DEMO' | 'LIVE' | null;
  timeframe: string;
  timeframes: string[];
  countdown: string;
  drawingOpen: boolean;
  onOpenMenu?: () => void;
  onSymbol: () => void;
  onTimeframe: (tf: string) => void;
  onIndicators: () => void;
  onToggleDrawing: () => void;
  onMenu: () => void;
}

const iconButton = 'flex h-11 w-10 shrink-0 items-center justify-center rounded-lg text-gray-400 active:bg-white/10';
const sheetItem = 'w-full px-4 py-3 text-left text-sm font-semibold text-gray-200 active:bg-white/10';

export function MobileChartTopBar(p: TopBarProps) {
  const [open, setOpen] = useState<'timeframe' | null>(null);
  const toggle = (panel: 'timeframe') => setOpen((v) => (v === panel ? null : panel));
  const run = (action: () => void) => () => { setOpen(null); action(); };
  const up = p.changePercent >= 0;

  return (
    <div className="relative z-[80] shrink-0 border-b border-gray-800 bg-black pt-[calc(env(safe-area-inset-top)+10px)]">
      <div className="flex h-12 items-center gap-0.5 px-1">
        {p.onOpenMenu && (
          <button type="button" onClick={p.onOpenMenu} className={iconButton} aria-label="Menu">
            <Menu className="h-5 w-5" />
          </button>
        )}

        <button type="button" onClick={run(p.onSymbol)} className="min-w-0 flex-1 px-1 text-left">
          <span className="flex items-center gap-1 leading-tight">
            <span className="truncate text-sm font-bold text-white">{p.symbol}</span>
            <ChevronDown className="h-3 w-3 shrink-0 text-gray-500" />
            {p.mode && (
              <span className={`rounded px-1 text-[9px] font-bold tracking-widest ${p.mode === 'LIVE' ? 'bg-red-500/15 text-red-300' : 'bg-blue-500/10 text-blue-300'}`}>{p.mode}</span>
            )}
          </span>
          <span className="flex items-center gap-1.5 whitespace-nowrap font-mono text-[11px] leading-tight tabular-nums">
            {p.isStale && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" title="Preço desatualizado" />}
            <span className="text-gray-300">{p.price ?? '—'}</span>
            <span className={up ? 'text-emerald-400' : 'text-red-400'}>{up ? '+' : ''}{p.changePercent.toFixed(2)}%</span>
          </span>
        </button>

        <button type="button" onClick={() => toggle('timeframe')} className="flex h-11 shrink-0 flex-col items-center justify-center rounded-lg px-2 active:bg-white/10">
          <span className="text-sm font-bold leading-tight text-blue-400">{p.timeframe}</span>
          <span className="font-mono text-[9px] leading-tight text-gray-500 tabular-nums">{p.countdown}</span>
        </button>
        <button type="button" onClick={run(p.onIndicators)} className={iconButton} aria-label="Indicadores">
          <Activity className="h-5 w-5" />
        </button>
        <button type="button" onClick={run(p.onToggleDrawing)} className={`${iconButton} ${p.drawingOpen ? 'bg-blue-500/15 !text-blue-400' : ''}`} aria-label="Ferramentas de desenho" aria-pressed={p.drawingOpen}>
          <Pencil className="h-5 w-5" />
        </button>
        <button type="button" onClick={p.onMenu} className={iconButton} aria-label={`Menu de ${p.symbol}`}>
          <MoreHorizontal className="h-5 w-5" />
        </button>
      </div>

      {open && <div className="fixed inset-0 z-0" onClick={() => setOpen(null)} />}
      {open === 'timeframe' && (
        <div className="absolute inset-x-2 top-full mt-1 grid grid-cols-5 gap-1 rounded-xl border border-gray-800 bg-[#131313] p-2 shadow-2xl">
          {p.timeframes.map((tf) => (
            <button key={tf} type="button" onClick={run(() => p.onTimeframe(tf))} className={`h-11 rounded-lg text-sm font-bold ${tf === p.timeframe ? 'bg-blue-500 text-white' : 'text-gray-400 active:bg-white/10'}`}>
              {tf}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface TabBarProps {
  ticketOpen: boolean;
  openPositions: number;
  onToggleTicket: () => void;
  onNavigate?: (view: 'dashboard' | 'performance' | 'settings') => void;
}

export function MobileChartTabBar({ ticketOpen, openPositions, onToggleTicket, onNavigate }: TabBarProps) {
  const tab = (label: string, Icon: typeof History, onClick: () => void, active = false, badge = 0) => (
    <button type="button" onClick={onClick} className={`relative flex h-14 flex-1 flex-col items-center justify-center gap-1 text-[10px] font-semibold ${active ? 'text-blue-400' : 'text-gray-500'}`}>
      <Icon className="h-5 w-5" />
      {label}
      {badge > 0 && <span className="absolute right-1/2 top-1.5 -mr-5 min-w-4 rounded-full bg-blue-500 px-1 text-[9px] font-bold leading-4 text-white">{badge}</span>}
    </button>
  );
  return (
    <nav className="flex shrink-0 border-t border-gray-800 bg-black pb-[env(safe-area-inset-bottom)] [@media(max-height:500px)]:hidden">
      {tab('Painel', LayoutDashboard, () => onNavigate?.('dashboard'))}
      {tab('Gráfico', CandlestickChart, () => {}, true)}
      {tab('Negociar', ArrowDownUp, onToggleTicket, ticketOpen, openPositions)}
      {tab('Histórico', History, () => onNavigate?.('performance'))}
      {tab('Ajustes', SettingsIcon, () => onNavigate?.('settings'))}
    </nav>
  );
}

/**
 * Botão flutuante de ajustes do gráfico (celular): pastilha de vidro com anel
 * em degradê que gira devagar. Abre o menu central de opções.
 */
export function MobileChartAdjustButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Ajustes do gráfico"
      className="group absolute bottom-4 right-[4.5rem] z-[60] h-14 w-14 rounded-full transition-transform duration-150 active:scale-90"
    >
      {/* anel em degradê girando */}
      <span className="absolute inset-0 animate-[spin_6s_linear_infinite] rounded-full bg-[conic-gradient(from_0deg,#3b82f6,#8b5cf6,#10b981,#f59e0b,#3b82f6)] opacity-90 blur-[0.5px]" />
      {/* brilho */}
      <span className="absolute -inset-2 rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.35),transparent_65%)]" />
      {/* miolo de vidro */}
      <span className="absolute inset-[3px] flex items-center justify-center rounded-full bg-[#0d0f14]/90 backdrop-blur-md">
        <SlidersHorizontal className="h-6 w-6 text-white" strokeWidth={2} />
      </span>
    </button>
  );
}
