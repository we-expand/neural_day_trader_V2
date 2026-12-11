// 2026-11-30 (Cleber, XAUUSD e SPX500 LONG com o MACD caindo): "Nao se faz a entrada quando o MACD estiver perdendo forca."
// Forca = BARRAS do MACD como o MT5 desenha (a linha EMA12-EMA26): COMPRA exige que a barra atual nao esteja abaixo da
// anterior; VENDA, que nao esteja acima. Vale para qualquer setup (inclusive REVERSAO e expansao de Fibonacci).
// Funcao pura (sem I/O), testavel.

export interface MacdForceReading {
  tf: string;
  /** Ultimos valores da linha MACD (barras do MT5), do mais antigo ao atual. null = sem leitura. */
  bars: number[] | null;
}

/** Devolve o motivo do bloqueio, ou null se a entrada pode seguir. Sem leitura tambem bloqueia. */
export function macdLosingForce(side: "LONG" | "SHORT", readings: MacdForceReading[]): string | null {
  const against: string[] = [];
  for (const { tf, bars } of readings) {
    if (!bars || bars.length < 2) {
      against.push(`${tf} sem leitura do MACD`);
      continue;
    }
    const prev = bars[bars.length - 2];
    const now = bars[bars.length - 1];
    if (side === "LONG" ? now < prev : now > prev) {
      against.push(`${tf} MACD ${side === "LONG" ? "caindo" : "subindo"} (${bars.map((b) => Number(b.toFixed(4))).join(" → ")})`);
    }
  }
  return against.length ? against.join("; ") : null;
}
