/**
 * 2026-12-29 (aprovado pelo Cleber): ordem real que o motor nao enxergava.
 *
 * Se a resposta da corretora se perde (timeout, HTTP 5xx) ou o banco falha depois da ordem, a posicao podia existir na
 * conta sem linha em ai_trades: sem vigia, sem saida pelo motor. Aqui ficam as regras, sem rede, para dar para testar:
 *  1. cada ordem da IA leva uma etiqueta unica no comentario; sem resposta clara, procura a etiqueta na conta;
 *  2. um vigia adota a posicao da IA que ficou sem registro.
 * So vale para comentario com o prefixo da IA: posicao manual do Cleber nunca e adotada nem tocada.
 */
export const LIVE_ORDER_PREFIX = "NDT LLM Brain";

export interface BrokerPositionLike {
  id: string;
  symbol: string;
  type: string;
  volume: number;
  openPrice: number;
  stopLoss: number;
  takeProfit: number;
  comment?: string;
}

/** Comentario unico por ordem. Ate 26 caracteres (limite do MetaTrader via MetaAPI). */
export function buildOrderTag(side: "LONG" | "SHORT", now = Date.now(), rand = Math.random()): string {
  const suffix = `${now.toString(36).slice(-4)}${Math.floor(rand * 1296).toString(36).padStart(2, "0")}`;
  return `${LIVE_ORDER_PREFIX} ${side} ${suffix}`;
}

export function isAiOrderComment(comment: string | undefined | null): boolean {
  return typeof comment === "string" && comment.startsWith(LIVE_ORDER_PREFIX);
}

export type RecoveryResult<T> = { status: "found"; position: T } | { status: "absent" } | { status: "unknown" };

/**
 * Procura a posicao algumas vezes. "absent" so quando a ULTIMA leitura funcionou e ela nao estava la;
 * se a ultima leitura falhou, o estado e "unknown" (quem chama trata como risco).
 */
export async function findPositionWithRetry<T extends BrokerPositionLike>(
  read: () => Promise<T[]>,
  match: (p: T) => boolean,
  delaysMs: number[],
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<RecoveryResult<T>> {
  let lastReadOk = false;
  for (const delay of delaysMs) {
    if (delay > 0) await sleep(delay);
    try {
      const position = (await read()).find(match);
      if (position) return { status: "found", position };
      lastReadOk = true;
    } catch {
      lastReadOk = false;
    }
  }
  return { status: lastReadOk ? "absent" : "unknown" };
}

/** Espera antes de adotar: da tempo de a propria abertura gravar o trade, sem duplicar. */
export const ORPHAN_GRACE_MS = 60_000;

/** Posicoes da IA na corretora, sem linha no banco ha mais de ORPHAN_GRACE_MS. Atualiza `firstSeen`. */
export function selectOrphans<T extends BrokerPositionLike>(
  real: T[],
  knownBrokerIds: ReadonlySet<string>,
  firstSeen: Map<string, number>,
  now = Date.now(),
): T[] {
  const candidates = real.filter((p) => isAiOrderComment(p.comment) && !knownBrokerIds.has(p.id));
  const ids = new Set(candidates.map((p) => p.id));
  for (const id of firstSeen.keys()) if (!ids.has(id)) firstSeen.delete(id);
  return candidates.filter((p) => {
    const seen = firstSeen.get(p.id);
    if (seen === undefined) {
      firstSeen.set(p.id, now);
      return false;
    }
    return now - seen >= ORPHAN_GRACE_MS;
  });
}
