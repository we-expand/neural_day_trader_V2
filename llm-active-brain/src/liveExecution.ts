import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "./config.js";
import { withSpan } from "./otelHelpers.js";
import { findPositionWithRetry } from "./liveOrderRecovery.js";

/**
 * Execução REAL de ordens na Infinox via MetaAPI, chamando a MESMA Edge
 * Function `/broker/execute` que o frontend já usa (supabase/functions/
 * server/index.ts) -- reaproveita o gate de risco fail-closed e o ledger de
 * auditoria (`broker_order_executions`) que já existem lá, em vez de
 * duplicar essa lógica aqui.
 *
 * 2026-09-08 (pedido explícito do Cleber): a decisão DEMO vs LIVE é
 * DINÂMICA, por usuário, olhando o banco a cada ciclo -- nunca uma flag de
 * `.env` presa que exige restart. "Conectar" na tela (grava uma linha em
 * `broker_credentials`) já é o que liga a execução real pro próximo ciclo;
 * "desconectar" (remove a linha) já volta pra DEMO no ciclo seguinte, sem
 * perder sessão nem trades (nunca apagados, só deixam de receber ordem
 * real nova). `MT5_LIVE_EXECUTION_ENABLED` continua existindo como
 * interruptor mestre de segurança (kill-switch do deployment inteiro) --
 * precisa estar true E o usuário ter broker conectado pra operar de
 * verdade.
 *
 * O `llm-active-brain` roda como processo Node headless, sem sessão de
 * navegador. `/broker/execute` exige um JWT real de usuário
 * (`getAuthenticatedUserId`, `supabase/functions/server/index.ts`). Em vez
 * de duplicar a chave de criptografia do token MetaAPI
 * (`BROKER_CREDENTIALS_ENCRYPTION_KEY`) aqui -- o que dobraria a superfície
 * de risco desse segredo --, este módulo gera uma sessão real de usuário
 * via `admin.generateLink` + `verifyOtp` (MESMO padrão já usado em
 * `supabase/functions/webauthn/index.ts` pro login biométrico) e chama a
 * Edge Function por HTTP normal, como o navegador faria.
 *
 * FAIL-CLOSED SEMPRE: qualquer erro/timeout nesta chamada (rede, MetaAPI
 * fora do ar, JWT expirado) aborta a ação e NUNCA assume sucesso silencioso
 * -- ver `tripLiveCircuitBreaker`. Nenhuma ordem é reenviada automaticamente
 * em caso de falha (evita duplicar ordem real numa rede instável já
 * documentada travando -- ver CLAUDE.md, item de 2026-09-08 sobre a conta
 * MetaAPI dedicada).
 */

const BROKER_EXECUTE_TIMEOUT_MS = 15_000;

// Circuit breaker: uma vez disparado, fica assim até o processo ser
// reiniciado manualmente -- de propósito (ver plano aprovado). $22 de
// capital não sobrevive a uma sequência automática de erros sem alguém
// olhar antes de religar. Global (não por usuário) -- um erro de rede/API
// afeta a conta MetaAPI inteira, não só um usuário.
let circuitBreakerTripped = false;
let circuitBreakerReason: string | null = null;

export function isLiveCircuitBreakerTripped(): boolean {
  return circuitBreakerTripped;
}

export function getLiveCircuitBreakerReason(): string | null {
  return circuitBreakerReason;
}

export function tripLiveCircuitBreaker(reason: string): void {
  if (circuitBreakerTripped) return;
  circuitBreakerTripped = true;
  circuitBreakerReason = reason;
  console.error(
    `[liveExecution] 🔴 CIRCUIT BREAKER ACIONADO -- execucao real DESLIGADA (todos os usuarios) ate restart manual. Motivo: ${reason}`
  );
}

let serviceClient: SupabaseClient | null = null;
function getServiceClient(): SupabaseClient {
  if (serviceClient) return serviceClient;
  if (!config.neuralSupabaseUrl || !config.neuralSupabaseServiceRoleKey) {
    throw new Error("NEURAL_SUPABASE_URL/NEURAL_SUPABASE_SERVICE_ROLE_KEY ausentes -- necessarios pra execucao real.");
  }
  serviceClient = createClient(config.neuralSupabaseUrl, config.neuralSupabaseServiceRoleKey);
  return serviceClient;
}

