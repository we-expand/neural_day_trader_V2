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

// 2026-12-29: TRADE_RETCODE_SERVER_DISABLES_AT (10026) = o servidor da corretora
// bloqueou ordem automatica na CONTA inteira (nao e do simbolo). Trocar de ativo
// nao resolve, entao a pausa vale para a conta. Ao fim da pausa a proxima entrada
// da IA testa de novo: quando a corretora liberar, volta sozinho, sem reinicio.
const ACCOUNT_COOLDOWN_MS = Number(process.env.MT5_AUTOTRADING_BLOCKED_COOLDOWN_MS ?? 15 * 60 * 1000);

const accountBlockedUntil = new Map<string, number>();

export function isAutotradingBlockedError(message: string | undefined | null): boolean {
  if (!message) return false;
  return /TRADE_RETCODE_SERVER_DISABLES_AT|Autotrading disabled by server|retcode\s*10026/i.test(message);
}

export function markAutotradingBlocked(userId: string, now = Date.now()): number {
  const until = now + ACCOUNT_COOLDOWN_MS;
  accountBlockedUntil.set(userId, until);
  return until;
}

/** Ms que faltam para testar a corretora de novo, ou 0 se pode tentar. */
export function autotradingBlockedRemainingMs(userId: string, now = Date.now()): number {
  const until = accountBlockedUntil.get(userId);
  if (!until) return 0;
  if (now >= until) {
    accountBlockedUntil.delete(userId);
    return 0;
  }
  return until - now;
}
