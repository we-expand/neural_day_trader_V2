import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent as ReactMouseEvent } from 'react';
import { init, dispose } from 'klinecharts';
import { X, Gauge, Minus, Plus, Pencil, Timer, RotateCcw, type LucideIcon } from 'lucide-react';
import { atrBoxSize, buildRenko, type RenkoSource } from './renko';

interface Props {
  symbol: string;
  timeframe: string;
  /** Candles reais do gráfico principal (a mesma fonte, sem busca nova). */
  getCandles: () => RenkoSource[];
  getPrecision: (price: number) => number;
  onClose: () => void;
}

const PERIODS = [7, 14, 21] as const;
const DEFAULT_PERIOD = 14;
const MENU_WIDTH = 288;
const MENU_ESTIMATED_HEIGHT = 340;
const boxKey = (symbol: string) => `neural_renko_box_${symbol}`;
const periodKey = (symbol: string) => `neural_renko_period_${symbol}`;

interface Preview {
  precision: number;
  auto: number;
  half: number;
  double: number;
  /** Quantos blocos cada opção geraria agora — prévia antes de aplicar. */
  counts: { auto: number; half: number; double: number };
}

type ItemId = 'auto' | 'half' | 'double' | 'custom' | 'period' | 'reset';
interface Item {
  id: ItemId;
  label: string;
  sub: string;
  Icon: LucideIcon;
  checked: boolean;
  disabled: boolean;
}

const sameValue = (a: number, b: number) => Math.abs(a - b) < 1e-9;

