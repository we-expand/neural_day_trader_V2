/**
 * Base de contratos B3 (mini índice e mini dólar). Ainda NÃO está ligada ao motor.
 * Valores em REAL. Horários de pregão e feriados não estão aqui: conferir com a
 * corretora antes de usar para zeragem.
 */
export type B3Root = 'WIN' | 'WDO';

export const B3_CONTRACTS = {
  WIN: { brlPerPoint: 0.2, tickSize: 5, expiryMonths: [2, 4, 6, 8, 10, 12] },
  WDO: { brlPerPoint: 10, tickSize: 0.5, expiryMonths: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
} as const;

const MONTH_CODES = 'FGHJKMNQUVXZ';

/** Ex.: ('WIN', 2026, 12) -> 'WINZ26' */
export function contractCode(root: B3Root, year: number, month: number): string {
  return `${root}${MONTH_CODES[month - 1]}${String(year % 100).padStart(2, '0')}`;
}

/**
 * Data de vencimento (UTC, só a data). `holidays` em 'AAAA-MM-DD'; sem a lista,
 * feriados não são considerados.
 * WIN: quarta-feira mais próxima do dia 15 do mês par.
 * WDO: primeiro dia útil do mês do contrato.
 */
export function expiryDate(root: B3Root, year: number, month: number, holidays: ReadonlySet<string> = new Set()): Date {
  const date = new Date(Date.UTC(year, month - 1, root === 'WIN' ? 15 : 1));
  if (root === 'WIN') {
    // quarta = 3; deslocamento entre -3 e +3 dias
    date.setUTCDate(15 + ((3 - date.getUTCDay() + 10) % 7) - 3);
  }
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6 || holidays.has(date.toISOString().slice(0, 10))) {
    date.setUTCDate(date.getUTCDate() + 1);
  }
  return date;
}

/**
 * Contrato a operar em `now`. Rola para o seguinte quando a data de hoje (UTC)
 * já alcançou o vencimento (WIN) ou chegou ao mês do contrato (WDO, cujo último
 * pregão é no mês anterior).
 */
export function frontContract(root: B3Root, now: Date = new Date(), holidays: ReadonlySet<string> = new Set()): string {
  const today = now.toISOString().slice(0, 10);
  for (let offset = 0; offset <= 14; offset++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + offset, 1));
    const year = d.getUTCFullYear();
    const month = d.getUTCMonth() + 1;
    if (!(B3_CONTRACTS[root].expiryMonths as readonly number[]).includes(month)) continue;
    if (root === 'WDO' && offset === 0) continue;
    if (today < expiryDate(root, year, month, holidays).toISOString().slice(0, 10)) {
      return contractCode(root, year, month);
    }
  }
  throw new Error(`Sem contrato vigente para ${root} em ${today}`);
}

/** Resultado bruto em reais. `contracts` é inteiro. */
export function grossPnlBrl(root: B3Root, side: 'LONG' | 'SHORT', entry: number, exit: number, contracts: number): number {
  if (!Number.isInteger(contracts) || contracts < 1) throw new Error('contratos deve ser inteiro >= 1');
  const points = side === 'LONG' ? exit - entry : entry - exit;
  return points * B3_CONTRACTS[root].brlPerPoint * contracts;
}
