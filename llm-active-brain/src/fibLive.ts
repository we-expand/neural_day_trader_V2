import { getDeepCandles } from "./atr.js";
import { computeFibCorridor, computeFibRetracement, describeFibCorridor, type FibCorridor } from "./fibCorridor.js";
import { readMaTrigger } from "./maTrigger.js";

export interface FibLive {
  m15: FibCorridor | null;
  h1: FibCorridor | null;
  /** o corredor que manda: 1H quando o 15m esgotou os degraus (ou nao ha 15m) e o 1H esta em expansao; senao o 15m */
  principal: FibCorridor | null;
  texto: string;
  /** leitura das medias como gatilho (15m e 1H), pronta para a mesa */
  maTexto: string;
}

/** Metodo do Cleber: sempre 15m e 1H; se o 15m esgotou o 161,8% (redesenhar), vale o 1H. */
export async function getFibLive(symbol: string): Promise<FibLive | null> {
  const [c15, c1h] = await Promise.all([getDeepCandles(symbol, "15m"), getDeepCandles(symbol, "1H")]);
  if (!c15 && !c1h) return null;
  const m15 = c15 ? computeFibCorridor(c15, { tf: "15m", window: 96 }) : null;
  // 14/10 (Cleber): o 1H precisa enxergar a perna MACRO (o topo de ~uma semana atras), senao, quando o 15m esgota, o 1H
  // tambem vem esgotado ("degraus esgotados: redesenhar em tempo maior") e o modo expansao nunca ativa. Janela de 72 -> 200.
  const h1Window = Math.max(72, Math.floor(Number(process.env.MT5_FIB_1H_WINDOW ?? 200)) || 200);
  const h1 = c1h ? computeFibCorridor(c1h, { tf: "1H", window: h1Window }) : null;
  const principal = (m15 && !m15.redesenhar ? m15 : null) ?? (h1 && h1.emExpansao ? h1 : null) ?? m15 ?? h1;
  const texto = `${describeFibCorridor(m15)} | ${describeFibCorridor(h1)}`;
  const maTexto = [readMaTrigger(c15, "15m"), readMaTrigger(c1h, "1H")].filter((x) => x).map((x) => x!.texto).join("\n");
  return { m15, h1, principal, texto, maTexto };
}

/**
 * 🆕 2026-12-04 (Cleber, opcao A): preco em cima de um DEGRAU de Fibonacci (15m ou 1H) = zona de exaustao. Ali a venda/compra
 * a favor da perna pode realizar (ver close_position) e a REVERSAO contra a perna fica liberada SE vier padrao de candle.
 * Nivel = qualquer degrau (61,8/100/161,8%) da expansao; zona = MT5_FIB_STEP_ZONE_PCT (default 0,15%) do preco.
 * Sem validacao estatistica (backtest de 14-15/10: Fibonacci sem vantagem sobre o acaso) -- e leitura do Cleber.
 */
export interface FibStepHit {
  tf: string;
  ratio: number;
  price: number;
  distanciaPct: number;
  /** direcao da perna que chegou no degrau (BAIXA = a queda chegou num degrau de baixo) */
  pernaDirecao: "BAIXA" | "ALTA";
  /** lado que vinha a favor da perna (o que realiza aqui) */
  ladoQueRealiza: "SHORT" | "LONG";
  /** lado da reversao possivel (so com padrao de candle) */
  ladoDaReversao: "LONG" | "SHORT";
}

export async function getFibStepHit(symbol: string): Promise<FibStepHit | null> {
  const fib = await getFibLive(symbol);
  if (!fib) return null;
  const candles = (await getDeepCandles(symbol, "15m")) ?? (await getDeepCandles(symbol, "1H"));
  const price = candles?.[candles.length - 1]?.close;
  if (!price || !Number.isFinite(price)) return null;
  const zone = Number(process.env.MT5_FIB_STEP_ZONE_PCT ?? 0.15);
  let best: FibStepHit | null = null;
  for (const c of [fib.m15, fib.h1]) {
    if (!c || !c.emExpansao) continue;
    for (const d of c.degraus) {
      const dist = (Math.abs(price - d.price) / price) * 100;
      if (dist > zone) continue;
      if (best && best.distanciaPct <= dist) continue;
      const baixa = c.direcao === "BAIXA";
      best = { tf: c.tf, ratio: d.ratio, price: d.price, distanciaPct: Number(dist.toFixed(3)), pernaDirecao: c.direcao,
        ladoQueRealiza: baixa ? "SHORT" : "LONG", ladoDaReversao: baixa ? "LONG" : "SHORT" };
    }
  }
  return best;
}

