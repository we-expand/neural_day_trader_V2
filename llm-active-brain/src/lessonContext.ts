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

// ---------------------------------------------------------------------------
// 2026-11-30 (video BTG Trader "guia de analise tecnica", pedido do Cleber): IFR 14, medias 21/50/200,
// topos/fundos (Dow), profundidade da correcao, figuras e velas que faltavam. SO CONTEXTO, nenhuma trava.
// Todas as funcoes esperam SO velas fechadas. Ondas de Elliott e xicara com alca ficam fora (subjetivas).
// ---------------------------------------------------------------------------

const r6 = (v: number) => Number(v.toFixed(6));

/** IFR de Wilder. */
export function rsi(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    const w = i <= period ? 1 / period : null;
    if (w !== null) {
      gain += Math.max(d, 0) * w;
      loss += Math.max(-d, 0) * w;
    } else {
      gain = (gain * (period - 1) + Math.max(d, 0)) / period;
      loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    }
  }
  if (loss === 0) return gain === 0 ? 50 : 100;
  return Number((100 - 100 / (1 + gain / loss)).toFixed(1));
}

export function movingAverageSet(closes: number[]) {
  const sma = (n: number) => (closes.length < n ? null : r6(closes.slice(-n).reduce((a, b) => a + b, 0) / n));
  let ema21: number | null = null;
  if (closes.length >= 21) {
    let e = closes.slice(0, 21).reduce((a, b) => a + b, 0) / 21;
    for (const c of closes.slice(21)) e += (c - e) * (2 / 22);
    ema21 = r6(e);
  }
  return { ema21, sma50: sma(50), sma200: sma(200) };
}

interface Pivot { tipo: "TOPO" | "FUNDO"; preco: number; i: number }

/** Topos e fundos alternados (dois seguidos do mesmo tipo: fica o mais extremo). */
export function pivots(c: LessonCandle[]): Pivot[] {
  const out: Pivot[] = [];
  for (let i = SWING; i < c.length - SWING; i++) {
    for (const tipo of ["TOPO", "FUNDO"] as const) {
      if (!isSwing(c, i, tipo === "TOPO" ? "high" : "low")) continue;
      const preco = tipo === "TOPO" ? c[i].high : c[i].low;
      const prev = out[out.length - 1];
      if (prev?.tipo !== tipo) out.push({ tipo, preco, i });
      else if (tipo === "TOPO" ? preco > prev.preco : preco < prev.preco) out[out.length - 1] = { tipo, preco, i };
    }
  }
  return out;
}

function averageRange(c: LessonCandle[], n = 14): number {
  const s = c.slice(-n);
  return s.reduce((a, x) => a + (x.high - x.low), 0) / (s.length || 1);
}

export function structure(c: LessonCandle[]) {
  const p = pivots(c);
  const tops = p.filter((x) => x.tipo === "TOPO").slice(-2);
  const lows = p.filter((x) => x.tipo === "FUNDO").slice(-2);
  if (tops.length < 2 || lows.length < 2) return null;
  const up = tops[1].preco > tops[0].preco && lows[1].preco > lows[0].preco;
  const down = tops[1].preco < tops[0].preco && lows[1].preco < lows[0].preco;
  const tendencia = up ? "ALTA" : down ? "BAIXA" : "LATERAL_OU_INDEFINIDA";
  // Correcao da ultima pernada a favor da tendencia (fundo->topo na alta, topo->fundo na baixa).
  let correcao: { pct: number; leitura: "TENDENCIA_FORTE" | "NEUTRA" | "FRACA" | "PERNADA_DESFEITA" } | null = null;
  if (up || down) {
    const endType = up ? "TOPO" : "FUNDO";
    let k = p.length - 1;
    while (k > 0 && p[k].tipo !== endType) k--;
    if (k > 0) {
      const start = p[k - 1].preco;
      const after = c.slice(p[k].i);
      const end = p[k].preco;
      const worst = up ? Math.min(...after.map((x) => x.low)) : Math.max(...after.map((x) => x.high));
      const leg = Math.abs(end - start);
      if (leg > 0) {
        const pct = Number(((Math.abs(end - worst) / leg) * 100).toFixed(1));
        correcao = { pct, leitura: pct <= 38.2 ? "TENDENCIA_FORTE" : pct <= 50 ? "NEUTRA" : pct <= 100 ? "FRACA" : "PERNADA_DESFEITA" };
      }
    }
  }
  return { tendencia, ultimoTopo: tops[1].preco, topoAnterior: tops[0].preco, ultimoFundo: lows[1].preco, fundoAnterior: lows[0].preco, correcao };
}

