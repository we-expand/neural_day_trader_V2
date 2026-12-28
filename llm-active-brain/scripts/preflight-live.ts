/**
 * Agente de testes pré-dinheiro-real. SOMENTE LEITURA: nunca abre, altera ou fecha ordem.
 * Veredito LIBERADO só se todo item crítico passar; item não testado reprova.
 * Não é garantia de lucro nem de ausência de falha -- só prova o que está listado.
 *
 *   npx tsx scripts/preflight-live.ts              # bateria completa (~1-2 min)
 *   npx tsx scripts/preflight-live.ts --observar   # você abre/altera/fecha 0,01 lote no MT5 e ele mede o atraso
 */
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, statSync, openSync, readSync, closeSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { config } from "../src/config.js";
import { getLiveAccountInfo, getLivePositions, isUserBrokerConnected } from "../src/liveExecution.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EVIDENCE = path.join(ROOT, "reports", "preflight-observacao.json");
const SYMBOLS = ["BTCUSD", "EURUSD", "XAUUSD", "NAS100", "SPX500"];
const LIMITS = { streamP95Ms: 1000, restP95Ms: 1500, brokerReadMs: 3000, evidenceMaxDays: 7 };

type Status = "OK" | "FALHA" | "NAO_TESTADO";
const results: { critical: boolean; status: Status; name: string; detail: string }[] = [];
function report(name: string, status: Status, detail: string, critical = true) {
  results.push({ name, status, detail, critical });
  const icon = status === "OK" ? "✅" : status === "FALHA" ? "❌" : "⚪";
  console.log(`${icon} ${name}${critical ? "" : " (informativo)"}: ${detail}`);
}

const pct = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const db = () => createClient(config.neuralSupabaseUrl, config.neuralSupabaseServiceRoleKey);

/** Corpo de uma função do arquivo-fonte (até o próximo fechamento na coluna 0). */
function fnBody(file: string, name: string): string {
  const src = readFileSync(path.join(ROOT, "src", file), "utf8");
  const start = src.search(new RegExp(`function ${name}\\b`));
  if (start < 0) return "";
  const end = src.indexOf("\n}\n", start);
  return src.slice(start, end < 0 ? undefined : end);
}

function checkCode() {
  console.log("\n— Caminho do dinheiro real (leitura do código) —");
  const mech = fnBody("neuralBridge.ts", "enforceMt5StopsAndTargets") + fnBody("neuralBridge.ts", "closeMt5Position");
  report("Fechamento mecânico (stop/alvo/virada/prazo) chega à corretora", /executeLiveClose/.test(mech) ? "OK" : "FALHA",
    /executeLiveClose/.test(mech) ? "chama executeLiveClose" : "só grava CLOSED no banco; a posição real fica aberta");
  const stop = fnBody("neuralBridge.ts", "updateStopLoss");
  // 2026-12-28: o padrão antigo só reconhecia executeLiveModify, mas updateStopLoss chama modifyLiveStopLoss
  // (liveExecution.ts), que envia action=modifyPosition e confere o stop na corretora. Falso positivo corrigido.
  const modifiesBroker = /modifyLiveStopLoss|modifyPosition|executeLiveModify/.test(stop);
  report("Breakeven/trailing alteram o stop na corretora", modifiesBroker ? "OK" : "FALHA",
    modifiesBroker ? "envia modifyPosition via modifyLiveStopLoss" : "só muda o banco; o stop real continua o original");
  const partial = fnBody("neuralBridge.ts", "realizePartialProfit");
  const partialSends = /closePositionPartially|executeLivePartial/.test(partial) || !config.mt5PartialTpEnabled;
  report("Parcial de lucro chega à corretora", partialSends ? "OK" : "FALHA",
    !config.mt5PartialTpEnabled ? "parcial desligada" : partialSends ? "envia a parcial" : "parcial só no banco");
  const close = fnBody("liveExecution.ts", "executeLiveClose");
  const blocked = /isLiveExecutionActive/.test(close) && /circuitBreakerTripped/.test(fnBody("liveExecution.ts", "isLiveExecutionActive"));
  report("Circuit breaker não impede FECHAR posição", blocked ? "FALHA" : "OK",
    blocked ? "depois de um timeout, o motor não consegue mais fechar posição real" : "fechamento liberado com breaker ativo");
}