/**
 * 🔍 2026-12-04 (Cleber: "tem que observar tendencia no micro... na lupa"): no degrau, a tendencia do 1m decide entre
 * VIRAR e ROMPER. Le as ultimas 20 velas de 1m: lado da media de 9, inclinacao dela e estrutura (topos/fundos).
 */
export async function getMicroTrend(symbol: string): Promise<{ direcao: "ALTA" | "BAIXA" | "LATERAL"; detalhe: string } | null> {
  const c = await getDeepCandles(symbol, "1m", 60);
  if (!c || c.length < 25) return null;
  const closes = c.map((x) => x.close);
  const k = 2 / 10;
  const ema: number[] = [];
  closes.forEach((v, i) => ema.push(i === 0 ? v : v * k + ema[i - 1] * (1 - k)));
  const n = closes.length;
  const slope = ((ema[n - 1] - ema[n - 6]) / ema[n - 6]) * 100;
  const last = c.slice(-20);
  const half = (a: typeof last) => ({ hi: Math.max(...a.map((x) => x.high)), lo: Math.min(...a.map((x) => x.low)) });
  const a = half(last.slice(0, 10)), b = half(last.slice(10));
  const acima = closes.slice(-5).filter((v, i) => v > ema[n - 5 + i]).length;
  const alta = b.lo > a.lo && b.hi >= a.hi, baixa = b.hi < a.hi && b.lo <= a.lo;
  const pts = (alta ? 1 : baixa ? -1 : 0) + (slope > 0.01 ? 1 : slope < -0.01 ? -1 : 0) + (acima >= 4 ? 1 : acima <= 1 ? -1 : 0);
  const direcao = pts >= 2 ? "ALTA" : pts <= -2 ? "BAIXA" : "LATERAL";
  const detalhe = `1m: ${alta ? "fundos e topos subindo" : baixa ? "topos e fundos caindo" : "estrutura sem direcao"}, media 9 ${slope >= 0 ? "subindo" : "caindo"} (${slope.toFixed(3)}%), ${acima}/5 ultimos fechamentos acima dela`;
  return { direcao, detalhe };
}

function describeStepHit(h: FibStepHit | null, micro: Awaited<ReturnType<typeof getMicroTrend>> = null) {
  if (!h) return null;
  const virando = micro && micro.direcao !== "LATERAL" && micro.direcao === (h.ladoDaReversao === "LONG" ? "ALTA" : "BAIXA");
  const seguindo = micro && micro.direcao !== "LATERAL" && !virando;
  return {
    ...h,
    lupa: micro ? { ...micro, sinal: virando ? "MICRO_VIRANDO (favorece SEGURA E VIRA)" : seguindo ? "MICRO A FAVOR DA PERNA (favorece ROMPE)" : "MICRO LATERAL (ainda indeciso, espere)" } : null,
    leitura:
      `PRECO EM CIMA DO DEGRAU ${(h.ratio * 100).toFixed(1)}% do ${h.tf} (${h.price.toFixed(4)}, a ${h.distanciaPct}%). Dois caminhos, decida pela VELA FECHADA: ` +
      `(a) SEGURA E VIRA = padrao de candle de reversao no degrau -> posicao ${h.ladoQueRealiza} realiza (close_position liberado so aqui) e ${h.ladoDaReversao} de REVERSAO fica liberado contra a 1H ` +
      `(setupType="REVERSAO" + padrao: ${h.ladoDaReversao === "LONG" ? "martelo, engolfo de alta, harami de alta, estrela da manha" : "estrela cadente, engolfo de baixa, harami de baixa, estrela da noite"}); ` +
      `(b) ROMPE = vela fecha alem do degrau -> a perna continua, segure ${h.ladoQueRealiza} (alvo no degrau seguinte). Preco so encostando: nao abra nada, espere a vela. Use a LUPA (tendencia do 1m) pra decidir: micro virando contra a perna = (a); micro seguindo a perna = (b); micro lateral = espere.`,
  };
}

