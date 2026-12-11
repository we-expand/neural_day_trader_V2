// 2026-12-08 (regra do Cleber, "a dança dos tempos gráficos"): 1H dá o lado, 5m dá o instante.
// Estocástico 5,3,3, o mesmo do MT5 dele. Funções puras; quem busca as velas é tools.ts. Texto: METODO_OPERACIONAL seção 0.

export interface DanceCandle { high: number; low: number; close: number }
/** macd = barras do MT5 (linha EMA12-EMA26) contra a barra anterior; null quando não há velas suficientes. */
export interface DanceReading { k: number; d: number; dir: "SUBINDO" | "CAINDO"; cruzouAgora: boolean; macd: "SUBINDO" | "CAINDO" | null; degraus: number }
export type DanceTf = "5m" | "15m" | "30m" | "1H" | "4H" | "1D";
/** macd1hLado = mesmo lado da direção de mercado (sinal da barra MACD 1H, getMacd). Ausente em chamadores antigos -> cai na inclinação. */
export type DanceReadings = Partial<Record<DanceTf, DanceReading | null>> & { macd1hLado?: "ALTA" | "BAIXA" | null };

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
 * 2026-12-10 (regra do Cleber): a decisão é no 1H (estocástico E MACD), o 5m dá o instante. 4H é contexto.
 * 1H sobrevendido (%K <= 20) é só compra; sobrecomprado (%K >= 80) é só venda. Fora das zonas, vale a direção do 1H.
 * O 5m precisa PERMITIR: virado para o lado e fora do extremo contrário (não vende no fundo, não compra no topo).
 */
export function judgeDance(side: "LONG" | "SHORT", r: DanceReadings): { ok: boolean; motivo: string } {
  const want = side === "LONG" ? "SUBINDO" : "CAINDO";
  const h = r["1H"], m = r["5m"];
  if (!h) return { ok: false, motivo: "sem leitura do 1H: não se opera sem ver o tempo gráfico." };
  if (!m) return { ok: false, motivo: "sem leitura do 5m: não se opera sem ver o tempo gráfico." };
  const zona = h.k <= 20 ? "LONG" : h.k >= 80 ? "SHORT" : null;
  if (zona && zona !== side) {
    const nome = zona === "LONG" ? "sobrevendido, é só COMPRA" : "sobrecomprado, é só VENDA";
    return { ok: false, motivo: `${side} recusado: o 1H está ${nome} (${h.k}/${h.d}).` };
  }
  if (!zona && h.dir !== want) return { ok: false, motivo: `${side} recusado: estocástico do 1H está ${h.dir} (${h.k}/${h.d}); o 1H dá o lado.` };
  // 2026-12-11: mesmo lado da direção de mercado (barra MACD 1H acima/abaixo de zero). Rollback: MT5_DANCE_MACD1H_BY_SIGN=false volta à inclinação da linha.
  if (r.macd1hLado !== undefined && process.env.MT5_DANCE_MACD1H_BY_SIGN !== "false") {
    const wantSign = side === "LONG" ? "ALTA" : "BAIXA";
    if (r.macd1hLado !== wantSign) {
      const estado = r.macd1hLado === "ALTA" ? "acima de zero" : r.macd1hLado === "BAIXA" ? "abaixo de zero" : "perto de zero";
      return { ok: false, motivo: `${side} recusado: o MACD do 1H está ${estado} (lado ${r.macd1hLado ?? "neutro"}); o lado do 1H é outro. Espere ele virar.` };
    }
  } else if (h.macd !== want) {
    return { ok: false, motivo: `${side} recusado: o MACD do 1H está ${h.macd ?? "sem leitura"}; espere ele virar.` };
  }
  if (side === "SHORT" ? m.k <= 20 : m.k >= 80) {
    const nome = side === "SHORT" ? "sobrevendido: vender aqui é vender no fundo" : "sobrecomprado: comprar aqui é comprar no topo";
    return { ok: false, motivo: `${side} recusado: o 5m está ${nome} (${m.k}/${m.d}); espere o repique.` };
  }
  // 2026-12-11 (pedido do Cleber, "afrouxar a trava"): o 5m deixou de exigir virada para o lado.
  // Continua vetando o extremo contrário acima. Para voltar ao rigor antigo: MT5_DANCE_5M_TURN_REQUIRED=true.
  if (m.dir !== want && process.env.MT5_DANCE_5M_TURN_REQUIRED === "true") {
    return { ok: false, motivo: `${side} recusado: estocástico do 5m está ${m.dir} (${m.k}/${m.d}); o 5m ainda não virou, espere o cruzamento.` };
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
