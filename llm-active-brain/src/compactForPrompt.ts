// 2026-12-08: o ciclo estourava o contexto de 49152 (prompt ~48-49k, finish_reason=length, ciclo sem decisao).
// Enxuga SO a copia que entra no historico enviado ao modelo. O resultado completo continua indo pro console,
// ledger, painel de atividade e para as travas -- nada aqui altera o que o codigo usa pra decidir.

const MAX_THOUGHT_CHARS = 600;
const MAX_REASONING_CHARS = 1500;

type Obj = Record<string, any>;

// Tira null/undefined e as casas decimais que so gastam token (50.123456789 -> 50.1235).
function slim(v: any): any {
  if (typeof v === "number") {
    if (!Number.isFinite(v) || Number.isInteger(v)) return v;
    return Math.abs(v) >= 1000 ? Number(v.toFixed(2)) : Number(v.toPrecision(6));
  }
  if (Array.isArray(v)) return v.map(slim);
  if (v && typeof v === "object") {
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x !== null && x !== undefined)
        .map(([k, x]) => [k, slim(x)])
    );
  }
  return v;
}

function compactDance(dance: Obj): Obj {
  const leituras = Object.fromEntries(
    Object.entries((dance.leituras ?? {}) as Obj).map(([tf, r]: [string, any]) => [
      tf,
      r
        ? `est ${r.dir} ${r.k}/${r.d}${r.cruzouAgora ? " CRUZOU" : ""}${r.macd ? `, macd ${r.macd} ${r.degraus} degraus` : ""}`
        : "sem dado",
    ])
  );
  return { ...dance, leituras };
}

function compactFib(fib: Obj): Obj {
  const { leitura, niveis, degraus, proximoDegrau, ...rest } = fib;
  // A "leitura" repete os campos ao lado mais um texto fixo; so a perna (de -> ate) nao esta em outro campo.
  const perna = /(\d+(?:\.\d+)?) (?:->|→) (\d+(?:\.\d+)?)/.exec(String(leitura ?? ""));
  const nivel = (n: Obj, hit: boolean) => `${n.ratio}=${slim(n.price)}${hit ? " ok" : ""}`;
  return {
    ...rest,
    ...(perna ? { perna: `${perna[1]}->${perna[2]}` } : {}),
    ...(niveis ? { niveis: niveis.map((n: Obj) => nivel(n, n.alcancado)).join(", ") } : {}),
    ...(degraus ? { degraus: degraus.map((d: Obj) => nivel(d, d.rompido)).join(", ") } : {}),
    ...(proximoDegrau ? { proximoDegrau: `${nivel(proximoDegrau, false)} (a ${proximoDegrau.distanciaPct}%)` } : {}),
  };
}

function compactStochastic(s: Obj): Obj {
  const { rawK, directionalHint, ...rest } = s;
  // O texto so acrescenta algo quando ha cruzamento ou zona extrema.
  return rest.crossing || rest.label !== "NEUTRO" ? { ...rest, directionalHint } : rest;
}

function compactQuote(q: Obj): Obj {
  // Cotacao de fallback (indicadores nulos) ja e curta e o aviso depende dos null: passa como veio.
  if (q.error || q.trend === null && q.macd === null) return q;
  const out: Obj = { ...q };
  for (const k of ["tickAgeSeconds", "stale"]) if (!q.stale) delete out[k];
  if (out.dancaDosTempos) out.dancaDosTempos = compactDance(out.dancaDosTempos);
  if (out.fibonacci) out.fibonacci = compactFib(out.fibonacci);
  if (out.stochastic) out.stochastic = compactStochastic(out.stochastic);
  if (out.stochasticLongTerm) out.stochasticLongTerm = compactStochastic(out.stochasticLongTerm);
  if (out.marketDirection) {
    const { consensus, agreement } = out.marketDirection;
    out.marketDirection = {
      consensus,
      agreement: String(agreement ?? "").replace(/ Operar so .*$/, "").replace(/ \(define o lado\)|, so consulta/g, ""),
    };
  }
  if (out.smcZones) {
    const { nearestZones, lastStructureEvent } = out.smcZones;
    out.smcZones = {
      nearestZones: (nearestZones ?? []).map(
        (z: Obj) => `${z.type} ${slim(z.priceLow)}-${slim(z.priceHigh)} forca ${z.strength}${z.mitigated ? " mitigada" : ""}`
      ),
      ...(lastStructureEvent ? { lastStructureEvent: `${lastStructureEvent.kind} ${lastStructureEvent.direction}` } : {}),
    };
  }
  if (out.hmmRegime) {
    const { sampleSize, ...hmm } = out.hmmRegime;
    out.hmmRegime = hmm;
  }
  if (out.candlePatterns) {
    const { patternCandleTimestamp, ...candles } = out.candlePatterns;
    out.candlePatterns = candles;
  }
  return slim(out);
}

