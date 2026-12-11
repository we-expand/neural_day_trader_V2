/**
 * Entrada em ROMPIMENTO (regra do Cleber, 10/12): "rompeu, fechou abaixo da linha do rompimento, vai ter um repique.
 * Terminou o repique, é hora de entrar." E: "se não der repique, é hora de entrar também."
 *
 * Máquina de estados sobre as velas de 5 minutos (o instante do rompimento se vê no 5m), contra a linha do 0 da folha:
 *   AGUARDANDO       ainda não houve fechamento além da linha (no lado do rompimento).
 *   ROMPEU           fechou além da linha; ainda não há repique formado nem sinal de entrada.
 *   REPIQUE          o preço voltou em direção à linha (repique contra o rompimento) e ainda não terminou.
 *   ENTRADA_LIBERADA (a) o repique terminou: depois do pico do repique, a vela voltou a fechar no sentido do rompimento
 *                    e continua além da linha; ou (b) sem repique: segue fazendo extremo novo além da linha.
 *   FALHOU           fechou de volta do lado de cá da linha (o rompimento não sustentou): não entra.
 *
 * Função pura, sem rede. Velas em ordem cronológica. Só mede o que as velas mostram.
 * Definição operacional nossa do "sem repique": nenhuma vela depois da que rompeu tocou de volta a faixa contra o rompimento
 * (máxima, para baixa, acima do fechamento da vela que rompeu, sem passar de metade do caminho até ela).
 */
import type { FibCandle } from "./fibCorridor.js";

export type EstadoRompimento = "AGUARDANDO" | "ROMPEU" | "REPIQUE" | "ENTRADA_LIBERADA" | "FALHOU";

export interface EntradaRompimento {
  estado: EstadoRompimento;
  direcao: "BAIXA" | "ALTA";
  /** lado da entrada quando liberada (BAIXA = SHORT, ALTA = LONG) */
  lado: "SHORT" | "LONG" | null;
  linha: number;
  /** extremo do repique (contra o rompimento) quando houve repique */
  picoRepique: number | null;
  /** fechamento da última vela (referência de preço) */
  precoAtual: number;
  leitura: string;
}

const MIN_VELAS = 10;

