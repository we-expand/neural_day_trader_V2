import { useEffect, useMemo, useState } from 'react';
import { Activity, BarChart3, Check, Plus, Search, Target, Trash2, TrendingUp, Waves, X, Zap } from 'lucide-react';

/** Forma mínima de um indicador do catálogo (INDICATORS em ChartView). */
export interface SheetIndicator {
  id: string;
  name: string;
  description: string;
  category: string;
}

type Placement = 'overlay' | 'pane';

interface Props {
  indicators: SheetIndicator[];
  activeIds: Set<string>;
  getPlacement: (ind: SheetIndicator) => Placement;
  onAdd: (ind: SheetIndicator) => void;
  onRemove: (ind: SheetIndicator) => void;
  onPlacement: (ind: SheetIndicator, p: Placement) => void;
  onClose: () => void;
}

/** Cada família tem cor e ícone próprios — a mesma linguagem de pastilhas do menu do gráfico. */
const FAMILY: Record<string, { label: string; icon: typeof Activity; tone: string; dot: string }> = {
  trend: { label: 'Tendência', icon: TrendingUp, tone: 'from-blue-500/25 to-blue-500/5 text-blue-300 ring-blue-400/20', dot: 'bg-blue-400' },
  momentum: { label: 'Momentum', icon: Zap, tone: 'from-violet-500/25 to-violet-500/5 text-violet-300 ring-violet-400/20', dot: 'bg-violet-400' },
  volatility: { label: 'Volatilidade', icon: Waves, tone: 'from-amber-500/25 to-amber-500/5 text-amber-300 ring-amber-400/20', dot: 'bg-amber-400' },
  volume: { label: 'Volume', icon: BarChart3, tone: 'from-emerald-500/25 to-emerald-500/5 text-emerald-300 ring-emerald-400/20', dot: 'bg-emerald-400' },
  support_resistance: { label: 'S&R', icon: Target, tone: 'from-rose-500/25 to-rose-500/5 text-rose-300 ring-rose-400/20', dot: 'bg-rose-400' },
};
const FALLBACK = { label: 'Outros', icon: Activity, tone: 'from-slate-400/20 to-slate-400/5 text-slate-300 ring-slate-300/15', dot: 'bg-slate-400' };
const fam = (c: string) => FAMILY[c] ?? FALLBACK;
/** Traçado em miniatura que sugere a forma de cada família. */
const GLYPH: Record<string, string> = {
  trend: 'M2 18 C10 16 14 8 22 9 S34 4 42 3',
  momentum: 'M2 12 C8 2 14 2 18 12 S28 22 34 12 S40 4 42 6',
  volatility: 'M2 12 L8 6 L12 17 L18 4 L24 19 L30 7 L36 15 L42 10',
  volume: 'M4 20 V13 M11 20 V8 M18 20 V15 M25 20 V5 M32 20 V11 M39 20 V7',
  support_resistance: 'M2 6 H42 M2 17 H42 M4 15 C12 8 20 8 26 12 S36 15 40 9',
};
function Glyph({ cat, className = '' }: { cat: string; className?: string }) {
  return (
    <svg viewBox="0 0 44 22" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={GLYPH[cat] ?? GLYPH.trend} />
    </svg>
  );
}
const shortName = (n: string) => n.split(' - ')[0];