export interface Figure {
  figura: "TOPO_DUPLO" | "FUNDO_DUPLO" | "OCO" | "OCO_INVERTIDO" | "RETANGULO" | "TRIANGULO_ASCENDENTE" | "TRIANGULO_DESCENDENTE" | "TRIANGULO_SIMETRICO";
  confirmada: boolean;
  lado: "COMPRA" | "VENDA" | null;
  rompeAcima: number | null;
  rompeAbaixo: number | null;
  alvoMedido: number | null;
}

/** Figuras nos ultimos pivos. Confirmada = o ULTIMO FECHAMENTO esta alem da linha (pavio nao vale). */
export function figures(c: LessonCandle[]): Figure[] {
  const p = pivots(c);
  if (p.length < 3) return [];
  const tol = averageRange(c) * 0.5;
  const close = c[c.length - 1].close;
  const near = (a: number, b: number) => Math.abs(a - b) <= tol;
  const out: Figure[] = [];
  const reversal = (figura: Figure["figura"], lado: "COMPRA" | "VENDA", line: number, height: number, fromIdx: number) => {
    const sell = lado === "VENDA";
    const beyond = sell ? close < line : close > line;
    const target = r6(sell ? line - height : line + height);
    const hit = c.slice(fromIdx).some((x) => (sell ? x.low <= target : x.high >= target));
    if (!hit) out.push({ figura, confirmada: beyond, lado, rompeAcima: sell ? null : r6(line), rompeAbaixo: sell ? r6(line) : null, alvoMedido: target });
  };

  const [a, b, d] = p.slice(-3);
  if (a.tipo === d.tipo && near(a.preco, d.preco) && Math.abs(a.preco - b.preco) > tol * 3) {
    const top = a.tipo === "TOPO";
    const extreme = top ? Math.max(a.preco, d.preco) : Math.min(a.preco, d.preco);
    // Regra medida do video para topo/fundo duplo: 73% da altura.
    reversal(top ? "TOPO_DUPLO" : "FUNDO_DUPLO", top ? "VENDA" : "COMPRA", b.preco, Math.abs(extreme - b.preco) * 0.73, d.i);
  }

  if (p.length >= 5) {
    const [l, n1, h, n2, rs] = p.slice(-5);
    const top = l.tipo === "TOPO";
    const higher = top ? h.preco > Math.max(l.preco, rs.preco) + tol : h.preco < Math.min(l.preco, rs.preco) - tol;
    if (higher && near(l.preco, rs.preco) && near(n1.preco, n2.preco)) {
      const neck = (n1.preco + n2.preco) / 2;
      reversal(top ? "OCO" : "OCO_INVERTIDO", top ? "VENDA" : "COMPRA", neck, Math.abs(h.preco - neck), rs.i);
    }
  }

  const tops = p.filter((x) => x.tipo === "TOPO").slice(-2);
  const lows = p.filter((x) => x.tipo === "FUNDO").slice(-2);
  if (tops.length === 2 && lows.length === 2) {
    const flatTop = near(tops[0].preco, tops[1].preco);
    const flatLow = near(lows[0].preco, lows[1].preco);
    const fallingTop = tops[1].preco < tops[0].preco - tol;
    const risingLow = lows[1].preco > lows[0].preco + tol;
    const figura: Figure["figura"] | null =
      flatTop && flatLow ? "RETANGULO"
      : flatTop && risingLow ? "TRIANGULO_ASCENDENTE"
      : flatLow && fallingTop ? "TRIANGULO_DESCENDENTE"
      : fallingTop && risingLow ? "TRIANGULO_SIMETRICO"
      : null;
    const upper = tops[1].preco;
    const lower = lows[1].preco;
    const height = Math.max(tops[0].preco, tops[1].preco) - Math.min(lows[0].preco, lows[1].preco);
    if (figura && height > tol * 3) {
      const lado = close > upper ? "COMPRA" : close < lower ? "VENDA" : null;
      out.push({
        figura,
        confirmada: lado !== null,
        lado,
        rompeAcima: r6(upper),
        rompeAbaixo: r6(lower),
        alvoMedido: lado === "COMPRA" ? r6(upper + height) : lado === "VENDA" ? r6(lower - height) : null,
      });
    }
  }
  return out;
}