const BROKER_CONNECTED_CACHE_TTL_MS = 10_000;
const brokerConnectedCache = new Map<string, { connected: boolean; fetchedAtMs: number }>();

/**
 * true quando este usuário tem uma linha REAL em `broker_credentials`
 * (conectou pela UI) -- é isso, não uma flag de código, que decide se ele
 * opera DEMO ou LIVE. Cache curto (10s) só pra não bater no banco em toda
 * chamada de ferramenta do mesmo ciclo.
 */
export async function isUserBrokerConnected(userId: string): Promise<boolean> {
  const cached = brokerConnectedCache.get(userId);
  if (cached && Date.now() - cached.fetchedAtMs < BROKER_CONNECTED_CACHE_TTL_MS) return cached.connected;
  try {
    const sb = getServiceClient();
    const { data, error } = await sb
      .from("broker_credentials")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    const connected = !error && !!data;
    brokerConnectedCache.set(userId, { connected, fetchedAtMs: Date.now() });
    return connected;
  } catch {
    // Falha ao consultar -- fail-closed (trata como NAO conectado, nunca
    // opera real por engano numa falha transitoria de leitura).
    return false;
  }
}

/**
 * 🔴 2026-12-17 (decisão do Cleber): conta real conectada = IA opera em LIVE,
 * sem passo extra. A sessão em uso (ai_sessions.execution_mode) é alinhada
 * para LIVE automaticamente quando há conexão, para o painel mostrar o mesmo
 * que o motor faz. Falha ao alinhar o painel não bloqueia a ordem: quem manda
 * é a conexão com a corretora + kill-switch + breaker.
 */
async function alignRunningSessionToLive(userId: string): Promise<void> {
  try {
    const sb = getServiceClient();
    const { data, error } = await sb
      .from("ai_sessions")
      .select("id, execution_mode")
      .eq("user_id", userId)
      .eq("strategy_name", "LLM_ACTIVE_BRAIN_MT5")
      .eq("status", "RUNNING")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data?.id || data.execution_mode === "LIVE") return;
    const { error: updError } = await sb.from("ai_sessions").update({ execution_mode: "LIVE" }).eq("id", data.id);
    if (updError) console.warn(`[liveExecution] nao consegui marcar a sessao ${data.id} como LIVE: ${updError.message}`);
    else console.warn(`[liveExecution] sessao ${data.id} alinhada para LIVE (conta real conectada).`);
  } catch (err) {
    console.warn(`[liveExecution] alinhamento da sessao para LIVE falhou: ${err instanceof Error ? err.message : err}`);
  }
}

/** Execução real está ligada PRA ESTE USUARIO: kill-switch mestre + breaker + broker conectado no banco. */
export async function isLiveExecutionActive(userId: string): Promise<boolean> {
  if (config.mt5DemoOnly) return false;
  if (!config.mt5LiveExecutionEnabled || circuitBreakerTripped) return false;
  const connected = await isUserBrokerConnected(userId);
  if (connected) await alignRunningSessionToLive(userId);
  return connected;
}

/** Gestão de posição REAL JÁ ABERTA (fechar, mover stop): NÃO depende do kill-switch de ENTRADA nem do circuit breaker --
 * senão uma posição real ficaria sem saída ou sem proteção. Só exige broker conectado. */
export async function canManageLivePosition(userId: string): Promise<boolean> {
  return isUserBrokerConnected(userId);
}

const jwtCacheByUser = new Map<string, { token: string; obtainedAtMs: number }>();
const JWT_TTL_MS = 50 * 60 * 1000; // magic link vira sessão de ~1h; renova aos 50min por margem.

