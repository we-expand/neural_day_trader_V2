/**
 * Blocos de candles já fechados, guardados no navegador (IndexedDB), para repetir um
 * backtest sem baixar tudo de novo. Falha de armazenamento nunca interrompe o teste:
 * apenas baixa outra vez.
 */
import type { CandleData } from './BacktestDataService';

const STORE = 'windows';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  dbPromise ??= new Promise(resolve => {
    try {
      const request = indexedDB.open('neural_candle_cache', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function readCandleWindow(key: string): Promise<CandleData[] | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise(resolve => {
    try {
      const request = db.transaction(STORE).objectStore(STORE).get(key);
      request.onsuccess = () => resolve((request.result as CandleData[]) ?? null);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function writeCandleWindow(key: string, candles: CandleData[]): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    db.transaction(STORE, 'readwrite').objectStore(STORE).put(candles, key);
  } catch (error) {
    console.warn('[CANDLE_CACHE] ⚠️ Não foi possível guardar o bloco', error);
  }
}
