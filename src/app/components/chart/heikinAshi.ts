import { registerIndicator } from 'klinecharts';
import { atrBoxSize, renkoForming, renkoSteps, type RenkoStep } from './renko';

// Tipos de gráfico são só DESENHO: os dados do gráfico continuam sendo os candles reais
// (preço, indicadores, ordens, stop/alvo e desenhos não mudam; boleta e menus seguem iguais).
export type ChartType = 'candles' | 'heikin-ashi' | 'renko';

export interface ChartTypePrefs {
  type: ChartType;
  upColor: string;
  downColor: string;
  hollowUp: boolean;
  wicks: boolean;
  /** Renko: tamanho fixo do bloco; 0 = automático (ATR dos candles fechados, travado ao abrir o gráfico). */
  renkoBox: number;
  /** Renko: período do ATR usado no tamanho automático. */
  renkoPeriod: number;
}

export const RENKO_PERIODS = [7, 14, 21] as const;

export const DEFAULT_CHART_TYPE_PREFS: ChartTypePrefs = {
  type: 'candles',
  upColor: '#22c55e',
  downColor: '#ef4444',
  hollowUp: false,
  wicks: true,
  renkoBox: 0,
  renkoPeriod: 14,
};

const STORAGE_KEY = 'neural_chart_type_prefs';
const HA_NAME = 'HEIKIN_ASHI';
const RENKO_NAME = 'RENKO_BLOCKS';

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

const drawBox = (
  ctx: CanvasRenderingContext2D,
  x: number, width: number, yTop: number, yBottom: number, color: string, outline: boolean,
) => {
  const height = Math.max(1, yBottom - yTop);
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  if (outline && width > 2) ctx.strokeRect(x - Math.floor(width / 2) + 0.5, yTop + 0.5, width - 1, height - 1);
  else ctx.fillRect(x - Math.floor(width / 2), yTop, width, Math.max(1, height - 1));
};

let haRegistered = false;
const registerHeikinAshi = () => {
  if (haRegistered) return;
  haRegistered = true;
  registerIndicator<HaBar>({
    name: HA_NAME,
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
        const bottom = Math.max(yOpen, yClose);
        if (prefs.wicks) {
          const yHigh = yAxis.convertToPixel(bar.high);
          const yLow = yAxis.convertToPixel(bar.low);
          ctx.fillStyle = color;
          ctx.fillRect(x, yHigh, 1, top - yHigh);
          ctx.fillRect(x, bottom, 1, yLow - bottom);
        }
        drawBox(ctx, x, width, top, bottom, color, up && prefs.hollowUp);
      }
      ctx.restore();
      return true;
    },
  });
};

// Caixa automática travada por instância do indicador: se o ATR fosse recalculado a cada candle,
// todos os tijolos antigos mudariam. Trocar de ativo ou tempo recria o gráfico (e a trava).
const lockedBoxes = new WeakMap<object, { period: number; box: number }>();
const autoBox = (indicator: object, data: any[], period: number): number => {
  const locked = lockedBoxes.get(indicator);
  if (locked && locked.period === period) return locked.box;
  // só os candles FECHADOS (sem o último, que ainda está em formação)
  const box = atrBoxSize(data.slice(0, -1) as any, period);
  // com histórico curto ainda não trava: o valor ainda vai mudar quando o resto carregar
  if (box > 0 && data.length > period + 1) lockedBoxes.set(indicator, { period, box });
  return box;
};