async function getLiveUserJwt(userId: string): Promise<string> {
  const cached = jwtCacheByUser.get(userId);
  if (cached && Date.now() - cached.obtainedAtMs < JWT_TTL_MS) return cached.token;

  if (!config.neuralSupabaseAnonKey) {
    throw new Error("NEURAL_SUPABASE_ANON_KEY ausente -- necessaria pra trocar o magic link por sessao.");
  }
  const svc = getServiceClient();

  const { data: userData, error: userError } = await svc.auth.admin.getUserById(userId);
  if (userError || !userData?.user?.email) {
    throw new Error(`Falha ao obter email do usuario ${userId}: ${userError?.message ?? "email ausente"}`);
  }

  const { data: linkData, error: linkError } = await svc.auth.admin.generateLink({
    type: "magiclink",
    email: userData.user.email,
  });
  if (linkError || !linkData?.properties?.hashed_token) {
    throw new Error(`Falha ao gerar link de sessao: ${linkError?.message ?? "hashed_token ausente"}`);
  }

  // Troca o token_hash por uma sessao real -- precisa do client com a ANON
  // key (mesmo fluxo que o browser faria via supabase.auth.verifyOtp),
  // nunca a service role pra essa etapa.
  const anon = createClient(config.neuralSupabaseUrl, config.neuralSupabaseAnonKey);
  const { data: sessionData, error: verifyError } = await anon.auth.verifyOtp({
    type: "magiclink",
    token_hash: linkData.properties.hashed_token,
  });
  if (verifyError || !sessionData?.session?.access_token) {
    throw new Error(`Falha ao trocar magic link por sessao: ${verifyError?.message ?? "access_token ausente"}`);
  }

  const token = sessionData.session.access_token;
  jwtCacheByUser.set(userId, { token, obtainedAtMs: Date.now() });
  return token;
}

interface BrokerExecuteResult {
  success: boolean;
  error?: string;
  [key: string]: unknown;
}

// 2026-12-19 (aprovado pelo Cleber): um unico timeout de 15s numa LEITURA desarmou a execucao real por ~22h (184 entradas
// recusadas). Leitura (saldo, posicoes) que demora nao deixa ordem em estado desconhecido: tenta de novo e so falha.
// ORDEM (abrir, fechar, mover stop) e a CONFERENCIA logo depois dela continuam desarmando o breaker.
type BrokerCallKind = "ordem" | "leitura" | "abertura";

