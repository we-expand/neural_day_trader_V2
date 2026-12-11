// Pratica da LLM no PO3: le velas reais passadas (sem o futuro), diz a fase, e e corrigida pelo calculo mecanico.
// NAO treina o modelo: mede se ele entendeu a licao. Chamadas em serie, devagar (o motor divide a mesma cota).
import OpenAI from "openai";
import { readFileSync, writeFileSync } from "node:fs";
import { config } from "../src/config.js";
import { powerOfThree } from "../src/lessonContext.js";
import { loadHourly } from "./lib/harness.js";

const lesson = "## 13." + readFileSync("METODO_OPERACIONAL.md", "utf8").split("\n## 13.")[1];
const client = new OpenAI({ apiKey: config.llmApiKey, baseURL: config.llmBaseUrl, timeout: 120_000, maxRetries: 1 });
const ny = new Intl.DateTimeFormat("en-GB", { timeZone: "America/New_York", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// Modelo reserva por padrao (nao disputa a cota do principal); stream evita queda em resposta longa.
const model = process.env.PO3_MODEL || config.llmFallbackModels[0] || config.llmModel;
const { candles } = await loadHourly("BTCUSDT");
// Casos: 3 de cada fase, espalhados pelos ultimos 60 dias.
const FASES = ["ACUMULACAO", "ROMPIMENTO_EM_ABERTO", "MANIPULACAO_COM_RETORNO", "DISTRIBUICAO"] as const;
const cases: { i: number }[] = [];
for (const [k, fase] of FASES.entries()) {
  let found = 0;
  for (let i = candles.length - 1440 + k * 37; i < candles.length && found < 3; i += 31) {
    if (powerOfThree(candles.slice(i - 72, i))?.fase === fase) { cases.push({ i }); found++; i += 240; }
  }
}

const rows: object[] = [];
for (const { i } of cases) {
  const truth = powerOfThree(candles.slice(i - 72, i))!;
  const table = candles.slice(i - 40, i).map((c) => `${ny.format(c.timestamp)} O=${c.open} H=${c.high} L=${c.low} C=${c.close}`).join("\n");
  const prompt = `${lesson}\n\nEXERCICIO. Voce NAO tem o campo licoes.po3: leia as velas de 1H (horario de Nova York, todas fechadas). Abertura do dia = vela das 00:00 do dia mais recente. Acumulacao = maxima e minima das velas 00:00, 01:00 e 02:00. Furar = pavio fora da faixa; retorno = FECHAMENTO de volta para dentro pelo lado furado; distribuicao = depois do retorno, FECHAMENTO fora pelo lado oposto.\n${table}\n\nResponda SOMENTE com JSON: {"fase":"${FASES.join("|")}","ladoFurado":"ACIMA|ABAIXO|null","motivo":"1 frase"}`;
  try {
    const stream = await client.chat.completions.create({ model, temperature: 0.1, max_tokens: 6000, stream: true, messages: [{ role: "user", content: prompt }] });
    let text = "";
    for await (const part of stream) text += part.choices[0]?.delta?.content ?? "";
    const ans = JSON.parse(text.match(/\{[^{}]*"fase"[\s\S]*?\}/)?.[0] ?? "null") as { fase: string; ladoFurado: string | null; motivo: string } | null;
    const row = {
      quando: new Date(candles[i - 1]!.timestamp).toISOString(),
      certo: truth.fase, resposta: ans?.fase ?? "SEM_RESPOSTA",
      ladoCerto: String(truth.ladoFurado), ladoResposta: String(ans?.ladoFurado ?? null),
      motivo: ans?.motivo,
    };
    rows.push(row);
    console.log(JSON.stringify(row));
  } catch (err) {
    console.log("falha de chamada:", err instanceof Error ? err.message : err);
  }
  await new Promise((r) => setTimeout(r, 8000));
}
const ok = rows as { certo: string; resposta: string; ladoCerto: string; ladoResposta: string }[];
console.log(`\nfase certa ${ok.filter((r) => r.certo === r.resposta).length}/${ok.length} | lado certo ${ok.filter((r) => r.ladoCerto === r.ladoResposta).length}/${ok.length} | casos ${cases.length}`);
writeFileSync("reports/po3-pratica.json", JSON.stringify({ model, rows }, null, 2));
