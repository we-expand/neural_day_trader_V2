// 2026-12-10 (pedido do Cleber, "faca a varredura"): o ciclo geral do LLM leva ~15 min e a janela da danca dos tempos
// (instante dado pelo 5m) abria e fechava sem ninguem olhar. Aqui o CODIGO aplica a mesma danca (timeframeDance.ts,
// sem mudar a regra) na cesta a cada minuto, sem LLM. So quando um ativo libera compra ou venda, ele entra na fila
// de analise focada (llmQueue.ts) com o lado ja definido. Este modulo nunca abre nem fecha posicao: quem decide
// continua sendo o LLM, com todas as travas de open_position. Desliga com MT5_DANCE_SCAN=false.
import { getDanceReadings } from "./atr.js";
import { describeDance } from "./timeframeDance.js";
import { MT5_ASSET_BASKET, isSymbolTradable } from "./assetBasket.js";
import { getQuote, primeQuotes } from "./mt5Broker.js";
import { enqueueTrigger } from "./llmQueue.js";
import { listEligibleMt5Sessions, getUserTradingConfig, listMt5OpenPositions } from "./neuralBridge.js";

const SCAN_MS = 60_000;
// Mesmo ativo e lado so volta a chamar o LLM depois disto (uma barra de 5m).
const SYMBOL_COOLDOWN_MS = 5 * 60_000;
const SUMMARY_EVERY = 10; // 1 linha de resumo no log a cada 10 varreduras

const lastCall = new Map<string, number>();
let busy = false;
let scans = 0;
let released = 0;
let failed = 0;
let timer: ReturnType<typeof setInterval> | undefined;

/** Cesta efetiva de todas as sessoes, sem os ativos que ja tem posicao aberta. */
async function candidates(): Promise<string[]> {
  const basket = new Set<string>();
  const open = new Set<string>();
  for (const s of await listEligibleMt5Sessions()) {
    const cfg = await getUserTradingConfig(s.userId, MT5_ASSET_BASKET);
    for (const sym of cfg?.activeAssets ?? MT5_ASSET_BASKET) basket.add(sym);
    for (const p of await listMt5OpenPositions(s.id)) open.add(p.symbol);
  }
  return [...basket].filter((s) => !open.has(s) && isSymbolTradable(s));
}

async function scan(onTrigger: () => void): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const symbols = await candidates();
    if (symbols.length === 0) return;
    await primeQuotes(symbols);
    // Em serie: a conta MetaAPI e compartilhada e limita velas simultaneas.
    for (const symbol of symbols) {
      try {
        const quote = await getQuote(symbol);
        if (!quote || quote.stale) continue;
        const { veredito } = describeDance(await getDanceReadings(symbol));
        if (veredito === "ESPERAR") continue;
        const key = `${symbol}:${veredito}`;
        if (Date.now() - (lastCall.get(key) ?? 0) < SYMBOL_COOLDOWN_MS) continue;
        lastCall.set(key, Date.now());
        released++;
        console.log(`[varredura-danca] ${symbol} ${veredito} @ ${quote.price} -- chamando o LLM`);
        enqueueTrigger({
          symbol,
          trigger: `DANCA_${veredito}`,
          direction: veredito === "SO_COMPRA" ? "UP" : "DOWN",
          price: quote.price,
          at: Date.now(),
        });
        onTrigger();
      } catch (err) {
        failed++;
        console.error(`[varredura-danca] ${symbol} falhou:`, err instanceof Error ? err.message : err);
      }
    }
    if (++scans % SUMMARY_EVERY === 0 || scans === 1) {
      console.log(`[varredura-danca] ${scans} varreduras, ${symbols.length} ativos na ultima, ${released} liberacoes, ${failed} falhas`);
    }
  } catch (err) {
    console.error("[varredura-danca] erro:", err instanceof Error ? err.message : err);
  } finally {
    busy = false;
  }
}

export function startDanceScanner(onTrigger: () => void): void {
  if (timer || process.env.MT5_DANCE_GATE === "false") return;
  console.log(`[varredura-danca] ligada: cesta inteira a cada ${SCAN_MS / 1000}s`);
  timer = setInterval(() => void scan(onTrigger), SCAN_MS);
  void scan(onTrigger);
}