async function checkProcessAndConfig() {
  console.log("\n— Processos e configuração —");
  const ps = execSync("ps ax -o command", { encoding: "utf8" }).split("\n");
  const engines = ps.filter((l) => /^node .*\.bin\/tsx src\/index\.ts/.test(l)).length;
  report("Motor rodando em instância única", engines === 1 ? "OK" : "FALHA", `${engines} processo(s)`);
  const relay = ps.some((l) => /node .*dist\/index\.js/.test(l));
  report("Relay de streaming rodando", relay ? "OK" : "FALHA", relay ? "ativo" : "parado");
  report("Chave mestra de execução real", config.mt5LiveExecutionEnabled ? "OK" : "FALHA",
    `MT5_LIVE_EXECUTION_ENABLED=${config.mt5LiveExecutionEnabled}`);
  report("Teto de risco por operação", config.mt5HardRiskUsd > 0 ? "OK" : "FALHA", `US$ ${config.mt5HardRiskUsd}`);
  const connected = await isUserBrokerConnected(config.neuralUserId);
  report("Corretora conectada pelo usuário (broker_credentials)", connected ? "OK" : "FALHA", connected ? "sim" : "não");
  return connected;
}

async function checkBroker(connected: boolean) {
  console.log("\n— Conexão com a conta (somente leitura) —");
  if (!connected) {
    report("Saldo e posições reais", "NAO_TESTADO", "conecte a corretora na tela e rode de novo");
    return;
  }
  try {
    let t = Date.now();
    const info = await getLiveAccountInfo(config.neuralUserId);
    const infoMs = Date.now() - t;
    report("Leitura de saldo real", info && info.balance > 0 ? "OK" : "FALHA",
      info ? `saldo US$ ${info.balance}, equity US$ ${info.equity}, ${infoMs} ms (inclui login)` : "sem resposta");
    const times: number[] = [];
    let open = 0;
    for (let i = 0; i < 5; i++) {
      t = Date.now();
      open = (await getLivePositions(config.neuralUserId)).length;
      times.push(Date.now() - t);
      await sleep(1000);
    }
    report("Leitura de posições reais", pct(times, 95) <= LIMITS.brokerReadMs ? "OK" : "FALHA",
      `${open} aberta(s); mediana ${pct(times, 50)} ms, pior ${pct(times, 95)} ms (limite ${LIMITS.brokerReadMs})`);
  } catch (e) {
    report("Saldo e posições reais", "FALHA", msg(e));
  }
}

async function checkRest() {
  console.log("\n— Preço por consulta (REST, reserva do streaming) —");
  const times: number[] = [];
  let failures = 0;
  for (let i = 0; i < 10; i++) {
    const t = Date.now();
    try {
      const res = await fetch(`${config.neuralSupabaseUrl}/functions/v1/server/mt5-prices`, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.neuralSupabaseAnonKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ symbols: SYMBOLS }),
        signal: AbortSignal.timeout(15000),
      });
      const body: any = await res.json();
      if (!res.ok || body.source === "SIMULATED" || !body.prices?.length) failures++;
      else times.push(Date.now() - t);
    } catch {
      failures++;
    }
    await sleep(2000);
  }
  report("Preço REST real e rápido", failures === 0 && times.length && pct(times, 95) <= LIMITS.restP95Ms ? "OK" : "FALHA",
    times.length ? `mediana ${pct(times, 50)} ms, p95 ${pct(times, 95)} ms, ${failures}/10 falhas (limite ${LIMITS.restP95Ms})` : "nenhuma resposta válida");
}

function clockOffsetMs(): number | null {
  try {
    const out = execSync("sntp -t 3 time.apple.com 2>/dev/null", { encoding: "utf8" });
    const m = out.match(/([+-]\d+\.\d+) \+\/-/);
    return m ? Number(m[1]) * 1000 : null; // positivo = relógio local atrasado
  } catch {
    return null;
  }
}

