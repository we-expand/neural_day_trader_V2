// 2026-12-08 (regra do Cleber, "a dança dos tempos gráficos"): 4H não contraria, 1H dá o lado, 5m dá o instante.
// Estocástico 5,3,3, o mesmo do MT5 dele. Funções puras; quem busca as velas é tools.ts. Texto: METODO_OPERACIONAL seção 0.

export interface DanceCandle { high: number; low: number; close: number }
/** macd = barras do MT5 (linha EMA12-EMA26) contra a barra anterior; null quando não há velas suficientes. */
export interface DanceReading { k: number; d: number; dir: "SUBINDO" | "CAINDO"; cruzouAgora: boolean; macd: "SUBINDO" | "CAINDO" | null; degraus: number }
/** Escadinha do MACD no 5m: entra depois da virada confirmada (2 barras) e antes do pico (até 5). */
export const DEGRAUS_MIN = 2;
export const DEGRAUS_MAX = 5;
export type DanceTf = "5m" | "15m" | "30m" | "1H" | "4H" | "1D";
export type DanceReadings = Partial<Record<DanceTf, DanceReading | null>>;

const sma3 = (a: number[]) => a.slice(2).map((_, i) => (a[i] + a[i + 1] + a[i + 2]) / 3);

/** Direção das barras e há quantas barras seguidas a escadinha anda nessa direção. */
function macdBars(c: DanceCandle[]): { macd: DanceReading["macd"]; degraus: number } {
  if (c.length < 35) return { macd: null, degraus: 0 };
  let fast = c[0].close, slow = c[0].close, prev = 0, degraus = 0;
  let macd: "SUBINDO" | "CAINDO" = "SUBINDO";
  for (const x of c) {
    fast += (x.close - fast) * (2 / 13);
    slow += (x.close - slow) * (2 / 27);
    const dir = fast - slow >= prev ? "SUBINDO" : "CAINDO";
    degraus = dir === macd ? degraus + 1 : 1;
    macd = dir;
    prev = fast - slow;
  }
  return { macd, degraus };
}

export function readDance(candles: DanceCandle[] | null | undefined): DanceReading | null {
  if (!candles || candles.length < 10) return null;
  const raw = candles.slice(4).map((c, i) => {
    const w = candles.slice(i, i + 5);
    const hi = Math.max(...w.map((x) => x.high));
    const lo = Math.min(...w.map((x) => x.low));
    return hi > lo ? ((c.close - lo) / (hi - lo)) * 100 : 50;
  });
  const k = sma3(raw);
  const d = sma3(k);
  if (d.length < 2) return null;
  const diff = k[k.length - 1] - d[d.length - 1];
  const prev = k[k.length - 2] - d[d.length - 2];
  if (!Number.isFinite(diff)) return null;
  return {
    k: Math.round(k[k.length - 1] * 10) / 10,
    d: Math.round(d[d.length - 1] * 10) / 10,
    dir: diff >= 0 ? "SUBINDO" : "CAINDO",
    cruzouAgora: diff >= 0 !== prev >= 0,
    ...macdBars(candles),
  };
}

/**
 * expansao = true: o mercado rompeu topo/fundo e anda na perna de Fibonacci a favor (fibCorridor). Nessa situacao o
 * estocastico fica sobrecomprado/sobrevendido e o MACD passa do degrau: essas travas de "fim da perna" e "pico" sao
 * as que barram o rompimento. Mantemos a direcao em todos os tempos (1H, 4H, 5m) e o MACD do 1H e do 5m; soltamos
 * so os checks de exaustao (degraus do MACD e K extremo no 5m). O alvo e o degrau de Fibonacci, decidido em tools.ts.
 */
export function judgeDance(side: "LONG" | "SHORT", r: DanceReadings, opts: { expansao?: boolean } = {}): { ok: boolean; motivo: string } {
  const want = side === "LONG" ? "SUBINDO" : "CAINDO";
  for (const tf of ["1H", "4H", "5m"] as const) {
    const x = r[tf];
    if (!x) return { ok: false, motivo: `sem leitura do ${tf}: não se opera sem ver o tempo gráfico.` };
    if (x.dir !== want) {
      const papel = tf === "1H" ? "o 1H dá o lado" : tf === "4H" ? "o 4H não pode estar contra" : "o 5m ainda não virou, espere o cruzamento";
      return { ok: false, motivo: `${side} recusado: estocástico do ${tf} está ${x.dir} (${x.k}/${x.d}); ${papel}.` };
    }
  }
  for (const tf of ["1H", "5m"] as const) {
    const m = r[tf]!.macd;
    if (m !== want) return { ok: false, motivo: `${side} recusado: barras do MACD do ${tf} ${m ? "estão " + m : "sem leitura"}; o MACD não confirma o estocástico.` };
  }
  if (opts.expansao) return { ok: true, motivo: "" };
  const degraus = r["5m"]!.degraus;
  if (degraus < DEGRAUS_MIN) return { ok: false, motivo: `${side} recusado: o MACD do 5m acabou de virar (1 barra). Espere o próximo degrau.` };
  if (degraus > DEGRAUS_MAX) return { ok: false, motivo: `${side} recusado: o MACD do 5m já subiu ${degraus} degraus a favor (perto do pico). Espere recuar e virar de novo.` };
  const k5 = r["5m"]!.k;
  if (side === "LONG" ? k5 >= 80 : k5 <= 20) {
    return { ok: false, motivo: `${side} recusado: o 5m já está no fim da perna (K=${k5}). Espere a correção e o próximo cruzamento.` };
  }
  return { ok: true, motivo: "" };
}

/** Monta velas de `min` minutos a partir de velas menores (30m a partir do 15m, 1D a partir do 1H). */
export function groupCandles<T extends DanceCandle>(c: T[], timeOf: (x: T) => number, min: number): DanceCandle[] {
  const m = new Map<number, DanceCandle>();
  for (const x of c) {
    const key = Math.floor(timeOf(x) / (min * 60000));
    const g = m.get(key);
    if (!g) m.set(key, { high: x.high, low: x.low, close: x.close });
    else { g.high = Math.max(g.high, x.high); g.low = Math.min(g.low, x.low); g.close = x.close; }
  }
  return [...m.values()];
}

export function describeDance(r: DanceReadings) {
  const veredito = judgeDance("LONG", r).ok ? "SO_COMPRA" : judgeDance("SHORT", r).ok ? "SO_VENDA" : "ESPERAR";
  return { veredito, leituras: r };
}
