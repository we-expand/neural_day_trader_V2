import { useEffect, useState, type ReactNode } from 'react';
import { FibChannelIcon, FibExtensionIcon, FibRetracementIcon, FibSpeedArcsIcon, FibSpeedFanIcon } from '../FibonacciIcons';
import {
  Activity, ArrowDownUp, Check, Loader2, Magnet, Save, Smile, ChevronLeft, ChevronRight, EyeOff, FlaskConical, Grid3x3,
  ArrowUpRight, Circle, Eye, GitFork, Layers, Ruler, Square, Triangle, Lock, LockOpen, Minus, PenLine, Slash, TriangleRight, Type, Rewind, Settings2, Shapes, Trash2, X,
} from 'lucide-react';

export interface DrawingItem { id: string; label: string; type?: string; kind?: string }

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
  onChartType: () => void;
  onRenko: () => void;
  onToggleDrawingTools: () => void;
  onDeleteDrawing: (id: string) => void;
  onDeleteAll: () => void;
  onToggleHidden: () => void;
  onToggleLocked: () => void;
  /** Modo magnético: novos desenhos se encaixam no OHLC do candle mais próximo. */
  magnetOn: boolean;
  onToggleMagnet: () => void;
  onToggleGrid: () => void;
  onToggleSr: () => void;
  onReplay: () => void;
  onBacktest: () => void;
  /** Liga uma ferramenta de desenho pelo id da barra (ex.: 'fib-extension', 'text'). */
  onSelectTool: (tool: string) => void;
  /** Ícone (emoji) escolhido: vira marcador no gráfico no próximo toque. */
  onEmojiSelect: (emoji: string) => void;
  /** Salva indicadores, objetos e ajustes no servidor. true = salvou. */
  onSaveLayout: () => Promise<boolean>;
}

type Tone = 'blue' | 'violet' | 'amber' | 'emerald' | 'cyan' | 'rose' | 'slate';

const TONES: Record<Tone, string> = {
  blue: 'from-blue-500/25 to-blue-500/5 text-blue-300 ring-blue-400/20',
  violet: 'from-violet-500/25 to-violet-500/5 text-violet-300 ring-violet-400/20',
  amber: 'from-amber-500/25 to-amber-500/5 text-amber-300 ring-amber-400/20',
  emerald: 'from-emerald-500/25 to-emerald-500/5 text-emerald-300 ring-emerald-400/20',
  cyan: 'from-cyan-500/25 to-cyan-500/5 text-cyan-300 ring-cyan-400/20',
  rose: 'from-rose-500/25 to-rose-500/5 text-rose-300 ring-rose-400/20',
  slate: 'from-slate-400/20 to-slate-400/5 text-slate-300 ring-slate-300/15',
};

function IconTile({ icon: Icon, tone }: { icon: typeof Activity; tone: Tone }) {
  return (
    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b ring-1 ring-inset ${TONES[tone]}`}>
      <Icon className="h-[18px] w-[18px]" strokeWidth={2} />
    </span>
  );
}

function Toggle({ on }: { on: boolean }) {
  return (
    <span className={`flex h-[26px] w-[44px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 ${on ? 'bg-blue-500 shadow-[0_0_12px_rgba(59,130,246,0.45)]' : 'bg-white/10'}`}>
      <span className={`h-5 w-5 rounded-full bg-white shadow transition-transform duration-200 ${on ? 'translate-x-[18px]' : ''}`} />
    </span>
  );
}

interface RowProps {
  icon: typeof Activity;
  tone: Tone;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onClick: () => void;
}

/** Linha de lista agrupada: ícone em pastilha, título, legenda e ação à direita. */
function Row({ icon, tone, title, subtitle, trailing, onClick }: RowProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-[58px] w-full items-center gap-3 px-3.5 py-2 text-left transition-colors active:bg-white/[0.06]"
    >
      <IconTile icon={icon} tone={tone} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold text-white">{title}</span>
        {subtitle && <span className="block truncate text-[12px] text-slate-500">{subtitle}</span>}
      </span>
      {trailing ?? <ChevronRight className="h-4 w-4 shrink-0 text-slate-600" />}
    </button>
  );
}

/** Bloco grande e arredondado da grade principal. */
function Tile({ icon: Icon, tone, title, subtitle, onClick }: { icon: typeof Activity; tone: Tone; title: string; subtitle: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex aspect-square flex-col justify-between rounded-[24px] border border-white/[0.07] bg-white/[0.035] p-4 text-left transition-transform duration-150 active:scale-95 active:bg-white/[0.07]"
    >
      <span className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b ring-1 ring-inset ${TONES[tone]}`}>
        <Icon className="h-6 w-6" strokeWidth={1.9} />
      </span>
      <span>
        <span className="block text-[15px] font-bold text-white">{title}</span>
        <span className="block text-[11px] text-slate-500">{subtitle}</span>
      </span>
    </button>
  );
}

