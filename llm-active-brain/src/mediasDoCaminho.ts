/**
 * Leitura das MEDIAS por tempo grafico (pedido do Cleber, 10/12): antes de entrar ou segurar, a IA precisa saber se as medias
 * (EMA9, SMA20, SMA200) do 5m, 15m e 1H ficam no caminho do preco: se serao rompidas ou seguram o movimento, e se o preco
 * ainda tem espaco de volta ou bate numa media e devolve. Funcao de FATO: distancia e lado de cada media. Sem rede fora do
 * fetch de velas real (fetchRecentCandles via getMovingAverageDistance). Nunca fabrica media: tempo sem dado real fica de fora.
 */
import { getMovingAverageDistance, type SupportedTimeframe } from "./atr.js";

export interface MediaNivel {
  nome: "EMA9" | "SMA20" | "SMA200";
  preco: number;
  /** distancia em % a partir do preco atual (positiva = acima do preco) */
  distPct: number;
  lado: "ACIMA" | "ABAIXO";
}

export interface MediasTempo {
  tf: string;
  niveis: MediaNivel[];
}

export interface MediasDoCaminho {
  variacaoDoDiaPct: number | null;
  tempos: MediasTempo[];
  leitura: string;
}

const TFS: SupportedTimeframe[] = ["5m", "15m", "1H"];

export async function lerMediasDoCaminho(symbol: string, preco: number, variacaoDoDiaPct: number | null): Promise<MediasDoCaminho> {
  const tempos: MediasTempo[] = [];
  for (const tf of TFS) {
    const m = await getMovingAverageDistance(symbol, tf).catch(() => null);
    if (!m) continue;
    const niveis: MediaNivel[] = [];
    const add = (nome: MediaNivel["nome"], valor: number | null | undefined) => {
      if (valor == null || !Number.isFinite(valor) || !(valor > 0)) return;
      niveis.push({ nome, preco: Number(valor.toFixed(4)), distPct: Number((((valor - preco) / preco) * 100).toFixed(3)), lado: valor > preco ? "ACIMA" : "ABAIXO" });
    };
    add("EMA9", m.ema9);
    add("SMA20", m.sma20);
    add("SMA200", m.sma200);
    niveis.sort((a, b) => Math.abs(a.distPct) - Math.abs(b.distPct));
    if (niveis.length) tempos.push({ tf, niveis });
  }
  const dia = variacaoDoDiaPct != null ? `Variação do dia ${variacaoDoDiaPct.toFixed(2)}%.` : "";
  const leitura = tempos.length
    ? `${dia} Médias por tempo, da mais próxima para a mais longe. Uma média ACIMA do preço, no caminho de uma compra, é resistência a vencer; ABAIXO, num short, é a mesma coisa do outro lado. Quem decide se rompe, segura ou devolve é o fechamento do 5m em relação a ela.`
    : `${dia} Sem médias reais nos tempos lidos.`;
  return { variacaoDoDiaPct, tempos, leitura };
}
