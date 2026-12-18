import { subscribeToSymbol } from './RealMarketDataService';

// Minutagem em segundos (15s, 10s...) para ativos de corretora (índices, forex, metais).
// A corretora só tem histórico de 1 minuto, então as velas de segundos são montadas
// a partir das cotações reais que a plataforma já recebe (amostra a cada 2s), a partir do
// momento em que o gráfico pede o timeframe. Não é tick real e não há histórico anterior.
const SAMPLE_INTERVAL_MS = 2_000;
const KEEP_MS = 2 * 60 * 60 * 1000; // 2h de amostras por símbolo
const MAX_SAMPLES = 4_000;

interface Sample { t: number; p: number }
const samplers = new Map<string, Sample[]>();

export function ensureSecondSampling(symbol: string): void {
  const key = symbol.toUpperCase();
  if (samplers.has(key)) return;
  const samples: Sample[] = [];
  samplers.set(key, samples);
  subscribeToSymbol(symbol, (d) => {
    const p = Number(d.price);
    if (!Number.isFinite(p) || p <= 0) return;
    const t = Date.now();
    samples.push({ t, p });
    const cutoff = t - KEEP_MS;
    while (samples.length && (samples[0].t < cutoff || samples.length > MAX_SAMPLES)) samples.shift();
  }, SAMPLE_INTERVAL_MS);
}

export function aggregateSecondSamples(symbol: string, bucketMs: number, limit: number) {
  const samples = samplers.get(symbol.toUpperCase()) ?? [];
  const buckets = new Map<number, { open: number; high: number; low: number; close: number; volume: number }>();
  for (const s of samples) {
    const ts = Math.floor(s.t / bucketMs) * bucketMs;
    const b = buckets.get(ts);
    if (!b) buckets.set(ts, { open: s.p, high: s.p, low: s.p, close: s.p, volume: 1 });
    else {
      b.high = Math.max(b.high, s.p);
      b.low = Math.min(b.low, s.p);
      b.close = s.p;
      b.volume += 1;
    }
  }
  return [...buckets.entries()]
    .sort((a, b) => a[0] - b[0])
    .slice(-Math.max(1, limit))
    .map(([timestamp, b]) => ({ timestamp, ...b }));
}
