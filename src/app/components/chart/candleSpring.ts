/**
 * 2026-12-10 (pedido do Cleber): o candle em formação se move como mola, não aos
 * saltos a cada tick. Mola criticamente amortecida: nunca passa do alvo, então a
 * tela jamais mostra um preço que não existiu, e termina no OHLC real.
 */
export interface SpringCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

const STIFFNESS = 18; // rad/s -- assenta em ~300 ms, bem antes do próximo tick

export function createCandleSpring(apply: (candle: SpringCandle) => void) {
  let frame: number | null = null;
  let target: SpringCandle | null = null;
  let close = 0;
  let velocity = 0;
  let high = 0;
  let low = 0;
  let last = 0;

  const cancel = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };

  const step = (now: number) => {
    frame = null;
    if (!target) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    const x = close - target.close;
    const temp = (velocity + STIFFNESS * x) * dt;
    const decay = Math.exp(-STIFFNESS * dt);
    velocity = (velocity - STIFFNESS * temp) * decay;
    close = target.close + (x + temp) * decay;

    const eps = Math.abs(target.close) * 1e-6;
    if (Math.abs(close - target.close) <= eps && Math.abs(velocity) <= eps * 10) {
      close = target.close;
      velocity = 0;
      apply(target);
      return;
    }
    // Pavios acompanham o corpo e só chegam ao extremo real junto com ele.
    high = Math.min(target.high, Math.max(high, close));
    low = Math.max(target.low, Math.min(low, close));
    apply({ ...target, close, high: Math.max(high, target.open), low: Math.min(low, target.open) });
    frame = requestAnimationFrame(step);
  };

  return {
    /** `previous` = vela como estava antes deste tick (ponto de partida da mola). */
    set(next: SpringCandle, previous: SpringCandle) {
      // Mola parada ou vela nova: parte do que está na tela (o refresh do servidor pode ter ajustado).
      if (!target || frame === null || target.timestamp !== next.timestamp) {
        // Virou a vela: a anterior fica com os valores finais antes de seguir.
        if (target && frame !== null) apply(target);
        const base = previous.timestamp === next.timestamp ? previous : next;
        close = base.close;
        high = base.high;
        low = base.low;
        velocity = 0;
      }
      target = next;
      if (frame === null) {
        last = performance.now();
        frame = requestAnimationFrame(step);
      }
    },
    stop() {
      cancel();
      target = null;
    },
  };
}
