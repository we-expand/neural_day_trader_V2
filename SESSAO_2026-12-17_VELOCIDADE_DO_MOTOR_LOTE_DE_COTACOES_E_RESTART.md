# Sessão 2026-12-17 — velocidade do motor (llm-active-brain), lote de cotações e restart

## Pedido

O Cleber achou a análise da IA muito lenta e pediu para otimizar a velocidade.
Depois, autorizou o restart do motor ao vivo.

## Contexto do motor no momento

- Conta real Infinox (MT5 live, `MT5_LIVE_EXECUTION_ENABLED=true`), com ordens reais.
- LLM: Ollama local, modelo `qwen35-trading-48k` (Qwen3.5 4B, 100% GPU, contexto 49152).
- `.env` relevante: `MAX_ITERATIONS=30`, `CYCLE_DELAY_SECONDS=40`, `LLM_MAX_TOKENS=12288`, `LLM_CALL_TIMEOUT_MS=300000`, `MT5_DESK_MODE=off`.
- Antes da sessão, havia mudança não commitada em `agent.ts` e `marketBriefing.ts` (briefing de mercado em segundo plano, feita na sessão anterior, S1935).

## Diagnóstico (medido no ledger `ledger/actions.json`, não suposição)

1. **Cotações sequenciais, o maior custo de ferramenta.** O `log_thought`/`get_mt5_quote` cai na mesma categoria `thought` do ledger (fallback de `LEDGER_TYPE_BY_TOOL`). O intervalo mediano entre entradas consecutivas dessa categoria dentro de uma iteração foi de **~8,3 s**, p90 ~15 s. Ou seja, cada cotação levava ~8 s e rodavam uma após a outra.
   - Causa: o cache de cotação (`QUOTE_CACHE_TTL_MS = 12 s`, `mt5Broker.ts`) vence antes da próxima iteração, porque o modelo leva dezenas de segundos para responder. Então quase toda cotação era um REST individual (`fetchTicks([symbol])`).
2. **Pausa fixa de 3 s entre iterações** (`if (iteration > 1) await sleep(3000)`, `agent.ts`). Existia por causa do TPM do free tier do Groq. Com Ollama local não tem sentido: são até 29 esperas de 3 s por ciclo.
3. **Tempo do modelo.** Intervalo mediano entre a última ferramenta de uma iteração e a primeira da seguinte: ~21 s (n=779, p75 ~56 s). Não foi possível medir a geração com precisão, e a hipótese principal é o **raciocínio nativo (thinking) do Qwen3.5**, que gera muitos tokens antes de cada tool call. Não foi alterado porque muda a qualidade das decisões: o teste de `/no_think` de 06/09 regrediu (o modelo passou a inventar símbolos).
   - Tentativa de benchmark com Ollama foi abortada: o Ollama roda 1 slot (`-np 1`) e o teste ficou na fila atrás do motor ao vivo. Não repetir benchmark no mesmo servidor sem janela.
4. **Cadência**: `CYCLE_DELAY_SECONDS=40` deixa 40 s de espera entre ciclos. Não alterado (decisão de cadência do Cleber).

## Mudanças (código, não commitado)

Pasta: `llm-active-brain/src/`

- **`agent.ts`**
  - Antes de executar o lote de tool calls, se o modelo pediu 2 ou mais `get_mt5_quote` distintos e sem cache fresco, chama `primeQuotes(symbols)` uma única vez. Log: `-> cotacoes em lote (1 pedido): ...`.
  - Só preenche o cache. Cada `getQuote` continua com o mesmo retry (3 tentativas), a mesma checagem de stale e o mesmo alvo. Se o lote falhar, cai no caminho antigo sequencial.
  - A pausa de 3 s virou `config.llmIterationSleepMs` (só roda se > 0).
  - Import: `getQuote as getMt5Quote, primeQuotes, hasFreshQuote`.