function Group({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <section>
      {label && <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">{label}</p>}
      <div className="divide-y divide-white/[0.05] overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03]">
        {children}
      </div>
    </section>
  );
}

function Pill({ on, labels }: { on: boolean; labels: [string, string] }) {
  return (
    <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-widest ${on ? 'bg-blue-500/15 text-blue-300' : 'bg-white/[0.06] text-slate-400'}`}>
      {on ? labels[0] : labels[1]}
    </span>
  );
}


/** Emojis do menu Ícones no celular (mesmos do picker do desktop, em ordem). */
const EMOJI_CHOICES = [
  '📈', '📉', '🟢', '🔴', '🟡', '⚠️', '✅', '❌', '🎯', '🛑',
  '💰', '💸', '🔥', '⚡', '🚀', '🧲', '👀', '🧠', '⏰', '📍',
  '🔔', '💡', '⭐', '🏁', '⬆️', '⬇️', '➡️', '⬅️', '📊', '🕯️',
  '🐂', '🐻', '💎', '🧱', '🌊', '🏦', '📰', '🧨', '🎲', '🙏',
];

const ic = 'h-[18px] w-[18px]';
/** Ferramentas do "Adicionar objeto" (ids da barra de desenho; so as que desenham de verdade). */
const ADD_GROUPS: { label: string; items: { id: string; label: string; icon: ReactNode }[] }[] = [
  { label: 'Linhas', items: [
    { id: 'vertical-line', label: 'Linha vertical', icon: <Minus className={`${ic} rotate-90`} strokeWidth={2.4} /> },
    { id: 'horizontal-line', label: 'Linha horizontal', icon: <Minus className={ic} strokeWidth={2.4} /> },
    { id: 'trendline', label: 'Linha de tendência', icon: <Slash className={ic} strokeWidth={2.4} /> },
    { id: 'trend-angle', label: 'Tendência por ângulo', icon: <TriangleRight className={ic} /> },
    { id: 'ray', label: 'Raio', icon: <ArrowUpRight className={ic} strokeWidth={2.2} /> },
    { id: 'horizontal-ray', label: 'Raio horizontal', icon: <ArrowUpRight className={`${ic} rotate-45`} strokeWidth={2.2} /> },
  ] },
  { label: 'Canais', items: [
    { id: 'parallel-channel', label: 'Canal equidistante', icon: <Slash className={ic} strokeWidth={3.2} /> },
    { id: 'regression-trend', label: 'Canal de regressão', icon: <FibChannelIcon className={ic} /> },
    { id: 'pitchfork', label: 'Andrews Pitchfork', icon: <GitFork className={ic} /> },
  ] },
  { label: 'Fibonacci', items: [
    { id: 'fib-retracement', label: 'Retração de Fibonacci', icon: <FibRetracementIcon className={ic} /> },
    { id: 'fib-extension', label: 'Expansão de Fibonacci', icon: <FibExtensionIcon className={ic} /> },
    { id: 'fib-fan', label: 'Leque de Fibonacci', icon: <FibSpeedFanIcon className={ic} /> },
    { id: 'fib-speed-arcs', label: 'Arcos de Fibonacci', icon: <FibSpeedArcsIcon className={ic} /> },
  ] },
  { label: 'Formas', items: [
    { id: 'rectangle', label: 'Retângulo', icon: <Square className={ic} fill="currentColor" /> },
    { id: 'triangle', label: 'Triângulo', icon: <Triangle className={ic} fill="currentColor" /> },
    { id: 'ellipse', label: 'Elipse', icon: <Circle className={ic} fill="currentColor" /> },
  ] },
  { label: 'Medição', items: [
    { id: 'measure', label: 'Régua', icon: <Ruler className={ic} /> },
  ] },
];

/** Menu do ativo (⋯ do gráfico no celular): folha inferior com grupos, ícones e subpáginas. */
export function MobileChartMenu(p: MenuProps) {
  const [page, setPage] = useState<'main' | 'objects' | 'settings' | 'add' | 'icons'>('main');
  const [drawings, setDrawings] = useState<DrawingItem[]>([]);
  const [shown, setShown] = useState(false);
  const act = (fn: () => void) => () => { p.onClose(); fn(); };
  const refresh = () => setDrawings(p.getDrawings());
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const save = async () => {
    if (saveState === 'saving') return;
    setSaveState('saving');
    const ok = await p.onSaveLayout().catch(() => false);
    setSaveState(ok ? 'saved' : 'error');
    setTimeout(() => setSaveState('idle'), 2200);
  };

  // Entrada suave: um quadro depois de montar, para a transição pegar.
  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const title = page === 'objects' ? 'Objetos' : page === 'settings' ? 'Configurações' : p.symbol;

  return (
    <div
      className={`fixed inset-0 z-[240] flex items-center justify-center bg-black/65 p-5 backdrop-blur-md transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`}
      onClick={p.onClose}
    >
      <div
        className={`relative w-full max-w-[360px] overflow-hidden rounded-[32px] border border-white/10 bg-gradient-to-b from-[#181b22] to-[#0b0c0f] shadow-[0_30px_80px_rgba(0,0,0,0.7),0_0_0_1px_rgba(255,255,255,0.02)] transition-all duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1.2)] ${shown ? 'scale-100 opacity-100' : 'scale-90 opacity-0'}`}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={`Menu de ${p.symbol}`}
      >
        {/* brilho sutil no topo */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.18),transparent_70%)]" />

        {page === 'objects' || page === 'add' || page === 'icons' ? (
        <header className="relative grid grid-cols-[44px_1fr_44px] items-center px-4 pb-3 pt-4">
          <button type="button" onClick={() => setPage(page === 'icons' ? 'add' : page === 'add' ? 'objects' : 'main')} aria-label="Voltar" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-slate-200 active:bg-white/15">
            <ChevronLeft className="h-5 w-5" />
          </button>
          <p className="text-center text-[17px] font-bold text-white">{page === 'add' ? 'Adicionar objeto' : page === 'icons' ? 'Ícones' : 'Objetos'}</p>
          {page !== 'objects' ? <span /> : <button type="button" disabled={drawings.length === 0} onClick={() => { p.onDeleteAll(); refresh(); }} aria-label="Apagar todos os objetos" className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-500 text-white shadow-[0_0_16px_rgba(59,130,246,0.45)] transition-opacity active:bg-blue-600 disabled:opacity-30 disabled:shadow-none">
            <Trash2 className="h-[18px] w-[18px]" />
          </button>}
        </header>
        ) : (
        <header className="relative flex items-center gap-2 px-5 pb-3 pt-5">
          {page !== 'main' ? (
            <button type="button" onClick={() => setPage('main')} aria-label="Voltar" className="-ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-slate-300 active:bg-white/15">
              <ChevronLeft className="h-5 w-5" />
            </button>
          ) : (
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-500/15 text-blue-300 ring-1 ring-inset ring-blue-400/25">
              <Activity className="h-[18px] w-[18px]" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[17px] font-bold leading-tight text-white">{title}</p>
            <p className="text-[11px] font-medium text-slate-500">{page === 'main' ? 'Opções do gráfico' : p.symbol}</p>
          </div>
          <button
            type="button"
            onClick={save}
            aria-label="Salvar configuração do gráfico"
            title="Salvar indicadores, objetos e ajustes"
            className={`flex h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-semibold transition-colors ${saveState === 'saved' ? 'bg-emerald-500/20 text-emerald-300' : saveState === 'error' ? 'bg-rose-500/20 text-rose-300' : 'bg-blue-500 text-white active:bg-blue-600'}`}
          >
            {saveState === 'saving' ? <Loader2 className="h-4 w-4 animate-spin" /> : saveState === 'saved' ? <Check className="h-4 w-4" /> : <Save className="h-4 w-4" />}
            {saveState === 'saved' ? 'Salvo' : saveState === 'error' ? 'Falhou' : 'Salvar'}
          </button>
          <button type="button" onClick={p.onClose} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-slate-400 active:bg-white/15">
            <X className="h-[18px] w-[18px]" />
          </button>
        </header>
        )}

        <div className="relative max-h-[68dvh] space-y-4 overflow-y-auto px-4 pb-5">
          {page === 'main' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Tile icon={Activity} tone="blue" title="Indicadores" subtitle="Médias, MACD…" onClick={act(p.onIndicators)} />
                <Tile icon={Shapes} tone="violet" title="Objetos" subtitle="Desenhos" onClick={() => { refresh(); setPage('objects'); }} />
                <Tile icon={Rewind} tone="amber" title="Replay" subtitle="Vela a vela" onClick={act(p.onReplay)} />
                <Tile icon={Settings2} tone="slate" title="Ajustes" subtitle="Grade, níveis…" onClick={() => setPage('settings')} />
              </div>
              <button
                type="button"
                onClick={act(p.onToggleTicket)}
                className="flex h-14 w-full items-center gap-3 rounded-full border border-emerald-400/20 bg-gradient-to-r from-emerald-500/20 to-emerald-500/5 pl-2 pr-4 text-left active:scale-[0.98] transition-transform"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-500/25 text-emerald-300"><ArrowDownUp className="h-[18px] w-[18px]" /></span>
                <span className="flex-1 text-[15px] font-semibold text-white">Boleta</span>
                <Pill on={p.ticketOpen} labels={['ABERTA', 'FECHADA']} />
              </button>
            </>
          )}

          {page === 'objects' && (
            <>
              {/* Ações em massa */}
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { on: p.drawingsLocked, onIcon: LockOpen, offIcon: Lock, onText: 'Desbloquear', offText: 'Bloquear tudo', run: p.onToggleLocked },
                  { on: p.drawingsHidden, onIcon: Eye, offIcon: EyeOff, onText: 'Mostrar tudo', offText: 'Ocultar tudo', run: p.onToggleHidden },
                  { on: p.magnetOn, onIcon: Magnet, offIcon: Magnet, onText: 'Magnético ligado', offText: 'Modo magnético', run: p.onToggleMagnet },
                ].map((b) => {
                  const Icon = b.on ? b.onIcon : b.offIcon;
                  return (
                    <button key={b.offText} type="button" onClick={b.run} className={`flex h-11 items-center justify-center gap-2 rounded-2xl border text-[14px] font-semibold transition-colors ${b.on ? 'border-blue-400/30 bg-blue-500/15 text-blue-200' : 'border-white/[0.06] bg-white/[0.05] text-white active:bg-white/10'}`}>
                      <Icon className="h-[18px] w-[18px]" /> {b.on ? b.onText : b.offText}
                    </button>
                  );
                })}
              </div>

              {/* Adicionar */}
              <Group>
                <Row icon={PenLine} tone="violet" title="Adicionar objeto" subtitle="Linhas, canais, Fibonacci, formas" onClick={() => setPage('add')} />
                <Row icon={Type} tone="slate" title="Adicionar texto" subtitle="Toque no gráfico para escrever" onClick={() => p.onSelectTool('text')} />
              </Group>

              {/* Atalhos das ferramentas mais usadas */}
              <div className="grid grid-cols-5 gap-1.5">
                {[
                  { id: 'fib-extension', label: 'Fibonacci', el: <FibExtensionIcon className="h-5 w-5" /> },
                  { id: 'horizontal-line', label: 'Horizontal', el: <Minus className="h-5 w-5" strokeWidth={2.4} /> },
                  { id: 'vertical-line', label: 'Vertical', el: <Minus className="h-5 w-5 rotate-90" strokeWidth={2.4} /> },
                  { id: 'trendline', label: 'Tendência', el: <Slash className="h-5 w-5" strokeWidth={2.4} /> },
                  { id: 'trend-angle', label: 'Ângulo', el: <TriangleRight className="h-5 w-5" strokeWidth={2} /> },
                ].map((t) => (
                  <button key={t.id} type="button" onClick={() => p.onSelectTool(t.id)} aria-label={t.label} className="flex flex-col items-center gap-1 rounded-2xl py-2 text-blue-400 transition-transform active:scale-90 active:bg-white/[0.06]">
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 ring-1 ring-inset ring-blue-400/15">{t.el}</span>
                    <span className="text-[10px] font-medium text-slate-500">{t.label}</span>
                  </button>
                ))}
              </div>

              <p className="px-1 text-[13px] leading-snug text-slate-500">Toque longo no objeto gráfico para editar ou apagá-lo.</p>

              {/* Objetos do ativo */}
              <section>
                <p className="mb-2 px-1 text-[15px] font-bold text-slate-400">{p.symbol}</p>
                {drawings.length === 0 ? (
                  <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-white/[0.08] px-4 py-7 text-center">
                    <Layers className="h-7 w-7 text-slate-600" />
                    <p className="text-sm text-slate-500">Nenhum objeto desenhado.</p>
                  </div>
                ) : (
                  <div className="max-h-[32dvh] space-y-2 overflow-y-auto">
                    {drawings.map((d) => {
                      const isFib = (d.type ?? '').toLowerCase().includes('fib');
                      return (
                        <div key={d.id} className="flex min-h-[60px] items-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.04] pl-3.5 pr-1.5">
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center text-blue-400">
                            {isFib ? <FibRetracementIcon className="h-5 w-5" /> : <PenLine className="h-[18px] w-[18px]" />}
                          </span>
                          <span className="min-w-0 flex-1 py-2">
                            <span className="block truncate text-[15px] font-semibold text-white">{d.label}</span>
                            {d.kind && <span className="block truncate text-[12px] text-slate-500">{d.kind}</span>}
                          </span>
                          <button type="button" aria-label={`Apagar ${d.label}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-rose-400 active:bg-rose-500/15" onClick={() => { p.onDeleteDrawing(d.id); refresh(); }}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </>
          )}

          {page === 'icons' && (
            <div className="grid grid-cols-6 gap-2">
              {EMOJI_CHOICES.map((e) => (
                <button key={e} type="button" onClick={act(() => p.onEmojiSelect(e))} aria-label={`Emoji ${e}`} className="flex h-12 items-center justify-center rounded-2xl border border-white/[0.06] bg-white/[0.035] text-[24px] active:bg-white/10">
                  {e}
                </button>
              ))}
            </div>
          )}

          {page === 'add' && (
            <>
              <Row icon={Smile} tone="amber" title="Ícones" subtitle="Escolha um emoji e toque no gráfico" onClick={() => setPage('icons')} />
              {ADD_GROUPS.map((g) => (
                <section key={g.label}>
                  <p className="mb-1.5 px-1 text-[13px] font-bold text-slate-400">{g.label}</p>
                  <div className="divide-y divide-white/[0.05] overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.035]">
                    {g.items.map((t) => (
                      <button key={t.id} type="button" onClick={() => p.onSelectTool(t.id)} className="flex h-[52px] w-full items-center gap-3.5 px-4 text-left transition-colors active:bg-white/[0.06]">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center text-blue-400">{t.icon}</span>
                        <span className="flex-1 truncate text-[15px] font-medium text-white">{t.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
              <p className="px-1 text-[12px] leading-snug text-slate-500">Escolha a ferramenta e toque no gráfico para marcar os pontos.</p>
            </>
          )}

          {page === 'settings' && (
            <>
              <Group label="Exibição">
                <Row icon={Activity} tone="emerald" title="Tipo de gráfico" subtitle="Candles ou Heikin Ashi" onClick={p.onChartType} />
                <Row icon={Layers} tone="emerald" title="Gráfico Renko" subtitle="Blocos por movimento de preço" onClick={p.onRenko} />
                <Row icon={Grid3x3} tone="slate" title="Grade" trailing={<Toggle on={p.gridOn} />} onClick={p.onToggleGrid} />
                <Row icon={Layers} tone="cyan" title="Suportes e resistências" subtitle="Zonas no gráfico" trailing={<Toggle on={p.srOn} />} onClick={p.onToggleSr} />
              </Group>
              <Group label="Estudo">
                <Row icon={Rewind} tone="amber" title="Replay de mercado" subtitle="Rever o preço vela a vela" onClick={act(p.onReplay)} />
                <Row icon={FlaskConical} tone="rose" title="Backtest" subtitle="Testar a estratégia no histórico" onClick={act(p.onBacktest)} />
              </Group>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