async function checkStream() {
  console.log("\n— Streaming MT5 → motor (60 s) —");
  const offset = clockOffsetMs();
  const supabase = createClient(config.neuralSupabaseUrl, config.neuralSupabaseAnonKey);
  const lat = new Map<string, number[]>();
  const gaps = new Map<string, number>();
  const last = new Map<string, number>();
  const seen = new Set<string>();
  supabase.channel("turbo-main-channel").on("broadcast", { event: "price-update" }, ({ payload }: any) => {
    if (payload?.asset_symbol) seen.add(payload.asset_symbol);
    if (!SYMBOLS.includes(payload?.asset_symbol)) return;
    const now = Date.now();
    const sym = payload.asset_symbol as string;
    if (last.has(sym)) gaps.set(sym, Math.max(gaps.get(sym) ?? 0, now - last.get(sym)!));
    last.set(sym, now);
    // BTCUSD vem da Binance sem horário de origem: conta presença, não atraso.
    if (payload.tick_time) lat.set(sym, [...(lat.get(sym) ?? []), now + (offset ?? 0) - Date.parse(payload.tick_time)]);
  }).subscribe();
  await sleep(60_000);
  await supabase.removeAllChannels();
  report("Relógio do computador", offset === null ? "NAO_TESTADO" : "OK",
    offset === null ? "não foi possível medir; atrasos abaixo podem ter desvio" : `desvio ${offset.toFixed(0)} ms (já compensado)`, false);
  report("Símbolos chegando pelo streaming", seen.size >= 30 ? "OK" : "FALHA", `${seen.size} em 60 s (o relay assina cerca de 39)`, false);
  for (const sym of SYMBOLS) {
    const xs = lat.get(sym) ?? [];
    if (!last.has(sym)) report(`Streaming ${sym}`, "FALHA", "nenhum tick em 60 s (mercado fechado também cai aqui)");
    else if (!xs.length) report(`Streaming ${sym}`, "OK", `chegando, maior intervalo ${gaps.get(sym) ?? 0} ms (sem horário de origem)`, false);
    else report(`Streaming ${sym}`, pct(xs, 95) <= LIMITS.streamP95Ms ? "OK" : "FALHA",
      `${xs.length} ticks; atraso mediana ${pct(xs, 50).toFixed(0)} ms, p95 ${pct(xs, 95).toFixed(0)} ms, pior ${Math.max(...xs).toFixed(0)} ms; maior intervalo ${gaps.get(sym) ?? 0} ms`);
  }
}

async function checkLiveState() {
  const { data, error } = await db().from("live_account_state").select("updated_at").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const age = data ? (Date.now() - Date.parse(data.updated_at)) / 1000 : null;
  report("Posições do MT5 empurradas pelo relay", !error && age !== null && age < 45 ? "OK" : "FALHA",
    error ? error.message : age === null ? "tabela vazia" : `última gravação há ${age.toFixed(0)} s`);
}

function checkRelayLog() {
  const file = path.join(ROOT, "..", "streaming-relay", "relay.log");
  if (!existsSync(file)) return report("Quedas do relay", "NAO_TESTADO", "sem log", false);
  const size = statSync(file).size;
  const buf = Buffer.alloc(Math.min(size, 3_000_000));
  const fd = openSync(file, "r");
  readSync(fd, buf, 0, buf.length, size - buf.length);
  closeSync(fd);
  const hourAgo = new Date(Date.now() - 3_600_000).toISOString();
  const recent = buf.toString("utf8").split("\n").filter((l) => l.startsWith("[20") && l.slice(1, 25) > hourAgo);
  const bad = recent.filter((l) => /timed out|reconnecting socket|disconnected|ping timeout|Failed to subscribe/i.test(l)).length;
  report("Quedas do relay na última hora", bad === 0 ? "OK" : "FALHA", `${bad} evento(s) de queda/reconexão/timeout`, false);
}

function checkEvidence() {
  console.log("\n— Prova ponta a ponta —");
  const ev = existsSync(EVIDENCE) ? JSON.parse(readFileSync(EVIDENCE, "utf8")) : null;
  const fresh = ev && Date.now() - Date.parse(ev.at) < LIMITS.evidenceMaxDays * 86_400_000;
  report("Ordem mínima no MT5 observada (abrir, mover stop, fechar)",
    fresh && ev.abriu && ev.alterou && ev.fechou ? "OK" : "NAO_TESTADO",
    fresh ? `em ${ev.at}: abriu=${ev.abriu} alterou=${ev.alterou} fechou=${ev.fechou}` : "rode com --observar");
  report("Ordem enviada PELO MOTOR com dinheiro real (ida e volta)", "NAO_TESTADO",
    "este agente não envia ordem; precisa de um teste supervisionado de lote mínimo feito por você");
}