- **`mt5Broker.ts`**: nova função exportada `hasFreshQuote(symbol)` (sem rede; usa `getFreshCachedQuote`).
- **`config.ts`**: `llmIterationSleepMs: Number(process.env.LLM_ITERATION_SLEEP_MS ?? (llmProvider === "ollama" ? 0 : 3000))`. Com Ollama, o default é 0. Outros provedores mantêm 3000.
- **`marketBriefing.ts`** (da sessão anterior, incluído): `cachedMarketBriefing()` e `kickMarketBriefing()`. O briefing é lido do cache e atualizado em segundo plano, sem bloquear o ciclo. A primeira leitura do processo ainda espera. A trava de abertura continua exigindo leitura recente (15 min), então briefing atrasado não libera entrada sozinho.

Não foi tocado: lógica de decisão, vetos, stops, alvos, sizing e `.env`.

## Verificação

- `tsc --noEmit -p llm-active-brain`: nenhum erro em `src/`. Os 20 erros são em `scripts/` e já existiam antes.
- `npm run validate` (raiz): 37/37 OK, 0 falharam.

## Restart (autorizado pelo Cleber nesta sessão)

- Backup do log anterior feito antes: `llm-active-brain/llm-brain.pre-restart-<timestamp>.log`.
- `./restart.sh` executado às **20:06 BRT (23:06Z)**. Processo único: PID real `11419` (é o que está no `llm-brain.pid`). O wrapper `tsx` é 11413.
- Confirmado no log novo: `-> cotacoes em lote (1 pedido): SOLUSD, XETUSD, EURUSD, NAS100, SPX500, GER40, XAGUSD` na iteração 3 do ciclo 1. Sete `get_mt5_quote` seguidos vieram do cache, sem REST individual.
- Reconciliação: duas posições BTCUSD reais adotadas automaticamente no boot (`1258330408`, `1258330410`). Isso já era o comportamento esperado.

## Medição pós-restart (amostra pequena, ainda não conclusiva)

- Intervalo mediano entre iterações: **~48 s** (n=3), contra cerca de 75 s estimados pelo ledger antigo. As duas medidas não são diretamente comparáveis (amostras e momentos diferentes). Precisa de mais ciclos para confirmar.
- Nenhum erro novo nas primeiras iterações.

## Avisos já existentes (não causados por esta sessão)

- `BTCUSD devolveu o MESMO preço` várias vezes seguidas (até 8x), no ciclo 1 pós-restart. Já aparecia no log pré-restart. É aviso de feed possivelmente travado; vale observar.
- `GER40: tick REAL porém OBSOLETO (4020 s)`. Provavelmente mercado fechado, marcado como stale (open_position bloqueia).
- `spreadCollector` com timeout ocasional.

## Pendências

1. **Commit não feito.** Comando (rodar pelo Cleber):
   ```bash
   cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader
   git add llm-active-brain/src/agent.ts llm-active-brain/src/config.ts llm-active-brain/src/mt5Broker.ts llm-active-brain/src/marketBriefing.ts
   git commit -m "perf(motor): cotações em lote por iteração, sem pausa fixa de 3s com Ollama, briefing em segundo plano" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
   ```
2. **Medir de verdade a velocidade**: acompanhar ~10 ciclos e comparar o intervalo mediano entre iterações com o ledger (`ledger/actions.json`, pós 23:06Z) contra a referência de ~75 s.
3. **Thinking do Qwen3.5** é o maior custo que sobra e não foi tocado. Desligar muda decisões: exige A/B com amostra antes de adotar.
4. **`CYCLE_DELAY_SECONDS=40`**: decisão de cadência do Cleber.
5. **Avisos de feed** do BTCUSD (preço repetido) e do GER40 (tick obsoleto): acompanhar.

## Regras aplicadas nesta sessão

- Restart só com autorização explícita do Cleber (`feedback_nao_reiniciar_llm_sem_pedir`).
- Nenhum commit feito por Claude (regra fixa do projeto).
- Teste de latência no Ollama compartilhado com o motor ao vivo foi abortado: disputa a fila de 1 slot.
