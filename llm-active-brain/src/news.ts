/**
 * Manchetes reais do dia (RSS de Investing.com/Cointelegraph/CNBC/Money
 * Times, já agregadas pelo endpoint `/news/aggregate` que o Dashboard usa --
 * ver `NEWS_FEEDS_PT`/`NEWS_FEEDS_EN` em `supabase/functions/server/index.ts`)
 * pro LLM Brain ler o contexto do dia, não só o preço.
 *
 * 🔴 2026-09-08 (pedido direto do Cleber, mesma sessão do fix de
 * trendLongTerm): "a IA tem que fazer leitura das notícias do dia... de 3
 * em 3 horas, registrar e entender." Reaproveita o MESMO endpoint real que
 * o Dashboard já usa (gratuito, RSS puro, nunca fabrica manchete -- ver
 * comentário no topo de `/news/aggregate`) em vez de contratar um provedor
 * pago novo. Cache de 3h (pedido explícito), pra não bater no endpoint a
 * cada ciclo -- `getMarketNewsBriefing` devolve `fetchedAt` pra quem chamar
 * saber se veio de um fetch novo (pra decidir se registra no log de
 * atividade ou só reusa o contexto já injetado no ciclo anterior).
 *
 * Nunca decide sozinho, só CONTEXTO -- mesma disciplina de regime/agenda
 * econômica/candlePatterns (ver princípios em agent.ts). Pesquisa anterior
 * do projeto (ver CLAUDE.md, "calendário/macro sem efeito direcional
 * utilizável") já mostrou que notícia/calendário não tem edge direcional
 * comprovado -- o valor real aqui é o LLM não operar cego ao que está
 * acontecendo no mundo, não uma promessa de sinal.
 */

import { config } from "./config.js";

export interface NewsHeadline {
  title: string;
  source: string;
  category: "crypto" | "macro" | "forex";
  timestamp: number;
}

export interface MarketNewsBriefing {
  fetchedAt: number;
  headlines: NewsHeadline[];
}

// 14/10 (pedido do Cleber: "se ele ficar esperando de 3 em 3 horas, o mundo acaba em 3 horas"): era 3h, agora 2 min.
// Ajustavel por MT5_NEWS_CACHE_SECONDS. O RSS gratuito ainda tem atraso proprio da fonte (minutos).
const NEWS_CACHE_TTL_MS = Math.max(30, Number(process.env.MT5_NEWS_CACHE_SECONDS ?? 120)) * 1000;
// Depois de uma falha, tenta de novo bem antes do TTL normal (antes ficava 2 min sem tentar).
const NEWS_RETRY_AFTER_FAILURE_MS = 20_000;

/**
 * 2026-12-17 (noite, pedido do Cleber: "a busca por noticias nao pode falhar"). Causa medida no
 * ai_brain_activity_log: as 6 recusas "NOTICIAS/BRIEFING NAO LIDOS" vieram 16 a 22 min depois da ultima
 * leitura, porque a leitura so acontecia no INICIO de cada ciclo e o ciclo leva 15-24 min com o modelo local.
 * Agravante: uma falha de rede sobrescrevia a ultima leitura BOA com null. Agora:
 *  - a ultima leitura boa fica guardada (falha nao apaga o que ja foi lido de verdade);
 *  - um timer renova as manchetes a cada minuto, independente do ciclo (startNewsRefresher);
 *  - dois caminhos de fonte: o agregador da plataforma e, se ele falhar, os mesmos RSS lidos direto daqui;
 *  - na hora de abrir posicao, se a leitura estiver velha, busca na hora antes de recusar (ensureFreshNews).
 * Nunca fabrica manchete: sem fonte real respondendo, a trava continua recusando.
 */
let lastSuccess: { at: number; briefing: MarketNewsBriefing } | null = null;
let lastAttemptAt = 0;
let lastAttemptFailed = false;
let inFlight: Promise<MarketNewsBriefing | null> | null = null;

/**
 * 2026-12-17 (pedido do Cleber: "toda vez que ligar a IA tem que checar notícia, senão ela vai operar um
 * treco que ela não sabe"). TRAVA de abertura: true só se houve leitura REAL de manchetes que deu certo
 * dentro de `maxAgeMs`. Sem leitura (motor recém-ligado, fonte fora, falha de rede) devolve false e a
 * abertura de posição é recusada. Nunca fabrica manchete.
 */
export function newsReadOk(maxAgeMs: number): boolean {
  return Boolean(lastSuccess) && Date.now() - (lastSuccess?.at ?? 0) < maxAgeMs;
}

