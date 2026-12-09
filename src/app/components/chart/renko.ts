export interface RenkoSource { timestamp: number; high: number; low: number; close: number }
export interface Brick { timestamp: number; open: number; high: number; low: number; close: number; volume: number }

/** ATR simples dos últimos `period` candles: tamanho automático do bloco. */
export const atrBoxSize = (data: RenkoSource[], period = 14): number => {
  const from = Math.max(1, data.length - period);
  let sum = 0;
  for (let i = from; i < data.length; i++) {
    const prev = data[i - 1].close;
    sum += Math.max(data[i].high - data[i].low, Math.abs(data[i].high - prev), Math.abs(data[i].low - prev));
  }
  return data.length > from ? sum / (data.length - from) : 0;
};

/** Renko clássico por fechamento: continuação a cada 1 bloco, reversão só com 2. */
export const buildRenko = (data: RenkoSource[], box: number): Brick[] => {
  if (!data.length || !(box > 0)) return [];
  const bricks: Brick[] = [];
  // níveis contados em blocos inteiros (grade fixa), sem erro acumulado de ponto flutuante
  let top = Math.round(data[0].close / box);
  let bottom = top;
  let lastTime = 0;
  const push = (from: number, to: number, time: number) => {
    lastTime = Math.max(time, lastTime + 1); // vários blocos no mesmo candle precisam de tempos distintos
    const open = from * box;
    const close = to * box;
    bricks.push({ timestamp: lastTime, open, close, high: Math.max(open, close), low: Math.min(open, close), volume: 0 });
  };
  for (const k of data) {
    const units = k.close / box;
    while (units >= top + 1 - 1e-9) {
      push(top, top + 1, k.timestamp);
      bottom = top;
      top += 1;
      if (bricks.length > 5000) return bricks.slice(-5000);
    }
    while (units <= bottom - 1 + 1e-9) {
      push(bottom, bottom - 1, k.timestamp);
      top = bottom;
      bottom -= 1;
      if (bricks.length > 5000) return bricks.slice(-5000);
    }
  }
  return bricks;
};