let renkoRegistered = false;
const registerRenko = () => {
  if (renkoRegistered) return;
  renkoRegistered = true;
  registerIndicator<RenkoStep[]>({
    name: RENKO_NAME,
    shortName: '',
    figures: [],
    calc: (data, indicator) => {
      const prefs = indicator.extendData as ChartTypePrefs;
      const box = prefs.renkoBox > 0 ? prefs.renkoBox : autoBox(indicator, data, prefs.renkoPeriod || 14);
      const steps = renkoSteps(data.map((k: any, i: number) => ({ timestamp: i, high: k.high, low: k.low, close: k.close })), box);
      // um slot por candle: os blocos formados naquele candle, em ordem
      const perIndex: RenkoStep[][] = data.map(() => []);
      for (const s of steps) perIndex[s.index].push(s);
      return perIndex;
    },
    createTooltipDataSource: () => ({ name: '', calcParamsText: '', values: [], icons: [] }),
    draw: ({ ctx, kLineDataList, indicator, barSpace, xAxis, yAxis }) => {
      const prefs = indicator.extendData as ChartTypePrefs;
      const width = Math.max(1, Math.floor(barSpace.gapBar));
      ctx.save();
      ctx.lineWidth = 1;
      ctx.setLineDash([]);
      // Renko clássico: tijolos em sequência, um por "slot", alinhados à direita, com o slot do
      // último candle reservado ao tijolo em formação, espaçamento uniforme (não mais na coluna do candle que os formou).
      // Só desenho: os dados, ordens, stop/alvo (linhas de preço) continuam nos candles reais.
      const flat: RenkoStep[] = [];
      // Tijolos do candle ainda aberto são provisórios (somem se o preço voltar): vão vazados.
      let closed = 0;
      const results = indicator.result as RenkoStep[][];
      for (let i = 0; i < results.length; i++) {
        const cell = results[i];
        if (cell && cell.length) for (const s of cell) flat.push(s);
        if (i === results.length - 2) closed = flat.length;
      }
      const n = flat.length;
      if (n) {
        const slot = Math.max(1, barSpace.bar);
        const lastX = xAxis.convertToPixel(indicator.result.length - 1);
        const maxX = ctx.canvas.width + slot;
        for (let k = 0; k < n; k++) {
          const x = Math.round(lastX - (n - k) * slot);
          if (x < -slot || x > maxX) continue;
          const s = flat[k];
          const up = s.to > s.from;
          const color = up ? prefs.upColor : prefs.downColor;
          const yTop = yAxis.convertToPixel(Math.max(s.from, s.to));
          const yBottom = yAxis.convertToPixel(Math.min(s.from, s.to));
          drawBox(ctx, x, width, yTop, yBottom, color, k >= closed);
        }
        const price = kLineDataList[kLineDataList.length - 1]?.close;
        const forming = price ? renkoForming(flat[n - 1], price) : null;
        if (forming) {
          const yFrom = yAxis.convertToPixel(forming.from);
          const yTo = yAxis.convertToPixel(forming.to);
          const color = forming.to > forming.from ? prefs.upColor : prefs.downColor;
          drawBox(ctx, Math.round(lastX), width, Math.min(yFrom, yTo), Math.max(yFrom, yTo), color, true);
        }
        // Médias calculadas sobre o fechamento de cada tijolo (não sobre os candles reais).
        const closes = flat.map((s) => s.to);
        const sma = (p: number) => closes.map((_, k) => {
          if (k + 1 < p) return NaN;
          let sum = 0;
          for (let j = k + 1 - p; j <= k; j++) sum += closes[j];
          return sum / p;
        });
        const ema = (p: number) => {
          const a = 2 / (p + 1);
          let prev = NaN;
          return closes.map((c, k) => {
            if (k + 1 < p) return NaN;
            prev = Number.isNaN(prev) ? closes.slice(k + 1 - p, k + 1).reduce((t, v) => t + v, 0) / p : a * c + (1 - a) * prev;
            return prev;
          });
        };
        const drawLine = (vals: number[], color: string) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          let started = false;
          for (let k = 0; k < vals.length; k++) {
            if (Number.isNaN(vals[k])) continue;
            const x = Math.round(lastX - (n - k) * slot);
            if (x < -slot || x > maxX) continue;
            const y = yAxis.convertToPixel(vals[k]);
            if (started) ctx.lineTo(x, y); else { ctx.moveTo(x, y); started = true; }
          }
          ctx.stroke();
        };
        drawLine(sma(20), '#eab308');
        drawLine(ema(9), '#38bdf8');
      }
      ctx.restore();
      return true;
    },
  });
};

/** Liga/desliga o tipo de gráfico num gráfico já criado. Chamar de novo a cada init(). */
export const applyChartType = (chart: any, prefs: ChartTypePrefs) => {
  if (!chart) return;
  const on = prefs.type !== 'candles';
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
  // No Renko, esconde as médias móveis calculadas sobre os candles reais (o Renko desenha as
  // próprias, sobre os tijolos). Só esconde (visible=false), não remove: a lista de indicadores
  // do usuário não muda, e ao sair do Renko voltam só as que foram escondidas por aqui.
  try {
    const hidden: Set<string> = chart.__renkoHiddenMAs || (chart.__renkoHiddenMAs = new Set<string>());
    const pane = chart.getIndicatorByPaneId('candle_pane');
    if (pane instanceof Map) {
      pane.forEach((ind: any, name: string) => {
        if (!/^(MA|SMA|EMA)(__\d+)?$/.test(name)) return;
        if (prefs.type === 'renko') {
          if (ind.visible !== false) { hidden.add(name); chart.overrideIndicator({ name, visible: false }, 'candle_pane'); }
        } else if (hidden.has(name)) {
          hidden.delete(name);
          chart.overrideIndicator({ name, visible: true }, 'candle_pane');
        }
      });
    }
  } catch { /* não crítico: pior caso, as médias antigas continuam visíveis */ }
  const wanted = prefs.type === 'heikin-ashi' ? HA_NAME : prefs.type === 'renko' ? RENKO_NAME : null;
  for (const name of [HA_NAME, RENKO_NAME]) {
    if (name !== wanted && chart.getIndicatorByPaneId('candle_pane', name)) chart.removeIndicator('candle_pane', name);
  }
  if (!wanted) return;
  if (wanted === HA_NAME) registerHeikinAshi(); else registerRenko();
  const exists = !!chart.getIndicatorByPaneId('candle_pane', wanted);
  if (exists) chart.overrideIndicator({ name: wanted, extendData: { ...prefs } }, 'candle_pane');
  else chart.createIndicator({ name: wanted, extendData: { ...prefs } }, true, { id: 'candle_pane' });
};