/** Idade (ms) da ultima leitura real que deu certo; null se nunca houve. */
export function lastNewsReadAgeMs(): number | null {
  return lastSuccess ? Date.now() - lastSuccess.at : null;
}

// Mesmas fontes do agregador da plataforma (NEWS_FEEDS_EN + NEWS_FEEDS_ASIA em
// supabase/functions/server/index.ts). Usadas so quando o agregador nao responde.
const DIRECT_FEEDS: Array<{ url: string; category: NewsHeadline["category"]; source: string }> = [
  { url: "https://www.investing.com/rss/news_301.rss", category: "crypto", source: "Investing.com" },
  { url: "https://cointelegraph.com/rss", category: "crypto", source: "Cointelegraph" },
  { url: "https://www.investing.com/rss/news_1.rss", category: "forex", source: "Investing.com" },
  { url: "https://www.investing.com/rss/news_95.rss", category: "macro", source: "Investing.com" },
  { url: "https://www.cnbc.com/id/20910258/device/rss/rss.html", category: "macro", source: "CNBC" },
  { url: "https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml", category: "macro", source: "Channel News Asia" },
];

function decodeXml(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

async function fetchDirectFeed(feed: (typeof DIRECT_FEEDS)[number]): Promise<NewsHeadline[]> {
  const res = await fetch(feed.url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; NeuralDayTrader/1.0)", Accept: "application/rss+xml, application/xml, text/xml" },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return [];
  const xml = await res.text();
  const items = xml.match(/<item[\s>][\s\S]*?<\/item>/g) ?? [];
  const out: NewsHeadline[] = [];
  for (const item of items.slice(0, 10)) {
    const title = decodeXml(item.match(/<title[^>]*>([\s\S]*?)<\/title>/)?.[1] ?? "");
    if (!title) continue;
    const date = item.match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/)?.[1] ?? item.match(/<dc:date[^>]*>([\s\S]*?)<\/dc:date>/)?.[1];
    const ts = date ? Date.parse(decodeXml(date)) : NaN;
    // Sem data real a manchete nao entra: idade inventada enganaria a IA.
    if (!Number.isFinite(ts)) continue;
    out.push({ title, source: feed.source, category: feed.category, timestamp: ts });
  }
  return out;
}

/** Caminho reserva: lê os RSS direto deste computador. Junta, tira repetidas e ordena da mais nova. */
async function fetchDirectHeadlines(): Promise<NewsHeadline[] | null> {
  const settled = await Promise.allSettled(DIRECT_FEEDS.map((f) => fetchDirectFeed(f)));
  const seen = new Set<string>();
  const all: NewsHeadline[] = [];
  for (const r of settled) {
    if (r.status !== "fulfilled") continue;
    for (const h of r.value) {
      const key = h.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(h);
    }
  }
  if (all.length === 0) return null;
  all.sort((a, b) => b.timestamp - a.timestamp);
  return all.slice(0, 30);
}

/** Caminho principal: agregador da plataforma (mesmo endpoint do Dashboard). null se não respondeu. */
async function fetchAggregatedHeadlines(): Promise<NewsHeadline[] | null> {
  // 🔴 2026-09-15 (pedido direto do Cleber): `lang=en` -- mercado americano/global, não pauta brasileira.
  // 🔴 2026-09-22 (pedido do Cleber): `includeAsia=1` -- a cesta opera ativos asiáticos o tempo todo.
  const url = `${config.neuralSupabaseUrl}/functions/v1/server/news/aggregate?lang=en&includeAsia=1`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${config.neuralSupabaseAnonKey}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return null;
  const result = (await res.json()) as { items?: Array<Record<string, unknown>> };
  if (!Array.isArray(result.items)) return null;
  const headlines = result.items
    .map((item): NewsHeadline | null => {
      const title = String(item.title ?? "").trim();
      const category = item.category;
      if (!title || (category !== "crypto" && category !== "macro" && category !== "forex")) return null;
      const timestamp = Number(item.timestamp);
      return {
        title,
        source: String(item.source ?? "?"),
        category,
        timestamp: Number.isFinite(timestamp) ? timestamp : Date.now(),
      };
    })
    .filter((h): h is NewsHeadline => h !== null);
  return headlines.length > 0 ? headlines : null;
}