/** Folha de indicadores do celular: busca, famílias, ativos no topo e lista agrupada. */
export function MobileIndicatorSheet(p: Props) {
  const [shown, setShown] = useState(false);
  const [query, setQuery] = useState('');
  const [family, setFamily] = useState<string>('all');
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const close = () => { setShown(false); setTimeout(p.onClose, 180); };

  const families = useMemo(() => {
    const present = Array.from(new Set(p.indicators.map((i) => i.category)));
    return ['all', ...Object.keys(FAMILY).filter((k) => present.includes(k)), ...present.filter((k) => !FAMILY[k])];
  }, [p.indicators]);

  const active = p.indicators.filter((i) => p.activeIds.has(i.id));

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = p.indicators.filter((i) =>
      (family === 'all' || i.category === family) &&
      (!q || i.name.toLowerCase().includes(q) || i.description.toLowerCase().includes(q)));
    const map = new Map<string, SheetIndicator[]>();
    for (const i of list) map.set(i.category, [...(map.get(i.category) ?? []), i]);
    return Array.from(map.entries());
  }, [p.indicators, query, family]);

  const total = groups.reduce((n, [, l]) => n + l.length, 0);

  return (
    <div
      className={`fixed inset-0 z-[240] flex items-end bg-black/65 backdrop-blur-md transition-opacity duration-200 ${shown ? 'opacity-100' : 'opacity-0'}`}
      onClick={close}
    >
      <div
        role="dialog"
        aria-label="Indicadores técnicos"
        onClick={(e) => e.stopPropagation()}
        className={`relative flex h-[90dvh] w-full flex-col overflow-hidden rounded-t-[32px] border-t border-white/10 bg-gradient-to-b from-[#181b22] to-[#0b0c0f] shadow-[0_-30px_80px_rgba(0,0,0,0.7)] transition-transform duration-300 ease-[cubic-bezier(0.2,0.9,0.3,1)] ${shown ? 'translate-y-0' : 'translate-y-full'}`}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.2),transparent_70%)]" />

        {/* Puxador + cabeçalho */}
        <div className="relative shrink-0 px-5 pt-2.5">
          <div className="mx-auto h-1.5 w-10 rounded-full bg-white/15" />
          <header className="flex items-center gap-3 pt-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-b from-blue-500/30 to-indigo-500/10 text-blue-300 ring-1 ring-inset ring-blue-400/25">
              <Activity className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[19px] font-bold leading-tight tracking-tight text-white">Indicadores</p>
              <p className="text-[12px] font-medium text-slate-500">
                {active.length > 0 ? `${active.length} no gráfico · ` : ''}{p.indicators.length} disponíveis
              </p>
            </div>
            <button type="button" onClick={close} aria-label="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.06] text-slate-400 active:bg-white/15">
              <X className="h-[18px] w-[18px]" />
            </button>
          </header>

          {/* Busca */}
          <label className="mt-4 flex h-11 items-center gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.04] px-3.5 focus-within:border-blue-400/40 focus-within:bg-white/[0.06]">
            <Search className="h-4 w-4 shrink-0 text-slate-500" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar RSI, MACD, médias…"
              className="min-w-0 flex-1 bg-transparent text-[15px] text-white placeholder-slate-500 outline-none"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Limpar busca" className="flex h-6 w-6 items-center justify-center rounded-full bg-white/10 text-slate-300">
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </label>

          {/* Famílias */}
          <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {families.map((f) => {
              const on = family === f;
              const meta = f === 'all' ? { label: 'Todos', dot: 'bg-white' } : fam(f);
              return (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFamily(f)}
                  className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full pl-3 pr-1.5 text-[13px] font-semibold transition-colors ${on ? 'bg-white text-[#0b0c0f]' : 'bg-white/[0.06] text-slate-300 active:bg-white/10'}`}
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-[#0b0c0f]' : meta.dot}`} />
                  {meta.label}
                  <span className={`min-w-[18px] rounded-full px-1 text-[10px] font-bold tabular-nums ${on ? 'bg-black/10 text-[#0b0c0f]/70' : 'bg-white/[0.06] text-slate-500'}`}>
                    {f === 'all' ? p.indicators.length : p.indicators.filter((i) => i.category === f).length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="relative flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1">
          {/* Ativos: carrossel de cartões */}
          {active.length > 0 && !query && (
            <section>
              <p className="mb-2 px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">No gráfico</p>
              <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {active.map((ind) => {
                  const m = fam(ind.category);
                  const Icon = m.icon;
                  return (
                    <div key={ind.id} className="flex w-[148px] shrink-0 flex-col gap-3 rounded-[22px] border border-blue-400/20 bg-gradient-to-b from-blue-500/[0.12] to-white/[0.02] p-3">
                      <div className="flex items-start justify-between">
                        <span className={`flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b ring-1 ring-inset ${m.tone}`}>
                          <Icon className="h-[18px] w-[18px]" />
                        </span>
                        <button type="button" onClick={() => p.onRemove(ind)} aria-label={`Remover ${shortName(ind.name)}`} className="-mr-1 -mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/[0.04] text-rose-400/90 active:bg-rose-500/15">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <Glyph cat={ind.category} className={`h-6 w-full opacity-80 ${m.tone.split(' ').find((c) => c.startsWith('text-'))}`} />
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-bold text-white">{shortName(ind.name)}</p>
                        <p className="text-[11px] text-slate-500">{p.getPlacement(ind) === 'pane' ? 'Painel abaixo' : 'Sobre o preço'}</p>
                      </div>
                      <button type="button" onClick={() => p.onAdd(ind)} className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-white/[0.06] bg-white/[0.06] text-[12px] font-semibold text-slate-200 transition-transform active:scale-95 active:bg-white/15">
                        <Plus className="h-3.5 w-3.5" /> Outra
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Catálogo agrupado por família */}
          {groups.map(([cat, list]) => {
            const m = fam(cat);
            const Icon = m.icon;
            return (
              <section key={cat}>
                <p className="mb-2 flex items-center gap-2 px-1 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">
                  <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />{m.label}<span className="text-slate-600">· {list.length}</span>
                </p>
                <div className="divide-y divide-white/[0.05] overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03]">
                  {list.map((ind) => {
                    const on = p.activeIds.has(ind.id);
                    const open = expanded === ind.id;
                    const placement = p.getPlacement(ind);
                    return (
                      <div key={ind.id}>
                        <div className="flex min-h-[64px] items-center gap-3 pl-3.5 pr-2">
                          <button type="button" onClick={() => setExpanded(open ? null : ind.id)} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
                            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b ring-1 ring-inset ${m.tone}`}>
                              <Icon className="h-[18px] w-[18px]" />
                            </span>
                            <span className="min-w-0">
                              <span className={`block truncate text-[15px] font-semibold ${on ? 'text-blue-300' : 'text-white'}`}>{shortName(ind.name)}{on && <span className="ml-2 inline-flex translate-y-[-1px] items-center rounded-full bg-blue-500/15 px-1.5 py-[1px] align-middle text-[9px] font-bold uppercase tracking-widest text-blue-300">Ativo</span>}</span>
                              <span className={`block text-[12px] leading-snug text-slate-500 ${open ? '' : 'truncate'}`}>{ind.description}</span>
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => p.onAdd(ind)}
                            aria-label={on ? `Adicionar outra ${shortName(ind.name)}` : `Adicionar ${shortName(ind.name)}`}
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90`}
                          >
                            <span className={`flex h-9 w-9 items-center justify-center rounded-full ring-1 ring-inset transition-colors ${on ? 'bg-blue-500 text-white ring-blue-300/40 shadow-[0_0_14px_rgba(59,130,246,0.45)]' : 'bg-white/[0.06] text-slate-200 ring-white/[0.08]'}`}>
                              {on ? <Check className="h-4 w-4" strokeWidth={2.8} /> : <Plus className="h-4 w-4" strokeWidth={2.4} />}
                            </span>
                          </button>
                        </div>

                        {open && (
                          <div className="flex items-center gap-2 px-3.5 pb-3">
                            <div className="flex flex-1 rounded-full border border-white/[0.06] bg-black/40 p-[3px]">
                              {(['overlay', 'pane'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  onClick={() => p.onPlacement(ind, opt)}
                                  className={`h-9 flex-1 rounded-full text-[12px] font-semibold transition-all ${placement === opt ? 'bg-white/[0.12] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]' : 'text-slate-500'}`}
                                >
                                  {opt === 'overlay' ? 'Sobre o preço' : 'Painel abaixo'}
                                </button>
                              ))}
                            </div>
                            {on && (
                              <button type="button" onClick={() => p.onRemove(ind)} aria-label="Remover" className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-full border border-rose-400/15 bg-rose-500/10 text-rose-400 active:bg-rose-500/20">
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}

          {total === 0 && (
            <div className="flex flex-col items-center gap-2 py-16 text-center">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/[0.04]"><Search className="h-6 w-6 text-slate-600" /></span>
              <p className="text-[15px] font-semibold text-slate-300">Nada encontrado</p>
              <p className="text-[13px] text-slate-500">Tente outro nome ou família.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