async function callBrokerExecute(
  userId: string,
  body: Record<string, unknown>,
  kind: BrokerCallKind = "ordem",
): Promise<BrokerExecuteResult> {
  try {
    const jwt = await getLiveUserJwt(userId);
    const res = await fetch(`${config.neuralSupabaseUrl}/functions/v1/server/broker/execute`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${jwt}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(BROKER_EXECUTE_TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || json.success === false) {
      const reason = String(json.error ?? `HTTP ${res.status}`);
      // Se o proprio token expirou no meio do caminho, forca gerar um novo
      // na proxima tentativa -- nao insiste com o mesmo JWT ruim.
      if (res.status === 401) jwtCacheByUser.delete(userId);
      // 5xx = a corretora pode ter executado e a resposta se perdeu. 4xx = recusa clara.
      return { success: false, error: reason, ambiguous: res.status >= 500 };
    }
    return { success: true, ...json };
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    if (kind === "leitura") {
      console.warn(`[liveExecution] leitura ${String(body.action)} falhou (${reason}) -- breaker NAO acionado.`);
      return { success: false, error: reason, transportError: true };
    }
    if (kind === "abertura") return { success: false, error: reason, ambiguous: true }; // quem abriu confere na conta
    tripLiveCircuitBreaker(`Erro/timeout chamando /broker/execute (${String(body.action)}): ${reason}`);
    return { success: false, error: reason };
  }
}

// Usuarios cuja lista real de posicoes nao pode ser lida na ultima reconciliacao. Segura so ORDEM NOVA e se libera
// sozinho na proxima leitura boa (antes isso desarmava o breaker ate restart manual).
const positionsUnreadable = new Set<string>();
export function setLivePositionsUnreadable(userId: string, unreadable: boolean): void {
  if (unreadable) positionsUnreadable.add(userId);
  else positionsUnreadable.delete(userId);
}

export interface LiveOrderResult {
  success: boolean;
  error?: string;
  fillPrice?: number;
  brokerPositionId?: string;
  /** Stop e alvo que a corretora DE FATO tem (0 = nenhum). O banco grava estes, nao um recalculo. */
  brokerStopLoss?: number;
  brokerTakeProfit?: number;
}

// 2026-12-29: depois de uma ordem sem resposta clara, segura ordem nova por 2 min (evita dobrar a posicao) e pede ao
// vigia (index.ts) que procure posicao da IA sem registro por 10 min.
const UNRESOLVED_HOLD_MS = 120_000;
const ORPHAN_WATCH_MS = 10 * 60_000;
const unresolvedUntil = new Map<string, number>();
const orphanWatchUntil = new Map<string, number>();
export function requestOrphanWatch(userId: string, now = Date.now()): void {
  orphanWatchUntil.set(userId, now + ORPHAN_WATCH_MS);
}
export function isOrphanWatchActive(userId: string, now = Date.now()): boolean {
  return (orphanWatchUntil.get(userId) ?? 0) > now;
}

/** Envia ordem de mercado REAL pro usuario dono da sessao. FAIL-CLOSED: qualquer falha devolve success:false, nunca assume execução. */
export async function executeLiveMarketOrder(
  userId: string,
  params: { side: "LONG" | "SHORT"; symbol: string; volume: number; stopLoss: number; takeProfit: number; comment: string }
): Promise<LiveOrderResult> {
  return withSpan(
    "order.execute",
    { "order.symbol": params.symbol, "order.side": params.side, "order.volume": params.volume, "trading.user_id": userId },
    async (span) => {
      if (!(await isLiveExecutionActive(userId))) {
        span.setAttribute("order.rejected_reason", "live_execution_inactive");
        return { success: false, error: "Execucao real desligada (kill-switch, circuit breaker ou broker nao conectado)." };
      }

      if (positionsUnreadable.has(userId)) {
        span.setAttribute("order.rejected_reason", "posicoes_reais_nao_lidas");
        return { success: false, error: "Lista de posicoes reais nao pode ser lida agora -- ordem nova aguardando a proxima leitura boa (libera sozinho)." };
      }

      if ((unresolvedUntil.get(userId) ?? 0) > Date.now()) {
        span.setAttribute("order.rejected_reason", "ordem_anterior_sem_resposta");
        return { success: false, error: "Ordem anterior ficou sem resposta da corretora; conferindo a conta antes de enviar outra (ate 2 min)." };
      }

      const result = await callBrokerExecute(userId, {
        action: params.side === "LONG" ? "createMarketBuyOrder" : "createMarketSellOrder",
        symbol: params.symbol,
        volume: params.volume,
        stopLoss: params.stopLoss,
        takeProfit: params.takeProfit,
        comment: params.comment,
      }, "abertura");
      if (!result.success && result.ambiguous) {
        requestOrphanWatch(userId);
        const lookup = await findPositionWithRetry(() => getLivePositions(userId), (p) => p.comment === params.comment, [2_000, 4_000, 6_000]);
        if (lookup.status === "found") {
          const p = lookup.position;
          console.warn(`[liveExecution] resposta perdida (${result.error}), mas a ordem EXECUTOU: posicao ${p.id} ${p.symbol} recuperada.`);
          return { success: true, fillPrice: p.openPrice, brokerPositionId: p.id, brokerStopLoss: p.stopLoss, brokerTakeProfit: p.takeProfit };
        }
        unresolvedUntil.set(userId, Date.now() + UNRESOLVED_HOLD_MS);
        if (lookup.status === "unknown") {
          tripLiveCircuitBreaker(`Ordem ${params.symbol} sem resposta (${result.error}) e a conta nao pode ser conferida -- estado real incerto.`);
        }
        span.setAttribute("order.rejected_reason", "sem_resposta");
        return { success: false, error: `Corretora nao respondeu (${result.error}) e a posicao nao apareceu na conta. O vigia segue conferindo.` };
      }
      if (!result.success) {
        span.setAttribute("order.rejected_reason", result.error ?? "erro_desconhecido");
        return { success: false, error: result.error };
      }

      const brokerPositionId = String(result.positionId ?? "");
      span.setAttribute("order.broker_position_id", brokerPositionId);
      if (!brokerPositionId) {
        requestOrphanWatch(userId);
        tripLiveCircuitBreaker("Ordem real aceita pela corretora mas sem positionId na resposta -- estado real desconhecido.");
        span.setAttribute("order.rejected_reason", "sem_position_id");
        return { success: false, error: "Ordem enviada mas resposta sem positionId -- circuit breaker acionado por seguranca." };
      }

      // Preco de preenchimento real: /broker/execute nao devolve o preco de
      // execucao no corpo (a MetaAPI confirma via trade result, nem sempre com
      // openPrice pronto na resposta síncrona) -- busca a posicao recem-aberta
      // pra pegar o preco real que a corretora de fato preencheu. Este é o
      // ponto de "confirmação de execução" do trace end-to-end: só aqui o
      // preenchimento real vira certo, não a resposta síncrona do envio.
      const lookup = await withSpan("order.confirm", { "order.broker_position_id": brokerPositionId }, () =>
        findPositionWithRetry(() => getLivePositions(userId), (p) => p.id === brokerPositionId && Number.isFinite(p.openPrice), [0, 2_000, 4_000]));
      const opened = lookup.status === "found" ? lookup.position : null;
      if (!opened) {
        requestOrphanWatch(userId);
        tripLiveCircuitBreaker(
          `Ordem real ${brokerPositionId} aceita mas nao encontrada/sem preco em getPositions logo em seguida -- estado real incerto.`
        );
        span.setAttribute("order.rejected_reason", "confirmacao_falhou");
        return { success: false, error: "Ordem enviada mas nao foi possivel confirmar preco real de preenchimento -- circuit breaker acionado." };
      }

      span.setAttribute("order.fill_price", opened.openPrice);
      return { success: true, fillPrice: opened.openPrice, brokerPositionId, brokerStopLoss: opened.stopLoss, brokerTakeProfit: opened.takeProfit };
    }
  );
}

export interface LiveCloseResult {
  success: boolean;
  error?: string;
  exitPrice?: number;
}

/** Fecha posição REAL por id, pro usuario dono da sessao. FAIL-CLOSED: se não confirmar preço real de saída, aciona o breaker em vez de inventar. */
export async function executeLiveClose(userId: string, brokerPositionId: string): Promise<LiveCloseResult> {
  return withSpan("order.close", { "order.broker_position_id": brokerPositionId, "trading.user_id": userId }, async (span) => {
  if (!(await canManageLivePosition(userId))) return { success: false, error: "Broker real nao conectado pra este usuario -- fechamento real impossivel." };

  const before = await getLivePositions(userId);
  const target = before.find((p) => String(p.id) === brokerPositionId);

  const result = await callBrokerExecute(userId, { action: "closePosition", positionId: brokerPositionId });
  if (!result.success) { span.setAttribute("order.rejected_reason", result.error ?? "erro_desconhecido"); return { success: false, error: result.error }; }

  // 2026-09-12: `result.success` acima so significa que /broker/execute
  // devolveu HTTP 200 -- e esse handler so confere o HTTP status da MetaAPI,
  // nunca o corpo da resposta de execucao (a MetaAPI pode aceitar a
  // requisicao e mesmo assim REJEITAR o fechamento na corretora, ex. posicao
  // ja fechada por outro lado, erro de mercado). Confirmado ao vivo: um
  // "fechamento" que retornou sucesso aqui deixou a posicao real aberta na
  // corretora, e a reconciliacao a readotou minutos depois como posicao
  // nova -- duplicando o rastreio da mesma posicao real. Corrigido
  // reconferindo getPositions DEPOIS do closePosition: so aceita sucesso se
  // a posicao de fato sumiu da lista real.
  const after = await getLivePositions(userId, true);
  const stillOpen = after.find((p) => String(p.id) === brokerPositionId);
  if (stillOpen) {
    tripLiveCircuitBreaker(
      `Posicao ${brokerPositionId} recebeu closePosition com sucesso reportado mas continua aberta na corretora -- fechamento real nao confirmado.`
    );
    span.setAttribute("order.rejected_reason", "fechamento_nao_confirmado");
    return { success: false, error: "Corretora aceitou o fechamento mas a posicao continua aberta de verdade -- circuit breaker acionado, fechamento NAO confirmado." };
  }

  // A resposta de fechamento da MetaAPI nao traz sempre um preco de saida
  // pronto -- usa o preco corrente (bid/ask) da posicao no momento do
  // fechamento, ja carregado em `before`, como aproximacao real mais
  // proxima disponivel sem outra chamada. Sem isso, nao fabrica preco.
  if (!target || !Number.isFinite(target.currentPrice)) {
    tripLiveCircuitBreaker(
      `Posicao ${brokerPositionId} fechada na corretora mas sem preco de referencia confiavel -- estado de PnL real incerto.`
    );
    span.setAttribute("order.rejected_reason", "sem_preco_referencia");
    return { success: false, error: "Posicao fechada na corretora mas sem preco confiavel pra registrar -- circuit breaker acionado." };
  }

  span.setAttribute("order.exit_price", target.currentPrice);
  return { success: true, exitPrice: target.currentPrice };
  });
}

export interface LiveAccountInfo {
  balance: number;
  equity: number;
  /** false = a corretora NAO aceita ordens nesta conta (ex.: conectada com senha de investidor). null = nao informado. */
  tradeAllowed?: boolean | null;
}

/**
 * 2026-12-18: reserva da leitura de saldo. A REST da MetaAPI (account-information) devolve 502 de forma intermitente e
 * a entrada real era recusada por "saldo nao lido". O streaming-relay grava o account_info real em live_account_state a
 * cada mudanca; vale se a linha for desta conta e tiver no maximo 90 s. Nunca fabrica saldo.
 */
async function getRelayAccountInfo(userId: string): Promise<LiveAccountInfo | null> {
  try {
    const sb = getServiceClient();
    const { data: cred } = await sb.from("broker_credentials").select("account_id").eq("user_id", userId).maybeSingle();
    if (!cred?.account_id) return null;
    const { data: row } = await sb
      .from("live_account_state")
      .select("account_info, updated_at")
      .eq("account_id", cred.account_id)
      .maybeSingle();
    const info = row?.account_info as { balance?: number; equity?: number; tradeAllowed?: boolean } | undefined;
    if (!row || !info || !Number.isFinite(Number(info.balance))) return null;
    if (Date.now() - new Date(row.updated_at as string).getTime() > 90_000) return null;
    return {
      balance: Number(info.balance),
      equity: Number(info.equity ?? info.balance),
      tradeAllowed: typeof info.tradeAllowed === "boolean" ? info.tradeAllowed : null,
    };
  } catch {
    return null;
  }
}

/** Saldo/equity REAIS da conta MetaAPI do usuario -- nunca simulado. null se a chamada falhar (fail-closed pro chamador decidir) ou se ele nao tiver broker conectado. */
export async function getLiveAccountInfo(userId: string): Promise<LiveAccountInfo | null> {
  if (!(await isUserBrokerConnected(userId))) return null;
  let result = await callBrokerExecute(userId, { action: "getAccountInfo" }, "leitura");
  if (result.transportError) {
    // Demorou: usa o relay se estiver fresco; sem ele, tenta a corretora mais uma vez.
    const relay = await getRelayAccountInfo(userId);
    if (relay) {
      console.warn(`[liveExecution] saldo real pela REST demorou; usando a leitura do relay: US$ ${relay.balance}.`);
      return relay;
    }
    result = await callBrokerExecute(userId, { action: "getAccountInfo" }, "leitura");
  }
  const info = result.success ? (result.accountInfo as { balance?: number; equity?: number; tradeAllowed?: boolean } | undefined) : undefined;
  if (!info || !Number.isFinite(info.balance)) {
    const relay = await getRelayAccountInfo(userId);
    if (relay) console.warn(`[liveExecution] saldo real pela REST falhou (${result.error ?? "sem dado"}); usando a leitura do relay: US$ ${relay.balance}.`);
    return relay;
  }
  return {
    balance: Number(info.balance),
    equity: Number(info.equity ?? info.balance),
    tradeAllowed: typeof info.tradeAllowed === "boolean" ? info.tradeAllowed : null,
  };
}

export interface LivePosition {
  id: string;
  symbol: string;
  type: string;
  volume: number;
  openPrice: number;
  currentPrice: number;
  stopLoss: number; // 0 = sem stop na corretora
  takeProfit: number; // 0 = sem alvo na corretora
  comment: string;
}

export interface LiveStopModifyResult {
  success: boolean;
  error?: string;
}

/** Move o STOP de uma posição real na corretora (POSITION_MODIFY) e CONFERE na lista real depois.
 * Fail-closed: só retorna sucesso se a corretora mostrar o stop pedido. Sem isso o banco ficaria dizendo um stop
 * que a corretora não tem -- exatamente o gap que deixava posição real sem proteção. */
export async function modifyLiveStopLoss(
  userId: string,
  brokerPositionId: string,
  stopLoss: number,
  takeProfit: number | null,
): Promise<LiveStopModifyResult> {
  if (!(await canManageLivePosition(userId))) return { success: false, error: "Broker real nao conectado pra este usuario." };
  if (!Number.isFinite(stopLoss) || stopLoss <= 0) return { success: false, error: "Stop invalido (nao finito ou <= 0)." };
  const body: Record<string, unknown> = { action: "modifyPosition", positionId: brokerPositionId, stopLoss };
  if (takeProfit != null && Number.isFinite(takeProfit) && takeProfit > 0) body.takeProfit = takeProfit;
  const result = await callBrokerExecute(userId, body);
  if (!result.success) return { success: false, error: result.error ?? "modifyPosition recusado pela corretora" };

  const after = await getLivePositions(userId, true);
  const pos = after.find((p) => p.id === brokerPositionId);
  if (!pos) {
    // Posição sumiu logo após o modify: quem decide o fechamento é a reconciliação; não é falha do stop.
    return { success: false, error: "Posicao nao existe mais na corretora depois do modify." };
  }
  const tolerance = Math.max(Math.abs(stopLoss) * 1e-5, 1e-8);
  if (Math.abs(pos.stopLoss - stopLoss) > tolerance) {
    tripLiveCircuitBreaker(
      `Stop da posicao ${brokerPositionId} pedido em ${stopLoss} mas a corretora mostra ${pos.stopLoss} -- alteracao NAO confirmada.`
    );
    return { success: false, error: `Corretora mostra stop ${pos.stopLoss}, pedido ${stopLoss} -- nao confirmado.` };
  }
  return { success: true };
}

/** Posições REAIS abertas na corretora agora, do usuario. Lança em falha (chamador decide fail-closed). */
export async function getLivePositions(userId: string, afterOrder = false): Promise<LivePosition[]> {
  let result = await callBrokerExecute(userId, { action: "getPositions" }, "leitura");
  if (result.transportError) result = await callBrokerExecute(userId, { action: "getPositions" }, "leitura");
  if (result.transportError && afterOrder) {
    tripLiveCircuitBreaker(`Ordem enviada mas a conferencia em getPositions falhou 2 vezes: ${result.error} -- estado real incerto.`);
  }
  if (result.success) positionsUnreadable.delete(userId);
  if (!result.success) throw new Error(result.error ?? "Falha ao buscar posicoes reais");
  const raw = (result.positions as any[]) ?? [];
  return raw.map((p) => ({
    id: String(p.id),
    symbol: String(p.symbol),
    type: String(p.type),
    volume: Number(p.volume),
    openPrice: Number(p.openPrice),
    currentPrice: Number(p.currentPrice),
    stopLoss: Number(p.stopLoss) || 0,
    takeProfit: Number(p.takeProfit) || 0,
    comment: String(p.comment ?? ""),
  }));
}
