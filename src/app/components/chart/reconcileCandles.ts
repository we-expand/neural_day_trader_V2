/**
 * 2026-12-10 (candles "picotados"): a klinecharts ignora `updateData` de vela mais antiga que a última.
 * A vela que virou ficava para sempre com o valor incompleto, abrindo buraco até a seguinte. Aqui as velas
 * já desenhadas recebem o OHLC real do servidor.
 */
interface Bar {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

interface CandleChart {
  getDataList(): Bar[];
  updateData(candle: any): void;
}

/** Devolve `false` se falta vela no meio do gráfico (só um carregamento completo resolve). */
export function reconcileCandles(chart: CandleChart, fresh: Bar[], hasLiveTick: boolean): boolean {
  const shown = chart.getDataList();
  if (shown.length === 0 || fresh.length === 0) return true;
  const last = shown[shown.length - 1];
  const shownByTs = new Map(shown.map((bar) => [bar.timestamp, bar]));
  let corrected = false;

  for (const candle of fresh) {
    if (candle.timestamp >= last.timestamp) continue;
    const bar = shownByTs.get(candle.timestamp);
    if (!bar) {
      if (candle.timestamp > shown[0].timestamp) return false;
      continue;
    }
    if (bar.open !== candle.open || bar.high !== candle.high || bar.low !== candle.low
      || bar.close !== candle.close || bar.volume !== candle.volume) {
      Object.assign(bar, candle);
      corrected = true;
    }
  }

  let updated = false;
  for (const candle of fresh) {
    if (candle.timestamp < last.timestamp) continue;
    // Vela em formação: o preço ao vivo é mais novo que o do servidor, não pode voltar atrás.
    if (hasLiveTick && candle.timestamp === last.timestamp) {
      candle.close = last.close;
      candle.high = Math.max(candle.high, last.high);
      candle.low = Math.min(candle.low, last.low);
    }
    chart.updateData(candle);
    updated = true;
  }
  // Redesenha e recalcula indicadores quando só velas antigas mudaram.
  if (corrected && !updated) chart.updateData(last);
  return true;
}
