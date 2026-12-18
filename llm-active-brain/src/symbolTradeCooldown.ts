// 2026-12-17: quando a corretora recusa a ordem com TRADE_RETCODE_TRADE_DISABLED
// (10017), o motor ficava tentando o MESMO simbolo a cada ciclo, com a mesma
// recusa. Aqui guardamos o simbolo em pausa por um tempo curto, so pra ordens
// reais. Nao muda sizing, travas de julgamento nem saidas (stop/alvo/fechamento).
// Rollback: remover as chamadas em tools.ts (open_position, ramo LIVE).

const COOLDOWN_MS = Number(process.env.MT5_TRADE_DISABLED_COOLDOWN_MS ?? 15 * 60 * 1000);

const disabledUntil = new Map<string, number>();

export function isTradeDisabledError(message: string | undefined | null): boolean {
  if (!message) return false;
  return /TRADE_RETCODE_TRADE_DISABLED|Trade is disabled|retcode\s*10017/i.test(message);
}

export function markSymbolTradeDisabled(symbol: string, now = Date.now()): number {
  const until = now + COOLDOWN_MS;
  disabledUntil.set(symbol, until);
  return until;
}

/** Retorna os ms que faltam para o simbolo sair da pausa, ou 0 se pode tentar. */
export function symbolTradeDisabledRemainingMs(symbol: string, now = Date.now()): number {
  const until = disabledUntil.get(symbol);
  if (!until) return 0;
  if (now >= until) {
    disabledUntil.delete(symbol);
    return 0;
  }
  return until - now;
}