/** Velas do video que o detector antigo nao tem. Avalia a ultima vela fechada. */
export function extraCandlePatterns(c: LessonCandle[]): ("ENFORCADO" | "MARTELO_INVERTIDO" | "NUVEM_NEGRA" | "LINHA_PERFURANTE")[] {
  if (c.length < 7) return [];
  const cur = c[c.length - 1];
  const prev = c[c.length - 2];
  const before = prev.close - c[c.length - 7].close; // direcao antes da ultima vela
  const range = cur.high - cur.low;
  const body = Math.abs(cur.close - cur.open);
  const upper = cur.high - Math.max(cur.open, cur.close);
  const lower = Math.min(cur.open, cur.close) - cur.low;
  const out: ReturnType<typeof extraCandlePatterns> = [];
  if (range > 0 && body > 0 && body <= range * 0.35) {
    if (before > 0 && lower >= body * 2 && upper <= range * 0.15) out.push("ENFORCADO");
    if (before < 0 && upper >= body * 2 && lower <= range * 0.15) out.push("MARTELO_INVERTIDO");
  }
  const mid = (prev.open + prev.close) / 2;
  // Mercado 24h quase nao tem gap: abertura no fechamento anterior (ou alem) ja vale.
  if (before > 0 && prev.close > prev.open && cur.open >= prev.close && cur.close < mid && cur.close > prev.open) out.push("NUVEM_NEGRA");
  if (before < 0 && prev.close < prev.open && cur.open <= prev.close && cur.close > mid && cur.close < prev.open) out.push("LINHA_PERFURANTE");
  return out;
}

/**
 * 2026-12-01 (video Academia Alta Renda, pedido do Cleber): um fundo so e VALIDO se o movimento que saiu dele
 * rompeu (FECHOU acima) o topo anterior; a alta so acaba se fechar abaixo desse fundo. Espelhado na baixa.
 * Fundos menores perdidos no meio do caminho nao mudam a tendencia. `c` deve conter SO velas fechadas.
 */
export function validStructure(c: LessonCandle[]): { tendencia: "ALTA" | "BAIXA"; nivelDeInversao: number; velasDesdeValidacao: number } | null {
  let trend: "ALTA" | "BAIXA" | null = null;
  let level = 0;
  let since = 0; // vela do ultimo rompimento que validou o nivel
  let top: { price: number; i: number } | null = null;
  let bottom: { price: number; i: number } | null = null;
  for (let i = 0; i < c.length; i++) {
    // Topo/fundo so existe SWING velas depois: sem olhar o futuro.
    const j = i - SWING;
    if (j >= SWING && j >= since) {
      if (isSwing(c, j, "high") && (!top || c[j].high > top.price)) top = { price: c[j].high, i: j };
      if (isSwing(c, j, "low") && (!bottom || c[j].low < bottom.price)) bottom = { price: c[j].low, i: j };
    }
    const close = c[i].close;
    const flipDown: boolean = trend === "ALTA" && close < level;
    const flipUp: boolean = trend === "BAIXA" && close > level;
    if (flipDown || flipUp) {
      const leg = c.slice(since, i + 1);
      level = flipDown ? Math.max(...leg.map((x) => x.high)) : Math.min(...leg.map((x) => x.low));
      trend = flipDown ? "BAIXA" : "ALTA";
    } else if (trend !== "BAIXA" && top && close > top.price) {
      level = Math.min(...c.slice(top.i, i + 1).map((x) => x.low));
      trend = "ALTA";
    } else if (trend !== "ALTA" && bottom && close < bottom.price) {
      level = Math.max(...c.slice(bottom.i, i + 1).map((x) => x.high));
      trend = "BAIXA";
    } else continue;
    since = i;
    top = null;
    bottom = null;
  }
  return trend ? { tendencia: trend, nivelDeInversao: r6(level), velasDesdeValidacao: c.length - 1 - since } : null;
}

export function videoReadings(candles: LessonCandle[]) {
  const closes = candles.map((x) => x.close);
  return {
    ifr14: rsi(closes),
    estrutura: structure(candles),
    estruturaValida: validStructure(candles),
    figuras: figures(candles),
    velasExtras: extraCandlePatterns(candles),
  };
}