export function computeEntradaRompimento(velas: FibCandle[], linha: number, direcao: "BAIXA" | "ALTA"): EntradaRompimento | null {
  if (!velas || velas.length < MIN_VELAS || !Number.isFinite(linha)) return null;
  const baixa = direcao === "BAIXA";
  const alem = (close: number) => (baixa ? close < linha : close > linha);
  const ultima = velas[velas.length - 1];
  const penultima = velas[velas.length - 2];
  const precoAtual = ultima.close;
  const lado = (baixa ? "SHORT" : "LONG") as "SHORT" | "LONG";
  const base = { direcao, lado, linha, precoAtual };
  const f = (x: number) => x.toFixed(2);

  // Último fechamento além da linha. Sem nenhum: ainda não rompeu.
  let ultimoAlem = -1;
  for (let i = velas.length - 1; i >= 0; i--) if (alem(velas[i].close)) { ultimoAlem = i; break; }
  if (ultimoAlem < 0) {
    return { ...base, estado: "AGUARDANDO", picoRepique: null, leitura: `aguardando fechamento além da linha ${f(linha)} no 5m` };
  }
  // Fechou de volta do lado de cá no último candle: o rompimento falhou.
  if (!alem(precoAtual)) {
    return { ...base, estado: "FALHOU", picoRepique: null, leitura: `fechou de volta do lado de cá da linha ${f(linha)}: o rompimento não sustentou; não entra` };
  }
  // Início do rompimento atual: primeiro fechamento além da linha depois do último fechamento do lado de cá.
  let inicio = ultimoAlem;
  while (inicio > 0 && alem(velas[inicio - 1].close)) inicio--;
  const apos = velas.slice(inicio); // apos[0] = a vela que rompeu (primeiro fechamento além)
  const quebra = apos[0];
  const seguintes = apos.slice(1);

  if (seguintes.length === 0) {
    return { ...base, estado: "ROMPEU", picoRepique: null, leitura: `rompeu a linha ${f(linha)} no 5m; aguardando o repique` };
  }

  // Repique: máxima (baixa) / mínima (alta) das velas seguintes que voltou para dentro da faixa da vela que rompeu.
  // Mede o extremo contra o rompimento a partir do melhor ponto de contra-movimento depois da quebra.
  const extremoAFavor = baixa ? Math.min(...seguintes.map((v) => v.low)) : Math.max(...seguintes.map((v) => v.high));
  let pico = baixa ? -Infinity : Infinity;
  let idxPico = -1;
  seguintes.forEach((v, i) => {
    const x = baixa ? v.high : v.low;
    if (baixa ? x > pico : x < pico) { pico = x; idxPico = i; }
  });
  const alturaRepique = baixa ? pico - extremoAFavor : extremoAFavor - pico;
  const houveRepique = alturaRepique > 0 && (baixa ? pico > quebra.close : pico < quebra.close);

  if (!houveRepique) {
    // Sem repique: entra no extremo novo (mínima nova para baixa), com fechamento além da linha.
    const anteriores = seguintes.slice(0, -1);
    const extremoAnterior = anteriores.length ? (baixa ? Math.min(...anteriores.map((v) => v.low)) : Math.max(...anteriores.map((v) => v.high))) : quebra.close;
    const extremoNovo = baixa ? ultima.low < extremoAnterior : ultima.high > extremoAnterior;
    if (extremoNovo) {
      return {
        ...base,
        estado: "ENTRADA_LIBERADA",
        picoRepique: null,
        leitura: `rompeu a linha ${f(linha)} e NÃO deu repique: o 5m segue ${baixa ? "fazendo mínima nova" : "fazendo máxima nova"} além da linha. Entrada ${lado} liberada (sem repique)`,
      };
    }
    return { ...base, estado: "ROMPEU", picoRepique: null, leitura: `rompeu a linha ${f(linha)} sem repique ainda; aguardando novo extremo no sentido do rompimento` };
  }

  // Repique formado. Se o pico foi na última vela, ainda está em curso.
  if (idxPico >= seguintes.length - 1) {
    return { ...base, estado: "REPIQUE", picoRepique: pico, leitura: `repicou até ${f(pico)} após o rompimento da linha ${f(linha)}; repique ainda em curso: não entra ainda` };
  }
  // Repique terminou se a última vela já virou no sentido do rompimento e segue além da linha.
  const virou = baixa ? ultima.close < penultima.close : ultima.close > penultima.close;
  if (virou) {
    return {
      ...base,
      estado: "ENTRADA_LIBERADA",
      picoRepique: pico,
      leitura: `rompeu a linha ${f(linha)}, repicou até ${f(pico)} e o repique terminou: o 5m voltou a fechar ${baixa ? "abaixo" : "acima"} no sentido do rompimento. Entrada ${lado} liberada`,
    };
  }
  return { ...base, estado: "REPIQUE", picoRepique: pico, leitura: `repicou até ${f(pico)}; aguardando o repique terminar (5m voltar a fechar no sentido do rompimento)` };
}

/**
 * Fundinho (microfundo) do 5m: o fundo local mais recente, com 2 velas de cada lado mais altas (baixa) ou mais baixas (alta).
 * Ignora as 2 ultimas velas, que ainda nao confirmaram o pivo. Devolve o preco do pivo ou null.
 */
export function acharFundinho(velas: FibCandle[], direcao: "BAIXA" | "ALTA"): number | null {
  const baixa = direcao === "BAIXA";
  for (let i = velas.length - 3; i >= 2; i--) {
    const v = velas[i];
    const ref = baixa ? v.low : v.high;
    const vizinhos = [velas[i - 2], velas[i - 1], velas[i + 1], velas[i + 2]];
    const eh = vizinhos.every((x) => (baixa ? ref < x.low : ref > x.high));
    if (eh) return ref;
  }
  return null;
}
