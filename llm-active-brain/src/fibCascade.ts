/**
 * Cascata de Fibonacci (metodo do Cleber, 10/12): "Fibonacci por Fibonacci pequenininho dentro de um macro".
 *
 * Num rompimento de fundo importante (ex.: 4H), desenha-se o Fibonacci macro (topo -> fundo rompido). Depois
 * acompanha-se tempo grafico por tempo grafico: no tempo menor, o rompimento do pivo gera um Fibonacci FILHO,
 * menor, aninhado no macro. Quando o filho esgota os 161,8%, a perna seguinte vira a folha. A IA segue a FOLHA,
 * degrau por degrau; o macro so da o teto.
 *
 * Funcao PURA, sem rede. Velas em ordem cronologica; cada nivel traz as suas velas (tf do nivel).
 * Nao prevê nada: e um mapa de niveis aninhados calculado a partir das velas reais.
 */
import { computeFibCorridor, type FibCandle, type FibCorridor } from "./fibCorridor.js";

export interface CascadeLevel {
  tf: string;
  candles: FibCandle[] | null;
  /** janela do macro (ignorada nos filhos, que usam o trecho apos o rompimento do pai) */
  window: number;
}

export interface FibCascade {
  /** do macro (mais alto) ao filho mais fundo; cada um aninhado no anterior */
  cadeia: FibCorridor[];
  /** o corredor mais fundo da cadeia: e ele que manda na entrada e no alvo (proximo degrau) */
  folha: FibCorridor;
  /** quantas vezes a folha foi redesenhada (esgotou os 161,8% e a perna seguinte virou a folha) */
  redesenhos: number;
}

const MIN_CANDLES_FILHO = 20;
const MAX_REDESENHOS = 3;

/** Timestamp do ultimo fechamento do TF do pai que esta do lado de FORA da expansao (ja voltou para o lado do 0). A cascata do filho comeca ali. */
function inicioDoFilho(pai: FibCorridor, velasDoPai: FibCandle[]): number {
  const baixa = pai.direcao === "BAIXA";
  for (let i = velasDoPai.length - 1; i >= 0; i--) {
    const foraDaExpansao = baixa ? velasDoPai[i].close >= pai.pontoB : velasDoPai[i].close <= pai.pontoB;
    if (foraDaExpansao) return velasDoPai[i].timestamp;
  }
  return velasDoPai.length ? velasDoPai[0].timestamp : 0;
}

/** Timestamp da vela que tocou o 0 do corredor (o pivo que foi esgotado), para reancorar a perna seguinte. */
function timestampDoPivo(corredor: FibCorridor, velas: FibCandle[]): number | null {
  const baixa = corredor.direcao === "BAIXA";
  for (let i = velas.length - 1; i >= 0; i--) {
    const v = baixa ? velas[i].low : velas[i].high;
    if (v === corredor.pontoB) return velas[i].timestamp;
  }
  return null;
}

/** Um filho e valido se for da MESMA direcao do pai, estiver em expansao, for menor que o pai e o topo dele nao passar do topo do pai. */
function filhoAninhado(filho: FibCorridor, pai: FibCorridor): boolean {
  if (filho.direcao !== pai.direcao || !filho.emExpansao) return false;
  if (!(filho.perna < pai.perna)) return false;
  return pai.direcao === "BAIXA" ? filho.pontoA <= pai.pontoA : filho.pontoA >= pai.pontoA;
}

/**
 * Monta a cadeia. Macro = o TF mais alto que esta em expansao e NAO esgotou os degraus (se nenhum, o mais alto em
 * expansao). Para cada TF abaixo: filho calculado no trecho de velas apos o rompimento do pai, so na direcao do macro.
 * Se o filho esgota os 161,8%, reancora a perna no pivo rompido (ate MAX_REDESENHOS vezes). Sem filho aninhado no TF,
 * ele e pulado e o proximo TF menor tenta aninhar no mesmo pai.
 */
export function computeFibCascade(niveis: CascadeLevel[]): FibCascade | null {
  let idxMacro = niveis.findIndex((n) => {
    if (!n.candles) return false;
    const c = computeFibCorridor(n.candles, { tf: n.tf, window: n.window });
    return !!c && c.emExpansao && !c.redesenhar;
  });
  if (idxMacro < 0) {
    idxMacro = niveis.findIndex((n) => {
      if (!n.candles) return false;
      const c = computeFibCorridor(n.candles, { tf: n.tf, window: n.window });
      return !!c && c.emExpansao;
    });
  }
  if (idxMacro < 0) return null;
  const macroNivel = niveis[idxMacro];
  const macro = computeFibCorridor(macroNivel.candles!, { tf: macroNivel.tf, window: macroNivel.window })!;

  const cadeia: FibCorridor[] = [macro];
  let pai = macro;
  let velasDoPai = macroNivel.candles!;
  let redesenhos = 0;

  for (let k = idxMacro + 1; k < niveis.length; k++) {
    const nivel = niveis[k];
    if (!nivel.candles) continue;
    const t0 = inicioDoFilho(pai, velasDoPai);
    let seg = nivel.candles.filter((v) => v.timestamp >= t0);
    if (seg.length < MIN_CANDLES_FILHO) continue;

    let filho = computeFibCorridor(seg, { tf: nivel.tf, window: seg.length, soDirecao: pai.direcao });
    if (!filho || !filhoAninhado(filho, pai)) continue;

    let redesenhosLocais = 0;
    while (filho.redesenhar && redesenhosLocais < MAX_REDESENHOS) {
      const tPivo = timestampDoPivo(filho, seg);
      if (tPivo == null) break;
      const seg2 = seg.filter((v) => v.timestamp >= tPivo);
      if (seg2.length < MIN_CANDLES_FILHO) break;
      const novo = computeFibCorridor(seg2, { tf: nivel.tf, window: seg2.length, soDirecao: pai.direcao });
      if (!novo || !novo.emExpansao) break;
      seg = seg2;
      filho = novo;
      redesenhosLocais++;
    }
    redesenhos += redesenhosLocais;
    cadeia.push(filho);
    pai = filho;
    velasDoPai = nivel.candles;
  }

  return { cadeia, folha: cadeia[cadeia.length - 1], redesenhos };
}

/** Texto curto para a mesa e para a IA (so fatos calculados). */
export function describeFibCascade(c: FibCascade | null): string {
  if (!c) return "sem cascata de Fibonacci (nenhum rompimento de topo/fundo em expansão nos tempos lidos)";
  const elos = c.cadeia.map((f) => `${f.tf} ${f.direcao} (0 em ${f.pontoB.toFixed(2)})`).join(" → ");
  const f = c.folha;
  const prox = f.proximoDegrau
    ? `folha ${f.tf}: próximo degrau ${(f.proximoDegrau.ratio * 100).toFixed(1)}% em ${f.proximoDegrau.price.toFixed(2)} (a ${f.distanciaProximoPct!.toFixed(2)}%)`
    : `folha ${f.tf}: degraus esgotados`;
  return `Cascata: ${elos}. ${prox}. Redesenhos da folha: ${c.redesenhos}.`;
}