// ---------------------------------------------------------------------------
// 2026-12-01 (video Golden Infinity, "ICT Power of 3", pedido do Cleber): acumulacao -> manipulacao ->
// distribuicao a partir da abertura do dia (00:00 de Nova York). SO CONTEXTO, nenhuma trava.
// O video NAO define quanto dura a acumulacao: as 3 primeiras horas sao escolha nossa.
// ---------------------------------------------------------------------------

const PO3_ACCUMULATION_MS = 3 * 3600_000;

const nyParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const ms = (t: number) => (t < 1e12 ? t * 1000 : t);

export interface PowerOfThree {
  aberturaDoDia: number;
  faixaAcumulacao: { maxima: number; minima: number } | null;
  fase: "ACUMULACAO" | "ROMPIMENTO_EM_ABERTO" | "MANIPULACAO_COM_RETORNO" | "DISTRIBUICAO";
  /** Primeiro lado da faixa a ser furado no dia. */
  ladoFurado: "ACIMA" | "ABAIXO" | null;
  /** Direcao oposta ao lado furado; so existe depois do FECHAMENTO de volta na faixa. */
  ladoDoPO3: "COMPRA" | "VENDA" | null;
  /** Ponta da perna falsa: invalidacao da ideia. */
  extremoManipulacao: number | null;
  varreuDiaAnterior: boolean;
}

/** `candles` (15m ou 1H) deve conter SO velas fechadas. Null se o historico nao alcanca a abertura do dia. */
export function powerOfThree(candles: readonly LessonCandle[], now?: number): PowerOfThree | null {
  if (candles.length < 2) return null;
  const dayOf = (c: LessonCandle) => nyParts.format(ms(c.timestamp));
  const today = dayOf(candles[candles.length - 1]);
  if (now !== undefined && nyParts.format(now) !== today) return null; // dia novo ainda sem vela fechada
  let start = candles.length - 1;
  while (start > 0 && dayOf(candles[start - 1]) === today) start--;
  if (start === 0) return null; // abertura fora do historico: nao inventa
  const day = candles.slice(start);
  const prevKey = dayOf(candles[start - 1]);
  const prev = candles.slice(0, start).filter((c) => dayOf(c) === prevKey);
  const openMs = ms(day[0].timestamp);
  const range = day.filter((c) => ms(c.timestamp) - openMs < PO3_ACCUMULATION_MS);
  const after = day.slice(range.length);
  const out: PowerOfThree = {
    aberturaDoDia: day[0].open,
    faixaAcumulacao: null,
    fase: "ACUMULACAO",
    ladoFurado: null,
    ladoDoPO3: null,
    extremoManipulacao: null,
    varreuDiaAnterior: false,
  };
  const hi = Math.max(...range.map((c) => c.high));
  const lo = Math.min(...range.map((c) => c.low));
  out.faixaAcumulacao = { maxima: r6(hi), minima: r6(lo) };
  const first = after.findIndex((c) => c.high > hi || c.low < lo);
  if (first < 0) return out;
  const f = after[first];
  const up = f.high > hi && (f.low >= lo || f.close < f.open);
  out.ladoFurado = up ? "ACIMA" : "ABAIXO";
  out.fase = "ROMPIMENTO_EM_ABERTO";
  let extreme = up ? f.high : f.low;
  for (const c of after.slice(first)) {
    if (out.fase === "ROMPIMENTO_EM_ABERTO") {
      extreme = up ? Math.max(extreme, c.high) : Math.min(extreme, c.low);
      if (up ? c.close < hi : c.close > lo) {
        out.fase = "MANIPULACAO_COM_RETORNO";
        out.ladoDoPO3 = up ? "VENDA" : "COMPRA";
      }
    } else if (up ? c.high > extreme : c.low < extreme) {
      // perdeu a ponta da perna falsa: ideia invalidada, volta a ser rompimento
      extreme = up ? c.high : c.low;
      out.fase = "ROMPIMENTO_EM_ABERTO";
      out.ladoDoPO3 = null;
    }
    if (out.fase === "MANIPULACAO_COM_RETORNO" && (up ? c.close < lo : c.close > hi)) out.fase = "DISTRIBUICAO";
  }
  out.extremoManipulacao = r6(extreme);
  out.varreuDiaAnterior = prev.length > 0 && (up ? extreme > Math.max(...prev.map((c) => c.high)) : extreme < Math.min(...prev.map((c) => c.low)));
  return out;
}