export function toolResultForPrompt(name: string, result: unknown): string {
  if (name === "get_mt5_quote" && result && typeof result === "object") return JSON.stringify(compactQuote(result as Obj));
  // "stop" devolve o proprio motivo, que ja esta nos argumentos da chamada.
  if (name === "stop") return JSON.stringify({ stopped: true });
  return JSON.stringify(result);
}

const clip = (s: string, max: number) =>
  s.length <= max ? s : `${s.slice(0, Math.ceil(max * 0.6))} [...] ${s.slice(-Math.floor(max * 0.4))}`;

// Copia da resposta do modelo para o historico: encurta pensamentos longos (o texto inteiro ja foi pro log).
// Nao altera `message`, que ainda e usada para executar as ferramentas.
export function assistantMessageForPrompt<T extends object>(message: T): T {
  const copy: Obj = { ...message };
  if (typeof copy.reasoning === "string") copy.reasoning = clip(copy.reasoning, MAX_REASONING_CHARS);
  if (copy.tool_calls) {
    copy.tool_calls = copy.tool_calls.map((call: Obj) => {
      if (call.function?.name !== "log_thought") return call;
      try {
        const { thought } = JSON.parse(call.function.arguments);
        if (typeof thought !== "string") return call;
        return { ...call, function: { ...call.function, arguments: JSON.stringify({ thought: clip(thought, MAX_THOUGHT_CHARS) }) } };
      } catch {
        return call;
      }
    });
  }
  return copy as T;
}

// 2026-12-08: ciclos longos ainda estouravam porque o modelo recota o mesmo ativo (16 cotacoes, 7 repetidas).
// So a cotacao mais nova de cada simbolo fica inteira no historico; a anterior vira uma linha.
export function supersedeOlderQuote(latest: Map<string, Obj>, name: string, result: unknown, message: Obj): void {
  if (name !== "get_mt5_quote") return;
  const q = (result ?? {}) as Obj;
  // Erro ou fallback (indicadores nulos) nao substitui uma leitura completa.
  if (q.error || !q.symbol || (q.trend === null && q.macd === null)) return;
  const older = latest.get(q.symbol);
  if (older) {
    const o = JSON.parse(older.content);
    older.content = JSON.stringify({ symbol: o.symbol, price: o.price, veredito: o.dancaDosTempos?.veredito, aviso: "cotacao antiga; vale a mais nova abaixo" });
  }
  latest.set(q.symbol, message);
}

// Acima deste tamanho estimado de prompt, as rodadas anteriores a ultima perdem o raciocinio e encurtam os textos.
export const SHRINK_ABOVE_TOKENS = 40_000;
const OLD_TEXT_CHARS = 200;
const LONG_TEXT_ARG: Record<string, string> = { log_thought: "thought", open_position: "reasoning", close_position: "reasoning", increase_position: "reasoning" };

export function shrinkOlderTurns(messages: object[]): void {
  const history = messages as Obj[];
  const lastTurn = history.map((m) => m.role).lastIndexOf("assistant");
  for (const m of history.slice(0, Math.max(0, lastTurn))) {
    if (m.role !== "assistant") continue;
    delete m.reasoning;
    for (const call of m.tool_calls ?? []) {
      const key = LONG_TEXT_ARG[call.function?.name];
      if (!key) continue;
      try {
        const args = JSON.parse(call.function.arguments);
        if (typeof args[key] !== "string" || args[key].length <= OLD_TEXT_CHARS + 10) continue;
        // Seguro mexer: so rodadas ja executadas chegam aqui.
        call.function = { ...call.function, arguments: JSON.stringify({ ...args, [key]: clip(args[key], OLD_TEXT_CHARS) }) };
      } catch {
        // argumentos invalidos ficam como estao
      }
    }
  }
}
