/**
 * Entrada CONTRA o 1H por exaustao (condicao definida pelo Cleber, 10/12):
 *  - a direcao do mercado e a do 4H (macro). Os outros tempos sao "fracao".
 *  - entrada contra o 1H so se: (a) NAO for contra o 4H; (b) o estocastico de TODOS os tempos 5m, 15m, 30m, 1H e 4H
 *    estiver esticado no sentido oposto ao da entrada (LONG: %K <= 20; SHORT: %K >= 80), sem nenhum tempo em zona oposta;
 *    (c) o MACD do 5m ja formar escadinha para o lado da entrada (2 degraus seguidos ou mais).
 *    (Cleber, 10/12: o MACD do 4H nao bloqueia; so o estocastico do 4H conta.)
 *  - o stop nao e calculado aqui: a regra manda ficar perto da media de 9 (ver atribuicao no open_position).
 *
 * Funcao pura, sem rede: recebe as leituras de dança dos tempos (getDanceReadings).
 */
import type { DanceReadings, DanceReading } from "./timeframeDance.js";

export const TFS_EXAUSTAO = ["5m", "15m", "30m", "1H", "4H"] as const;
export const DEGRAUS_GATILHO_5M = 2;

export interface ExaustaoResultado {
  /** a entrada e contra o 1H? (se nao for, a regra nao se aplica e o resultado e ok) */
  contra1h: boolean;
  ok: boolean;
  motivo: string;
}

const zonaOposta = (side: "LONG" | "SHORT", k: number) => (side === "LONG" ? k >= 80 : k <= 20);
const zonaExausta = (side: "LONG" | "SHORT", k: number) => (side === "LONG" ? k <= 20 : k >= 80);

export function avaliarExaustaoContra1h(r: DanceReadings, side: "LONG" | "SHORT"): ExaustaoResultado {
  const h1 = r["1H"] as DanceReading | null | undefined;
  const h4 = r["4H"] as DanceReading | null | undefined;
  const m5 = r["5m"] as DanceReading | null | undefined;
  if (!h1 || !h4 || !m5) return { contra1h: false, ok: false, motivo: "sem leitura de 1H, 4H ou 5m: nao da para avaliar a exaustao" };

  // Mercado de 1H: MACD sobe = ALTA; cai = BAIXA. A entrada e contra o 1H se for no sentido oposto.
  const lado1h = h1.macd === "SUBINDO" ? "LONG" : "SHORT";
  const contra1h = lado1h !== side;
  if (!contra1h) return { contra1h: false, ok: true, motivo: "entrada a favor do 1H: regra de exaustao nao se aplica" };

  // (a) 4H: o estocastico do 4H precisa estar exausto a favor da entrada (condicao (b) abaixo). O MACD do 4H nao bloqueia
  // (Cleber, 10/12: "estocastico do 4H basta").

  // (b) exaustao em TODOS os tempos, sem conflito
  const falhas: string[] = [];
  for (const tf of TFS_EXAUSTAO) {
    const leit = r[tf] as DanceReading | null | undefined;
    if (!leit) { falhas.push(`${tf} sem leitura`); continue; }
    if (zonaOposta(side, leit.k)) falhas.push(`${tf} em zona oposta (%K ${leit.k.toFixed(1)})`);
    else if (!zonaExausta(side, leit.k)) falhas.push(`${tf} sem exaustao (%K ${leit.k.toFixed(1)})`);
  }
  if (falhas.length) return { contra1h, ok: false, motivo: `exaustao nao fechou em todos os tempos: ${falhas.join("; ")}` };

  // (c) gatilho: escadinha do MACD 5m para o lado da entrada
  const esc5m = m5.macd === (side === "LONG" ? "SUBINDO" : "CAINDO") && m5.degraus >= DEGRAUS_GATILHO_5M;
  if (!esc5m) return { contra1h, ok: false, motivo: `MACD 5m ainda nao formou escadinha para ${side === "LONG" ? "cima" : "baixo"} (${m5.macd}, ${m5.degraus} degrau(s); precisa de ${DEGRAUS_GATILHO_5M})` };

  // (d) o 5m tem que estar permitindo a entrada: estocastico do 5m virado para o lado da entrada (dir)
  const permite5m = m5.dir === (side === "LONG" ? "SUBINDO" : "CAINDO");
  if (!permite5m) return { contra1h, ok: false, motivo: `o 5m ainda nao permite ${side === "LONG" ? "compra" : "venda"}: estocastico 5m ${m5.dir}` };

  return { contra1h, ok: true, motivo: `exaustao em todos os tempos (5m a 4H), escadinha do MACD 5m e 5m permitindo ${side}; entrada contra o 1H liberada, stop na media de 9` };
}