async function observe() {
  console.log("Observando o MT5 por 5 min. Abra 0,01 lote, mova o stop e feche, direto no MetaTrader.\n");
  const supabase = db();
  let prev = new Map<string, string>();
  let first = true;
  const ev = { at: new Date().toISOString(), abriu: false, alterou: false, fechou: false, atrasosMs: [] as number[] };
  const apply = (row: any) => {
    const cur = new Map<string, string>((row.positions ?? []).map((p: any) => [String(p.id), `${p.stopLoss}|${p.takeProfit}|${p.volume}`]));
    if (!first) {
      const delay = Date.now() - Date.parse(row.updated_at);
      const log = (what: string, id: string) => {
        ev.atrasosMs.push(delay);
        console.log(`${new Date().toLocaleTimeString("pt-BR")} ${what} posição ${id} -- ${delay} ms entre o relay gravar e chegar aqui`);
      };
      for (const [id, v] of cur) {
        if (!prev.has(id)) { ev.abriu = true; log("ABRIU", id); }
        else if (prev.get(id) !== v) { ev.alterou = true; log("ALTEROU", id); }
      }
      for (const id of prev.keys()) if (!cur.has(id)) { ev.fechou = true; log("FECHOU", id); }
    }
    first = false;
    prev = cur;
    writeFileSync(EVIDENCE, JSON.stringify(ev, null, 2));
  };
  const { data } = await supabase.from("live_account_state").select("*").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (data) apply(data);
  else first = false;
  supabase.channel("preflight-observe")
    .on("postgres_changes", { event: "*", schema: "public", table: "live_account_state" }, (p: any) => apply(p.new))
    .subscribe();
  const end = Date.now() + 300_000;
  while (Date.now() < end && !(ev.abriu && ev.alterou && ev.fechou)) await sleep(1000);
  console.log(`\nResultado: abriu=${ev.abriu} alterou=${ev.alterou} fechou=${ev.fechou}`);
}

export const CHECKS: Record<string, { description: string; run: () => Promise<unknown> | unknown }> = {
  codigo_execucao_real: { description: "Verifica no código se fechamento, stop e breaker funcionam com dinheiro real", run: checkCode },
  processos_e_configuracao: { description: "Motor, relay, chave mestra, teto de risco e corretora conectada", run: checkProcessAndConfig },
  conta_real: { description: "Lê saldo e posições reais e mede o tempo (somente leitura)", run: async () => checkBroker(await isUserBrokerConnected(config.neuralUserId)) },
  preco_rest: { description: "Latência do preço por consulta REST", run: checkRest },
  streaming: { description: "Latência e cobertura do streaming MT5 por 60 s", run: checkStream },
  posicoes_e_log_do_relay: { description: "Posições empurradas pelo relay e quedas na última hora", run: async () => { await checkLiveState(); checkRelayLog(); } },
  prova_ponta_a_ponta: { description: "Existe prova recente de ordem observada no MT5", run: checkEvidence },
};
export { results, report };

/** Veredito é calculado aqui, nunca pela LLM. */
export function verdict() {
  const blockers = results.filter((r) => r.critical && r.status !== "OK");
  const text = [blockers.length === 0 ? "VEREDITO: LIBERADO nos itens testados" : `VEREDITO: NÃO LIBERADO — ${blockers.length} item(ns) crítico(s):`,
    ...blockers.map((b) => `  - [${b.status}] ${b.name}`)].join("\n");
  writeFileSync(path.join(ROOT, "reports", "preflight-ultimo.json"), JSON.stringify({ at: new Date().toISOString(), results }, null, 2));
  return { ok: blockers.length === 0, text };
}

async function main() {
  if (process.argv.includes("--observar")) return observe();
  console.log(`Preflight dinheiro real — ${new Date().toLocaleString("pt-BR")} (somente leitura)`);
  for (const check of Object.values(CHECKS)) await check.run();
  const v = verdict();
  console.log(`\n${"=".repeat(60)}\n${v.text}`);
  process.exitCode = v.ok ? 0 : 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().then(() => process.exit(process.exitCode ?? 0), (e) => { console.error(e); process.exit(2); });
}
