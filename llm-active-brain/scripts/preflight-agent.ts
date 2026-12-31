/**
 * Agente de preflight operado pela LLM DO PROJETO (mesmo provedor/modelo do motor, .env).
 * A LLM escolhe os testes e explica o resultado. Ela não envia ordem, não altera nada e não decide o
 * veredito: ele sai do código (verdict()); teste que ela não rodar entra como NAO_TESTADO (reprova).
 *
 *   npx tsx scripts/preflight-agent.ts
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import OpenAI from "openai";
import { config } from "../src/config.js";
import { CHECKS, results, report, verdict } from "./preflight-live.js";

const client = new OpenAI({ apiKey: config.llmApiKey, baseURL: config.llmBaseUrl, timeout: 90_000, maxRetries: 1 });
const models = [config.llmModel, ...(process.env.LLM_FALLBACK_MODELS ?? "").split(",")].map((m) => m.trim()).filter(Boolean);

async function ask(messages: OpenAI.Chat.ChatCompletionMessageParam[], tools?: OpenAI.Chat.ChatCompletionTool[]) {
  let lastError: unknown;
  for (const model of models) {
    try {
      const res = await client.chat.completions.create({ model, messages, tools, temperature: 0, max_tokens: 4096 });
      return { model, message: res.choices[0].message };
    } catch (e) {
      lastError = e;
      console.warn(`[agente] ${model} falhou: ${e instanceof Error ? e.message : e}`);
    }
  }
  throw lastError;
}

async function main() {
  const tools: OpenAI.Chat.ChatCompletionTool[] = Object.entries(CHECKS).map(([name, c]) => ({
    type: "function",
    function: { name, description: c.description, parameters: { type: "object", properties: {} } },
  }));
  const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
    {
      role: "system",
      content:
        "Você é o agente de testes pré-dinheiro-real do Neural Day Trader. Execute TODAS as ferramentas, uma vez cada. " +
        "Depois escreva em português simples: o que falhou, o risco de cada falha para o dinheiro e a ordem de correção. " +
        "Use só os dados devolvidos pelas ferramentas; não invente número, causa nem garantia. Nunca diga que está liberado se houver falha crítica.",
    },
    { role: "user", content: "Rode a bateria e me diga se a tecnologia está pronta para dinheiro real." },
  ];
  const done = new Set<string>();
  let diagnosis = "";
  let usedModel = "";
  for (let step = 0; step < 12 && !diagnosis; step++) {
    const { model, message } = await ask(messages, tools);
    usedModel = model;
    messages.push(message);
    if (!message.tool_calls?.length) {
      if (done.size < tools.length) {
        messages.push({ role: "user", content: `Faltam: ${Object.keys(CHECKS).filter((k) => !done.has(k)).join(", ")}. Execute.` });
        continue;
      }
      diagnosis = message.content ?? "";
      break;
    }
    for (const call of message.tool_calls) {
      const name = call.function.name;
      const from = results.length;
      let output: string;
      if (!CHECKS[name]) output = "ferramenta inexistente";
      else if (done.has(name)) output = "já executada";
      else {
        console.log(`\n[agente → ${name}]`);
        try {
          await CHECKS[name].run();
        } catch (e) {
          report(name, "FALHA", e instanceof Error ? e.message : String(e));
        }
        done.add(name);
        output = JSON.stringify(results.slice(from));
      }
      messages.push({ role: "tool", tool_call_id: call.id, content: output });
    }
  }
  for (const name of Object.keys(CHECKS)) if (!done.has(name)) report(name, "NAO_TESTADO", "a LLM não executou este teste");
  const v = verdict();
  const text = `Preflight por LLM — ${new Date().toLocaleString("pt-BR")} — modelo ${usedModel}\n\n${v.text}\n\n--- Diagnóstico da LLM (conferir contra os itens acima) ---\n${diagnosis || "(a LLM não entregou diagnóstico)"}\n`;
  writeFileSync(fileURLToPath(new URL("../reports/preflight-agente.md", import.meta.url)), text);
  console.log(`\n${"=".repeat(60)}\n${text}`);
  return v.ok ? 0 : 1;
}

main().then((code) => process.exit(code), (e) => { console.error("[agente] LLM indisponível:", e instanceof Error ? e.message : e); process.exit(2); });
