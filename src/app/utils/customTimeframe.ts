/**
 * Minutagem personalizada do gráfico (ex: "15s", "10s", "7m").
 *
 * Além dos timeframes fixos (1m, 5m, 1H...), o usuário pode digitar uma
 * minutagem própria. Regras:
 *  - segundos: 1s a 59s (sub-minuto, só existe em cripto -- ver market-service)
 *  - minutos:  1m a 1440m (um dia inteiro)
 *
 * Os candles personalizados são AGREGADOS a partir de barras reais (1s da
 * Binance pra cripto; 1m da corretora pra o resto). Nunca inventamos barra.
 */

export const STANDARD_TIMEFRAMES = [
  '1m', '5m', '15m', '30m', '1H', '2H', '4H', '1D', '1W', '1M',
] as const;

const STANDARD_SET: ReadonlySet<string> = new Set(STANDARD_TIMEFRAMES);

const CUSTOM_RE = /^(\d{1,4})\s*(s|m)$/i;

export interface ParsedCustomTimeframe {
  /** Forma canônica usada no app: "15s" ou "7m". */
  tf: string;
  ms: number;
  unit: 's' | 'm';
  amount: number;
}

/** Interpreta a entrada digitada. Retorna null (com motivo em `error`) se inválida. */
export function parseCustomTimeframe(input: string): { ok: ParsedCustomTimeframe } | { error: string } {
  const raw = input.trim();
  const match = CUSTOM_RE.exec(raw);
  if (!match) {
    return { error: 'Use um número seguido de s (segundos) ou m (minutos). Ex: 15s, 7m' };
  }
  const amount = parseInt(match[1], 10);
  const unit = match[2].toLowerCase() as 's' | 'm';
  if (amount < 1) return { error: 'A minutagem precisa ser maior que zero.' };
  if (unit === 's') {
    if (amount > 59) return { error: 'Segundos: de 1s a 59s. Para mais que isso, use minutos (ex: 2m).' };
    return { ok: { tf: `${amount}s`, ms: amount * 1000, unit, amount } };
  }
  if (amount > 1440) return { error: 'Minutos: de 1m a 1440m (1 dia).' };
  return { ok: { tf: `${amount}m`, ms: amount * 60_000, unit, amount } };
}

/** true se o timeframe é um dos fixos do app (1m, 5m, 1H...). */
export function isStandardTimeframe(tf: string): boolean {
  return STANDARD_SET.has(tf);
}

/** true se é uma minutagem personalizada (ex: "15s", "7m"). */
export function isCustomTimeframe(tf: string): boolean {
  return !isStandardTimeframe(tf) && CUSTOM_RE.test(tf);
}

/** true se é um timeframe válido (fixo ou personalizado). */
export function isValidTimeframe(tf: string | null | undefined): tf is string {
  if (!tf) return false;
  if (isStandardTimeframe(tf)) return true;
  return 'ok' in parseCustomTimeframe(tf);
}

/** Duração de um candle em ms, para timeframe fixo ou personalizado. */
export function timeframeMs(tf: string): number {
  const std: Record<string, number> = {
    '1m': 60_000, '5m': 300_000, '15m': 900_000, '30m': 1_800_000,
    '1H': 3_600_000, '2H': 7_200_000, '4H': 14_400_000,
    '1D': 86_400_000, '1W': 604_800_000, '1M': 2_592_000_000,
  };
  if (tf in std) return std[tf];
  const parsed = parseCustomTimeframe(tf);
  return 'ok' in parsed ? parsed.ok.ms : 15 * 60_000;
}
