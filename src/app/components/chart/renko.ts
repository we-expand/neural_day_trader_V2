export interface RenkoSource { timestamp: number; high: number; low: number; close: number }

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

export interface RenkoStep {
  /** índice do candle que formou o bloco (o eixo de tempo continua sendo o real) */
  index: number;
  from: number;
  to: number;
}

const MAX_STEPS = 20000;

/**
 * Renko clássico por fechamento: continuação a cada 1 bloco, reversão só com 2.
 * Devolve cada bloco com o índice do candle em que foi formado, pra desenhar
 * sobre o eixo de tempo real do gráfico principal.
 */
export const renkoSteps = (data: RenkoSource[], box: number): RenkoStep[] => {
  if (!data.length || !(box > 0)) return [];
  const steps: RenkoStep[] = [];
  // níveis em blocos inteiros (grade fixa), sem erro acumulado de ponto flutuante
  let top = Math.round(data[0].close / box);
  let bottom = top;
  for (let i = 0; i < data.length; i++) {
    const units = data[i].close / box;
    while (units >= top + 1 - 1e-9) {
      steps.push({ index: i, from: top, to: top + 1 });
      bottom = top;
      top += 1;
    }
    while (units <= bottom - 1 + 1e-9) {
      steps.push({ index: i, from: bottom, to: bottom - 1 });
      top = bottom;
      bottom -= 1;
    }
    if (steps.length > MAX_STEPS) steps.splice(0, steps.length - MAX_STEPS);
  }
  return steps.map((s) => ({ ...s, from: s.from * box, to: s.to * box }));
};

/**
 * Tijolo em formação: do último tijolo completo até o preço atual. null enquanto o preço
 * está dentro do último tijolo. Para o lado contrário só aparece depois de passar da base
 * (ou do topo) dele, porque a reversão conta a partir dali.
 */
export const renkoForming = (
  last: { from: number; to: number },
  price: number,
): { from: number; to: number } | null => {
  const high = Math.max(last.from, last.to);
  const low = Math.min(last.from, last.to);
  if (price > high) return { from: high, to: price };
  if (price < low) return { from: low, to: price };
  return null;
};
