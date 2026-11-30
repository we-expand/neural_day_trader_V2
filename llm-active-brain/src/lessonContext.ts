/**
 * 2026-11-30 (videoaulas do Cleber): tres leituras que o motor ainda nao calculava -- varredura de
 * liquidez com retorno, posicao em relacao a abertura da vela de 4H e cenario do dia anterior.
 * Funcoes puras sobre vela real. SO CONTEXTO para a LLM, nenhuma trava.
 */

export interface LessonCandle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

const SWING = 2; // velas de cada lado para valer como topo/fundo
const RECENT = 8; // varredura so interessa se aconteceu nas ultimas N velas fechadas

export interface SweepSignal {
  lado: "COMPRA" | "VENDA";
  nivelVarrido: number;
  /** Ponta do pavio: ponto de invalidacao da ideia. */
  extremo: number;
  velasAtras: number;
  /** Fechamento alem do ultimo topo (compra) ou fundo (venda) depois da varredura. */
  quebraDeEstrutura: boolean;
  /** Retracao 50%-61,8% da perna que saiu da varredura; so existe com quebra de estrutura. */
  zonaRetracao: { de: number; ate: number } | null;
}

function isSwing(c: LessonCandle[], i: number, kind: "high" | "low"): boolean {
  for (let k = 1; k <= SWING; k++) {
    const a = c[i - k];
    const b = c[i + k];
    if (!a || !b) return false;
    if (kind === "low" ? a.low < c[i].low || b.low <= c[i].low : a.high > c[i].high || b.high >= c[i].high) return false;
  }
  return true;
}

function findSweep(c: LessonCandle[], lado: "COMPRA" | "VENDA"): SweepSignal | null {
  const buy = lado === "COMPRA";
  // Na venda espelha o preco, para a mesma logica de fundo servir para topo.
  const s = buy ? c : c.map((x) => ({ ...x, open: -x.open, high: -x.low, low: -x.high, close: -x.close }));
  const last = s.length - 1;
  for (let i = last; i >= Math.max(0, last - RECENT + 1); i--) {
    let level: number | null = null;
    for (let p = i - SWING - 1; p >= SWING; p--) {
      if (!isSwing(s, p, "low")) continue;
      const intact = s.slice(p + 1, i).every((x) => x.low >= s[p].low);
      if (intact && s[i].low < s[p].low && s[i].close > s[p].low) {
        level = s[p].low;
        break;
      }
    }
    if (level === null) continue;
    const after = s.slice(i + 1);
    if (after.some((x) => x.low < s[i].low)) continue; // pavio perdido: ideia invalidada
    let swingHigh: number | null = null;
    for (let p = i - SWING; p >= SWING; p--) {
      if (isSwing(s, p, "high")) {
        swingHigh = s[p].high;
        break;
      }
    }
    const broke = swingHigh !== null && s.slice(i, last + 1).some((x) => x.close > (swingHigh as number));
    const top = Math.max(...s.slice(i).map((x) => x.high));
    const sign = buy ? 1 : -1;
    const leg = top - s[i].low;
    const round = (v: number) => Number((sign * v).toFixed(6));
    return {
      lado,
      nivelVarrido: round(level),
      extremo: round(s[i].low),
      velasAtras: last - i,
      quebraDeEstrutura: broke,
      zonaRetracao: broke ? { de: round(top - 0.5 * leg), ate: round(top - 0.618 * leg) } : null,
    };
  }
  return null;
}

/** `candles` deve conter SO velas fechadas. Devolve a varredura mais recente (compra e/ou venda). */
export function detectSweeps(candles: LessonCandle[]): SweepSignal[] {
  return [findSweep(candles, "COMPRA"), findSweep(candles, "VENDA")]
    .filter((x): x is SweepSignal => x !== null)
    .sort((a, b) => a.velasAtras - b.velasAtras);
}

export interface FourHourOpen {
  abertura: number;
  precoAtual: number;
  posicao: "ACIMA" | "ABAIXO" | "NA_ABERTURA";
}

/** `candles4h` inclui a vela em formacao (a ultima). Vela velha (mercado fechado/feed parado) -> null. */
export function fourHourOpen(candles4h: LessonCandle[], price: number, now = Date.now()): FourHourOpen | null {
  const cur = candles4h[candles4h.length - 1];
  if (!cur || !(price > 0) || !(cur.open > 0)) return null;
  const ts = cur.timestamp < 1e12 ? cur.timestamp * 1000 : cur.timestamp;
  if (now - ts > 4.5 * 3600_000) return null;
  return {
    abertura: cur.open,
    precoAtual: price,
    posicao: price > cur.open ? "ACIMA" : price < cur.open ? "ABAIXO" : "NA_ABERTURA",
  };
}

export interface DailyBias {
  cenario: 1 | 2 | 3 | 4 | 5 | null;
  vies: "VENDA" | "COMPRA" | "FICAR_FORA" | "ESPERAR_ROMPIMENTO" | "SEM_CENARIO";
  diaAvaliado: string;
  maximaDiaAvaliado: number;
  minimaDiaAvaliado: number;
}

const MIN_HOURS_PER_DAY = 12; // descarta pedaco de sessao (domingo a noite, historico cortado)

/** Classifica o ultimo dia UTC completo contra o dia anterior a ele, a partir de velas de 1H. */
export function dailyBias(candles1h: LessonCandle[], now = Date.now()): DailyBias | null {
  const days = new Map<string, LessonCandle[]>();
  for (const c of candles1h) {
    const ts = c.timestamp < 1e12 ? c.timestamp * 1000 : c.timestamp;
    const day = new Date(ts).toISOString().slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), c]);
  }
  const today = new Date(now).toISOString().slice(0, 10);
  const closed = [...days.keys()].sort().filter((d) => d < today && (days.get(d) as LessonCandle[]).length >= MIN_HOURS_PER_DAY);
  if (closed.length < 2) return null;
  const range = (d: string) => {
    const list = days.get(d) as LessonCandle[];
    return {
      high: Math.max(...list.map((c) => c.high)),
      low: Math.min(...list.map((c) => c.low)),
      close: list[list.length - 1].close,
    };
  };
  const evaluated = closed[closed.length - 1];
  const d = range(evaluated);
  const ref = range(closed[closed.length - 2]);
  const tookHigh = d.high > ref.high;
  const tookLow = d.low < ref.low;
  let cenario: DailyBias["cenario"] = null;
  let vies: DailyBias["vies"] = "SEM_CENARIO";
  if (tookHigh && d.close < ref.low) [cenario, vies] = [5, "VENDA"];
  else if (tookLow && d.close > ref.high) [cenario, vies] = [2, "COMPRA"];
  else if (tookHigh && tookLow) [cenario, vies] = [3, "FICAR_FORA"];
  else if (tookHigh && d.close < ref.high) [cenario, vies] = [1, "VENDA"];
  else if (!tookHigh && !tookLow) [cenario, vies] = [4, "ESPERAR_ROMPIMENTO"];
  return { cenario, vies, diaAvaliado: evaluated, maximaDiaAvaliado: d.high, minimaDiaAvaliado: d.low };
}
