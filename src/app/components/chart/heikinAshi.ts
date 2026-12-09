import { registerIndicator } from 'klinecharts';

// Heikin Ashi é só DESENHO: os dados do gráfico continuam sendo os candles reais
// (preço, indicadores, ordens, stop/alvo e desenhos não mudam).
export interface ChartTypePrefs {
  type: 'candles' | 'heikin-ashi';
  upColor: string;
  downColor: string;
  hollowUp: boolean;
  wicks: boolean;
}

export const DEFAULT_CHART_TYPE_PREFS: ChartTypePrefs = {
  type: 'candles',
  upColor: '#22c55e',
  downColor: '#ef4444',
  hollowUp: false,
  wicks: true,
};

const STORAGE_KEY = 'neural_chart_type_prefs';
const NAME = 'HEIKIN_ASHI';

export const loadChartTypePrefs = (): ChartTypePrefs => {
  try {
    return { ...DEFAULT_CHART_TYPE_PREFS, ...JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') };
  } catch {
    return DEFAULT_CHART_TYPE_PREFS;
  }
};

export const saveChartTypePrefs = (prefs: ChartTypePrefs) => {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs)); } catch { /* armazenamento indisponível */ }
};

interface HaBar { open: number; high: number; low: number; close: number }

export const toHeikinAshi = (data: HaBar[]): HaBar[] => {
  const out: HaBar[] = [];
  for (const k of data) {
    const prev = out[out.length - 1];
    const close = (k.open + k.high + k.low + k.close) / 4;
    const open = prev ? (prev.open + prev.close) / 2 : (k.open + k.close) / 2;
    out.push({ open, close, high: Math.max(k.high, open, close), low: Math.min(k.low, open, close) });
  }
  return out;
};

let registered = false;
const register = () => {
  if (registered) return;
  registered = true;
  registerIndicator<HaBar>({
    name: NAME,
    shortName: '',
    figures: [],
    calc: (data) => toHeikinAshi(data),
    createTooltipDataSource: () => ({ name: '', calcParamsText: '', values: [], icons: [] }),
    draw: ({ ctx, indicator, visibleRange, barSpace, xAxis, yAxis }) => {
      const prefs = indicator.extendData as ChartTypePrefs;
      const width = Math.max(1, Math.floor(barSpace.gapBar));
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([]); // a grade deixa o contexto tracejado
      for (let i = visibleRange.from; i < visibleRange.to; i++) {
        const bar = indicator.result[i];
        if (!bar) continue;
        const up = bar.close >= bar.open;
        const color = up ? prefs.upColor : prefs.downColor;
        const x = Math.round(xAxis.convertToPixel(i));
        const yOpen = yAxis.convertToPixel(bar.open);
        const yClose = yAxis.convertToPixel(bar.close);
        const top = Math.min(yOpen, yClose);
        const height = Math.max(1, Math.abs(yClose - yOpen));
        ctx.fillStyle = color;
        ctx.strokeStyle = color;
        if (prefs.wicks) {
          const yHigh = yAxis.convertToPixel(bar.high);
          const yLow = yAxis.convertToPixel(bar.low);
          ctx.fillRect(x, yHigh, 1, top - yHigh);
          ctx.fillRect(x, top + height, 1, yLow - (top + height));
        }
        const left = x - Math.floor(width / 2);
        if (up && prefs.hollowUp && width > 2) ctx.strokeRect(left + 0.5, top + 0.5, width - 1, height);
        else ctx.fillRect(left, top, width, height);
      }
      ctx.restore();
      return true;
    },
  });
};

/** Liga/desliga o Heikin Ashi num gráfico já criado. Chamar de novo a cada init(). */
export const applyChartType = (chart: any, prefs: ChartTypePrefs) => {
  if (!chart) return;
  const on = prefs.type === 'heikin-ashi';
  const up = on ? 'transparent' : '#22c55e';
  const down = on ? 'transparent' : '#ef4444';
  chart.setStyles({
    candle: {
      bar: {
        upColor: up, downColor: down, noChangeColor: on ? 'transparent' : '#888888',
        upBorderColor: up, downBorderColor: down, noChangeBorderColor: on ? 'transparent' : '#888888',
        upWickColor: up, downWickColor: down, noChangeWickColor: on ? 'transparent' : '#888888',
      },
    },
  });
  const exists = !!chart.getIndicatorByPaneId('candle_pane', NAME);
  if (!on) {
    if (exists) chart.removeIndicator('candle_pane', NAME);
    return;
  }
  register();
  if (exists) chart.overrideIndicator({ name: NAME, extendData: { ...prefs } }, 'candle_pane');
  else chart.createIndicator({ name: NAME, extendData: { ...prefs } }, true, { id: 'candle_pane' });
};