/** Estado do Fibonacci pra LLM ler SEMPRE (get_mt5_quote): EXPANSAO (a favor da perna rompida), RETRACAO (devolvendo a perna) ou SEM_ESTRUTURA. */
export async function getFibState(symbol: string): Promise<Record<string, unknown>> {
  const fib = await getFibLive(symbol);
  if (!fib) return { estado: "SEM_DADO", leitura: "sem candles reais para desenhar o Fibonacci agora" };
  const p = fib.principal;
  if (p && p.emExpansao) {
    const baixa = p.direcao === "BAIXA";
    return {
      estado: baixa ? "EXPANSAO_DE_BAIXA" : "EXPANSAO_DE_ALTA",
      tf: p.tf,
      ladoAFavor: baixa ? "SHORT" : "LONG",
      zeroDoCorredor: p.pontoB,
      invalidacao: `preco voltar a tocar ${p.pontoB.toFixed(2)} (o 0 do corredor)`,
      proximoDegrau: p.proximoDegrau ? { ratio: p.proximoDegrau.ratio, price: p.proximoDegrau.price, distanciaPct: Number(p.distanciaProximoPct!.toFixed(3)) } : null,
      degraus: p.degraus.map((d) => ({ ratio: d.ratio, price: d.price, rompido: d.rompido })),
      redesenhar: p.redesenhar,
      reteste: p.reteste,
      degrauAtingido: describeStepHit(await getFibStepHit(symbol).catch(() => null), await getMicroTrend(symbol).catch(() => null)),
      leitura:
        `EXPANSAO DE ${p.direcao} no ${p.tf}. Aqui o Estocastico fica colado no extremo e o MACD nao da cruzamento limpo: NAO espere cruzamento nem MACD pra entrar a favor (${baixa ? "SHORT" : "LONG"}). ` +
        `A entrada a favor E o sinal, MAS so depois do ciclo do rompimento: fechar alem do nivel, voltar a testa-lo e RESISTIR (estado do reteste agora: ${p.reteste}). O alvo vai no proximo degrau e a invalidacao e o preco voltar ao 0. ${describeFibCorridor(p)}`,
    };
  }
  for (const [tf, candles] of [["15m", await getDeepCandles(symbol, "15m")], ["1H", await getDeepCandles(symbol, "1H")]] as const) {
    if (!candles) continue;
    const r = computeFibRetracement(candles, { tf, window: tf === "15m" ? 96 : 200 });
    if (r) {
      const repique = r.pernaDirecao === "BAIXA";
      return {
        estado: repique ? "RETRACAO_DE_BAIXA_REPIQUE" : "RETRACAO_DE_ALTA_RECUO",
        tf,
        pernaDirecao: r.pernaDirecao,
        retraidoPct: Number((r.retraidoPct * 100).toFixed(1)),
        niveis: r.niveis.map((n) => ({ ratio: n.ratio, price: Number(n.price.toFixed(4)), alcancado: n.alcancado })),
        leitura:
          `RETRACAO no ${tf}: o preco devolveu ${(r.retraidoPct * 100).toFixed(0)}% da perna de ${r.pernaDirecao} (${r.pontoA.toFixed(2)} -> ${r.pontoB.toFixed(2)}). ` +
          `NAO e expansao: aqui valem os criterios normais (estocastico, MACD, candle). O repique/recuo so vira entrada contra a perna com confirmacao; ` +
          `entrada a favor da perna fica pra quando a retracao parar em 50-61,8% ou o 0 for rompido de novo.`,
      };
    }
  }
  return { estado: "SEM_ESTRUTURA", leitura: "sem perna clara de Fibonacci nos tempos de 15m/1H: tratar como mercado tradicional (criterios normais)." };
}