async function fetchHeadlinesWithFallback(): Promise<{ headlines: NewsHeadline[]; via: string } | null> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const h = await fetchAggregatedHeadlines();
      if (h) return { headlines: h, via: "agregador" };
    } catch {
      /* tenta de novo / cai no caminho direto */
    }
    if (attempt === 1) await new Promise((r) => setTimeout(r, 1_500));
  }
  try {
    const h = await fetchDirectHeadlines();
    if (h) return { headlines: h, via: "rss-direto" };
  } catch {
    /* nenhuma fonte respondeu */
  }
  return null;
}

/**
 * Manchetes reais (dedupadas, balanceadas entre crypto/macro/forex). Devolve a última leitura BOA quando a
 * busca nova falha (com `fetchedAt` da leitura real, nunca do momento da falha). `null` só se nunca houve
 * leitura real. `force` ignora o cache e busca agora.
 */
export async function getMarketNewsBriefing(opts: { force?: boolean } = {}): Promise<MarketNewsBriefing | null> {
  const now = Date.now();
  const successFresh = lastSuccess && now - lastSuccess.at < NEWS_CACHE_TTL_MS;
  const waitAfterFailure = lastAttemptFailed && now - lastAttemptAt < NEWS_RETRY_AFTER_FAILURE_MS;
  if (!opts.force && (successFresh || waitAfterFailure)) return lastSuccess?.briefing ?? null;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    lastAttemptAt = Date.now();
    const got = await fetchHeadlinesWithFallback();
    if (!got) {
      lastAttemptFailed = true;
      if (!lastSuccess || Date.now() - lastSuccess.at > 5 * 60_000) {
        console.warn(`[news] nenhuma fonte de noticias respondeu (agregador e RSS direto). Ultima leitura boa: ${lastSuccess ? Math.round((Date.now() - lastSuccess.at) / 60_000) + " min atras" : "nunca"}.`);
      }
      return lastSuccess?.briefing ?? null;
    }
    if (got.via !== "agregador") console.warn(`[news] agregador da plataforma falhou; manchetes lidas direto dos RSS (${got.headlines.length}).`);
    lastAttemptFailed = false;
    const briefing: MarketNewsBriefing = { fetchedAt: Date.now(), headlines: got.headlines };
    lastSuccess = { at: briefing.fetchedAt, briefing };
    return briefing;
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

/** Garante leitura recente antes de uma decisão: se a última leitura boa passou de `maxAgeMs`, busca agora. */
export async function ensureFreshNews(maxAgeMs: number): Promise<boolean> {
  if (newsReadOk(maxAgeMs)) return true;
  await getMarketNewsBriefing({ force: true }).catch(() => null);
  return newsReadOk(maxAgeMs);
}

let refresherTimer: ReturnType<typeof setInterval> | undefined;

/** Renova as manchetes em segundo plano, a cada `intervalMs`, sem depender do ritmo do ciclo da IA. */
export function startNewsRefresher(intervalMs = 60_000): void {
  if (refresherTimer) return;
  void getMarketNewsBriefing({ force: true }).catch(() => null);
  refresherTimer = setInterval(() => {
    void getMarketNewsBriefing({ force: true }).catch(() => null);
  }, intervalMs);
  refresherTimer.unref?.();
}

/** Idade legivel da manchete: minutos ate 2h, horas depois. */
export function ageLabel(timestamp: number): string {
  const min = Math.max(0, Math.round((Date.now() - timestamp) / 60_000));
  return min < 120 ? `${min} min` : `${Math.round(min / 60)}h`;
}

/** Formata as manchetes num bloco de texto curto pro prompt do ciclo. */
export function formatNewsBlock(briefing: MarketNewsBriefing): string {
  if (briefing.headlines.length === 0) return "";
  const byCategory: Record<string, NewsHeadline[]> = { macro: [], crypto: [], forex: [] };
  for (const h of briefing.headlines) byCategory[h.category]?.push(h);
  const lines: string[] = [];
  for (const cat of ["macro", "crypto", "forex"] as const) {
    const items = byCategory[cat].slice(0, 4);
    if (items.length === 0) continue;
    const label = cat === "macro" ? "Macro/EUA" : cat === "crypto" ? "Cripto" : "Forex";
    lines.push(`${label}: ${items.map((h) => `"${h.title}" (${h.source}, há ${ageLabel(h.timestamp)})`).join(" | ")}`);
  }
  if (lines.length === 0) return "";
  return `\n\nNotícias reais (RSS, atualizadas a cada poucos minutos; contexto -- não é sinal mecânico):\n${lines.join("\n")}`;
}
