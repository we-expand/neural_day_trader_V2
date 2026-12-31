// Registrador de travas do Gráfico (2026-12-30): quando a página para de responder, um Web Worker
// (que segue rodando com a tela travada) grava no IndexedDB qual operação estava em andamento.
// Só observa: não altera ordens, dados nem o visual. Consultar no console: `await __freezeLog()`.

const DB = 'neural_freeze_log';
const STORE = 'stalls';

const WORKER_SOURCE = `
let last = Date.now(), tick = Date.now(), hidden = false, running = [], crumbs = [], context = {}, record = null;
const open = () => new Promise((ok, fail) => {
  const r = indexedDB.open('${DB}', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('${STORE}', { keyPath: 'at' });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => fail(r.error);
});
const save = async (row) => {
  const db = await open();
  const tx = db.transaction('${STORE}', 'readwrite');
  const store = tx.objectStore('${STORE}');
  store.put(row);
  const keys = store.getAllKeys();
  keys.onsuccess = () => keys.result.slice(0, -30).forEach((k) => store.delete(k));
  tx.oncomplete = () => db.close();
};
const note = (text) => { crumbs.push(new Date().toISOString().slice(11, 23) + ' ' + text); if (crumbs.length > 30) crumbs.shift(); };
onmessage = (e) => {
  const m = e.data;
  if (record) { record.recovered = true; save(record); record = null; }
  last = Date.now();
  if (m.type === 'visibility') hidden = m.hidden;
  if (m.type === 'context') context = m.context;
  if (m.type === 'start') { running.push(m.name); note('> ' + m.name); }
  if (m.type === 'end') { running.pop(); note('< ' + m.name + ' ' + m.ms + 'ms'); }
  if (m.type === 'note') note(m.text);
};
setInterval(() => {
  const now = Date.now();
  // se o próprio worker ficou parado, a máquina dormiu: não é trava da página
  if (now - tick > 3000) last = now;
  tick = now;
  if (hidden || now - last < 5000) return;
  if (!record) record = { at: new Date(last).toISOString(), context, running: running.slice(), crumbs: crumbs.slice(), recovered: false };
  record.stalledMs = now - last;
  save(record);
}, 1000);
`;

let worker: Worker | null = null;
let users = 0;
let heartbeat: ReturnType<typeof setInterval> | undefined;
let observer: PerformanceObserver | undefined;

const post = (message: Record<string, unknown>) => worker?.postMessage(message);
const onVisibility = () => post({ type: 'visibility', hidden: document.hidden });

const readFreezeLog = () => new Promise<unknown[]>((ok, fail) => {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'at' });
  open.onerror = () => fail(open.error);
  open.onsuccess = () => {
    const all = open.result.transaction(STORE).objectStore(STORE).getAll();
    all.onsuccess = () => { open.result.close(); ok(all.result); };
    all.onerror = () => fail(all.error);
  };
});

/** Liga o registrador; devolve a função que desliga. */
export function startFreezeRecorder(): () => void {
  users += 1;
  if (!worker) {
    try {
      const url = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'text/javascript' }));
      worker = new Worker(url);
      URL.revokeObjectURL(url);
    } catch (e) {
      console.warn('[freezeRecorder] indisponível neste navegador:', e);
    }
    if (worker) {
      onVisibility();
      document.addEventListener('visibilitychange', onVisibility);
      heartbeat = setInterval(() => post({ type: 'ping' }), 1000);
      try {
        // travas curtas que terminam: o navegador informa qual script ocupou a tela
        observer = new PerformanceObserver((list) => list.getEntries().forEach((entry: any) => {
          if (entry.duration < 1000) return;
          const scripts = (entry.scripts ?? []).map((s: any) => `${s.invoker} ${s.sourceFunctionName} ${Math.round(s.duration)}ms`);
          post({ type: 'note', text: `quadro lento ${Math.round(entry.duration)}ms ${scripts.join(' | ')}` });
        }));
        observer.observe({ type: 'long-animation-frame', buffered: false });
      } catch { /* API só existe no Chrome recente */ }
      (window as any).__freezeLog = readFreezeLog;
    }
  }
  return () => {
    users -= 1;
    if (users > 0 || !worker) return;
    clearInterval(heartbeat);
    observer?.disconnect();
    document.removeEventListener('visibilitychange', onVisibility);
    worker.terminate();
    worker = null;
  };
}

export function setFreezeContext(context: Record<string, unknown>): void {
  post({ type: 'context', context });
}

export function noteFreezeStep(text: string): void {
  post({ type: 'note', text });
}

/** Marca as chamadas pesadas do gráfico: se a página travar dentro de uma, o nome dela fica gravado. */
export function traceChartMethods(chart: any): void {
  ['applyNewData', 'updateData', 'resize', 'createOverlay', 'overrideOverlay', 'removeOverlay'].forEach((name) => {
    const original = chart?.[name];
    if (typeof original !== 'function') return;
    chart[name] = (...args: unknown[]) => {
      const started = performance.now();
      post({ type: 'start', name });
      try {
        return original.apply(chart, args);
      } finally {
        post({ type: 'end', name, ms: Math.round(performance.now() - started) });
      }
    };
  });
}