/** Gráfico Renko por cima do principal. Só leitura: não mostra ordens nem desenhos. */
export function RenkoView({ symbol, timeframe, getCandles, getPrecision, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const chartRef = useRef<any>(null);

  const [manual, setManual] = useState('');
  const [period, setPeriod] = useState<number>(DEFAULT_PERIOD);
  const [info, setInfo] = useState<{ box: number; bricks: number } | null>(null);

  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [mode, setMode] = useState<'list' | 'custom'>('list');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [active, setActive] = useState<ItemId>('auto');
  const [draft, setDraft] = useState('');
  const [shake, setShake] = useState(false);
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);

  useEffect(() => {
    setManual(localStorage.getItem(boxKey(symbol)) || '');
    const saved = Number(localStorage.getItem(periodKey(symbol)));
    setPeriod((PERIODS as readonly number[]).includes(saved) ? saved : DEFAULT_PERIOD);
  }, [symbol]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = init(el);
    chartRef.current = chart;
    chart?.setStyles({
      grid: { horizontal: { color: '#1f2937' }, vertical: { show: false } },
      candle: {
        type: 'candle_solid',
        bar: {
          upColor: '#22c55e', downColor: '#ef4444',
          upBorderColor: '#22c55e', downBorderColor: '#ef4444',
          upWickColor: '#22c55e', downWickColor: '#ef4444',
        },
        tooltip: { showRule: 'follow_cross' },
      },
    } as any);
    return () => { dispose(el); chartRef.current = null; };
  }, []);

  useEffect(() => {
    let signature = '';
    const draw = () => {
      const chart = chartRef.current;
      const candles = getCandles();
      if (!chart) return;
      const price = candles.length ? candles[candles.length - 1].close : 0;
      const precision = getPrecision(price);
      const typed = Number(manual.replace(',', '.'));
      // automático: ATR dos candles FECHADOS, pra o bloco não mudar a cada tick
      const box = typed > 0 ? typed : Number(atrBoxSize(candles.slice(0, -1), period).toFixed(precision));
      const bricks = buildRenko(candles, box);
      const last = bricks[bricks.length - 1];
      const next = `${symbol}|${timeframe}|${period}|${box}|${bricks.length}|${last?.close}|${candles[0]?.timestamp}`;
      if (next === signature) return;
      signature = next;
      chart.setPriceVolumePrecision(precision, 0);
      chart.applyNewData(bricks);
      setInfo({ box, bricks: bricks.length });
    };
    draw();
    const id = setInterval(draw, 1500);
    return () => clearInterval(id);
  }, [symbol, timeframe, manual, period, getCandles, getPrecision]);

  const applyBox = (value: string | null) => {
    setManual(value ?? '');
    if (value) localStorage.setItem(boxKey(symbol), value);
    else localStorage.removeItem(boxKey(symbol));
  };

  const applyPeriod = (next: number) => {
    setPeriod(next);
    localStorage.setItem(periodKey(symbol), String(next));
  };

  const changeBox = (value: string) => applyBox(value || null);

  // ── menu de contexto ──────────────────────────────────────────────────────

  const computePreview = (): Preview | null => {
    const candles = getCandles();
    if (!candles.length) return null;
    const precision = getPrecision(candles[candles.length - 1].close);
    const auto = Number(atrBoxSize(candles.slice(0, -1), period).toFixed(precision));
    const half = Number((auto / 2).toFixed(precision));
    const double = Number((auto * 2).toFixed(precision));
    const count = (v: number) => (v > 0 ? buildRenko(candles, v).length : 0);
    return { precision, auto, half, double, counts: { auto: count(auto), half: count(half), double: count(double) } };
  };

  const openAt = (clientX: number, clientY: number) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const x = clientX - r.left;
    const y = clientY - r.top;
    const left = Math.max(8, Math.min(x, r.width - MENU_WIDTH - 8));
    const top = y + MENU_ESTIMATED_HEIGHT > r.height ? Math.max(8, r.height - MENU_ESTIMATED_HEIGHT - 8) : y;
    setPreview(computePreview());
    setMenu({ x: left, y: top });
    setMode('list');
    setActive('auto');
    setPill(null);
  };

  const closeMenu = () => {
    setMenu(null);
    setMode('list');
  };

  const manualNum = Number(manual.replace(',', '.'));
  const hasManual = manualNum > 0;
  const matches = (v: number | undefined) => v !== undefined && hasManual && sameValue(manualNum, v);
  const isPresetValue = !!preview && (matches(preview.auto) || matches(preview.half) || matches(preview.double));

  const items: Item[] = [
    {
      id: 'auto', label: `Automático · ATR ${period}`,
      sub: preview ? `bloco ${preview.auto} · ${preview.counts.auto} blocos` : '',
      Icon: Gauge, checked: !hasManual, disabled: false,
    },
    {
      id: 'half', label: 'Metade do automático',
      sub: preview ? `bloco ${preview.half} · ${preview.counts.half} blocos` : '',
      Icon: Minus, checked: matches(preview?.half), disabled: !preview || preview.half <= 0,
    },
    {
      id: 'double', label: 'Dobro do automático',
      sub: preview ? `bloco ${preview.double} · ${preview.counts.double} blocos` : '',
      Icon: Plus, checked: matches(preview?.double), disabled: !preview || preview.double <= 0,
    },
    {
      id: 'custom', label: 'Valor fixo…',
      sub: hasManual && !isPresetValue ? `bloco ${manual}` : 'digitar um tamanho',
      Icon: Pencil, checked: hasManual && !isPresetValue, disabled: false,
    },
    { id: 'period', label: 'Período do ATR', sub: '', Icon: Timer, checked: false, disabled: false },
    { id: 'reset', label: 'Voltar ao automático', sub: '', Icon: RotateCcw, checked: false, disabled: !hasManual },
  ];

  const navigable = items.filter((i) => !i.disabled).map((i) => i.id);
  const moveActive = (dir: 1 | -1) => {
    const idx = Math.max(0, navigable.indexOf(active));
    setActive(navigable[(idx + dir + navigable.length) % navigable.length]);
  };

  const runItem = (id: ItemId) => {
    if (id === 'auto' || id === 'reset') {
      applyBox(null);
      closeMenu();
    } else if (id === 'half' && preview) {
      applyBox(String(preview.half));
      closeMenu();
    } else if (id === 'double' && preview) {
      applyBox(String(preview.double));
      closeMenu();
    } else if (id === 'custom') {
      setDraft(manual || (preview ? String(preview.auto) : ''));
      setMode('custom');
    } else if (id === 'period') {
      const idx = PERIODS.indexOf(period as (typeof PERIODS)[number]);
      applyPeriod(PERIODS[(idx + 1) % PERIODS.length]);
    }
  };

  const submitCustom = () => {
    const v = Number(draft.replace(',', '.'));
    if (!(v > 0)) {
      setShake(true);
      window.setTimeout(() => setShake(false), 320);
      return;
    }
    applyBox(String(v));
    closeMenu();
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (mode === 'custom') return;
    if (e.key === 'Escape') { e.preventDefault(); closeMenu(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); moveActive(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveActive(-1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); runItem(active); }
    else if (active === 'period' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const idx = PERIODS.indexOf(period as (typeof PERIODS)[number]);
      const step = e.key === 'ArrowRight' ? 1 : -1;
      applyPeriod(PERIODS[(idx + step + PERIODS.length) % PERIODS.length]);
    }
  };

  // Barra de destaque que desliza entre as linhas (acompanha o item ativo).
  useLayoutEffect(() => {
    if (!menu || mode !== 'list') return;
    const row = rowRefs.current[active];
    if (row) setPill({ top: row.offsetTop, height: row.offsetHeight });
  }, [active, menu, mode, preview]);

  useEffect(() => {
    if (menu && mode === 'list') menuRef.current?.focus();
  }, [menu, mode]);

  const periodIndex = PERIODS.indexOf(period as (typeof PERIODS)[number]);

  return (
    <div className="absolute inset-0 z-[230] flex flex-col bg-black">
      <style>{`
        @keyframes rnk-pop { from { opacity: 0; transform: translateY(-6px) scale(.97); } to { opacity: 1; transform: none; } }
        @keyframes rnk-item { from { opacity: 0; transform: translateX(-8px); } to { opacity: 1; transform: none; } }
        @keyframes rnk-shake { 0%,100% { transform: translateX(0); } 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
        @keyframes rnk-check { 0% { transform: scale(.4); opacity: 0; } 60% { transform: scale(1.18); } 100% { transform: scale(1); opacity: 1; } }
      `}</style>

      <div className="flex flex-wrap items-center gap-3 border-b border-gray-800 px-3 py-2 text-xs text-gray-400">
        <span className="font-bold text-white">Renko · {symbol} · {timeframe}</span>
        <label className="flex items-center gap-2">
          Tamanho do bloco
          <input
            value={manual}
            onChange={(e) => changeBox(e.target.value)}
            inputMode="decimal"
            placeholder="automático"
            className="w-28 rounded border border-gray-700 bg-black px-2 py-1 text-white"
          />
        </label>
        {info && <span>bloco {info.box} · {info.bricks} blocos</span>}
        <span className="text-gray-600">· botão direito para configurar</span>
        <button type="button" onClick={onClose} className="ml-auto flex items-center gap-1 rounded border border-gray-700 px-2 py-1 hover:text-white">
          <X className="h-3.5 w-3.5" /> Fechar
        </button>
      </div>

      <div
        ref={wrapRef}
        className="relative flex-1"
        onContextMenu={(e: ReactMouseEvent<HTMLDivElement>) => {
          // Menu próprio: impede o menu do navegador e o do gráfico principal.
          e.preventDefault();
          e.stopPropagation();
          openAt(e.clientX, e.clientY);
        }}
      >
        <div ref={containerRef} className="absolute inset-0" />

        {info && info.bricks === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs text-gray-400">
            Sem blocos ainda: aguardando candles ou bloco grande demais.
          </div>
        )}

        {menu && (
          <>
            {/* Clique fora fecha; botão direito de novo reposiciona. */}
            <div
              className="absolute inset-0 z-10"
              onMouseDown={(e) => { if (e.button === 0) closeMenu(); }}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); openAt(e.clientX, e.clientY); }}
            />
            <div
              ref={menuRef}
              tabIndex={-1}
              onKeyDown={onMenuKey}
              onMouseDown={(e) => e.stopPropagation()}
              className="absolute z-20 overflow-hidden rounded-lg border border-gray-700 bg-[#2a2a2a] py-2 text-sm text-white shadow-2xl outline-none"
              style={{
                left: menu.x,
                top: menu.y,
                width: MENU_WIDTH,
                transformOrigin: 'top left',
                animation: shake ? 'rnk-shake 300ms ease' : 'rnk-pop 170ms cubic-bezier(.2,.8,.2,1) both',
              }}
            >
              {mode === 'list' ? (
                <div className="relative">
                  {/* barra de destaque deslizante */}
                  {pill && (
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-x-1.5 rounded-md border border-white/10 bg-white/[0.07]"
                      style={{
                        transform: `translateY(${pill.top}px)`,
                        height: pill.height,
                        transition: 'transform 220ms cubic-bezier(.2,.8,.2,1), height 220ms cubic-bezier(.2,.8,.2,1)',
                      }}
                    />
                  )}

                  {items.map((item, i) => {
                    const isActive = active === item.id;
                    const { Icon } = item;
                    const stagger = { animation: `rnk-item 220ms cubic-bezier(.2,.8,.2,1) ${i * 22}ms both` };

                    if (item.id === 'period') {
                      return (
                        <div
                          key={item.id}
                          ref={(el) => { rowRefs.current[item.id] = el; }}
                          onMouseEnter={() => setActive(item.id)}
                          className="relative mx-1.5 px-2.5 py-2"
                          style={stagger}
                        >
                          <div className="mb-2 flex items-center gap-3 text-gray-200">
                            <Icon className="h-4 w-4 text-gray-400" />
                            <span>{item.label}</span>
                            <span className="ml-auto text-[11px] text-gray-500">ATR {period}</span>
                          </div>
                          <div className="relative grid grid-cols-3 rounded-md bg-black/40 p-0.5">
                            <div
                              aria-hidden
                              className="absolute bottom-0.5 top-0.5 rounded bg-emerald-500/20 ring-1 ring-emerald-500/40"
                              style={{
                                left: 2,
                                width: `calc((100% - 4px) / 3)`,
                                transform: `translateX(${periodIndex * 100}%)`,
                                transition: 'transform 260ms cubic-bezier(.2,.8,.2,1)',
                              }}
                            />
                            {PERIODS.map((p) => (
                              <button
                                key={p}
                                type="button"
                                onMouseDown={(e) => e.stopPropagation()}
                                onClick={(e) => { e.stopPropagation(); applyPeriod(p); }}
                                className={`relative z-10 py-1 text-center text-xs tabular-nums transition-colors ${p === period ? 'text-emerald-300' : 'text-gray-400 hover:text-gray-200'}`}
                              >
                                {p}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <div
                        key={item.id}
                        ref={(el) => { rowRefs.current[item.id] = el; }}
                        role="menuitem"
                        aria-disabled={item.disabled}
                        onMouseEnter={() => { if (!item.disabled) setActive(item.id); }}
                        onClick={() => { if (!item.disabled) runItem(item.id); }}
                        className={`relative mx-1.5 flex items-center gap-3 rounded-md px-2.5 py-2 transition-colors ${item.disabled ? 'cursor-default opacity-40' : 'cursor-pointer'} ${isActive && !item.disabled ? 'text-white' : 'text-gray-300'}`}
                        style={stagger}
                      >
                        <Icon className={`h-4 w-4 shrink-0 transition-colors ${isActive ? 'text-emerald-300' : 'text-gray-500'}`} />
                        <div className="min-w-0 flex-1">
                          <div className="truncate">{item.label}</div>
                          {item.sub && <div className="truncate text-[11px] tabular-nums text-gray-500">{item.sub}</div>}
                        </div>
                        {item.checked && (
                          <span
                            className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500/20 text-[10px] text-emerald-300"
                            style={{ animation: 'rnk-check 320ms cubic-bezier(.2,.8,.2,1) both' }}
                          >
                            ✓
                          </span>
                        )}
                      </div>
                    );
                  })}

                  <div className="mx-3 mt-2 border-t border-gray-700/70 pt-2 text-[10px] text-gray-600">
                    ↑ ↓ navegar · ← → período · Enter confirmar · Esc fechar
                  </div>
                </div>
              ) : (
                <div className="px-3 py-1" style={{ animation: 'rnk-item 200ms cubic-bezier(.2,.8,.2,1) both' }}>
                  <div className="mb-2 text-xs text-gray-400">Valor fixo do bloco</div>
                  <input
                    autoFocus
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); submitCustom(); }
                      else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setMode('list'); }
                    }}
                    inputMode="decimal"
                    placeholder={preview ? `automático: ${preview.auto}` : ''}
                    className="w-full rounded-md border border-gray-600 bg-black/50 px-3 py-2 tabular-nums text-white outline-none transition-colors focus:border-emerald-500/60"
                  />
                  <div className="mt-2 flex items-center justify-end gap-2 text-xs">
                    <button type="button" onClick={() => setMode('list')} className="rounded px-2.5 py-1.5 text-gray-400 hover:text-white">
                      Voltar
                    </button>
                    <button type="button" onClick={submitCustom} className="rounded bg-emerald-500/20 px-3 py-1.5 font-medium text-emerald-300 ring-1 ring-emerald-500/40 hover:bg-emerald-500/30">
                      Aplicar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
