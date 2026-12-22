# Sessão 2026-12-17 (noite) — IA sem posição, breaker, posições manuais

## Pergunta inicial

Cleber: "Até agora a IA não abriu nenhuma posição, tem alguma coisa de errado. Cheque para mim."

## Diagnóstico (fatos com evidência)

Motor: `llm-active-brain`, conta real Infinox de US$50, PID 11419 iniciado às 20:06 BRT (17/12).

1. **Circuit breaker desligou a execução real para todos os usuários.** Às ~23:20 UTC uma chamada a `/broker/execute` deu timeout de 15 s. O `catch` em `callBrokerExecute` aciona `tripLiveCircuitBreaker` (`src/liveExecution.ts:61`, disparo em `:218-220`). Log: `llm-brain.log:149`. Breaker só volta com restart manual. Sensibilidade a um timeout isolado continua como estava (não alterada nesta sessão).

2. **Bug: entrada virava posição fantasma com breaker ligado.** Em `open_position`, se `isLiveExecutionActive` fosse falso, o código não recusava: caía direto em `openMt5Position` com `broker_position_id = null`, gravando trade OPEN que não existia na corretora (`src/tools.ts`, bloco de execução real, ~3508–3540). Corrigido (ver abaixo).

3. **Antes do breaker, a IA quase não chegou a abrir.** 14 tentativas de `open_position` nos logs de hoje, todas recusadas por travas do próprio código:
   - Notícias/briefing não lidos (`src/tools.ts:1173`, trava de 17/12, commit `1488e0491`). O endpoint de notícias respondeu HTTP 200 em ~0,7 s no teste de hoje, então não era queda ativa. A trava barra tudo quando uma leitura falha.
   - Confiança declarada 75 < mínimo 75,01 (`.env`).
   - Contra-tendência (XAGUSD: 1 fator real, exige 2).
   - Resistência a 0,02% (EURUSD).
   - Processo anterior: 88 ciclos com só 2 tentativas, uma delas barrada pela trava de notícias.
   - Processo atual: ciclo 1 seguia aberto após mais de 3 h, com 16 chamadas de ferramenta.

4. **Dados de preço ruins.** Feed do BTCUSD com o mesmo preço repetido dezenas de vezes (~45.4xx). GER40 com tick de ~4.200 s (marcado stale). `spreadCollector` com timeouts recorrentes e BTCUSD HTTP 404 no coletor de spread.

5. **Posições adotadas automaticamente pela reconciliação (posições abertas direto no MT5):**
   - BTCUSD SHORT 1258339876, 1258345583, 1258345588: entraram 23:03–23:04 UTC, sem stop nem alvo. Fecharam às 23:30 UTC como `MANUAL`, com saídas de 45113,84 / 45142,15 / 45137,31 e P&L de +27,39 / +15,66 / +15,52 (somam ~+58,6). **As saídas vieram do último tick em cache, não do fill da corretora.** Conferir no histórico do MT5.
   - BTCUSD LONG 1258347578: adotada 23:11, fechou 23:19 como `MANUAL` (−11,40), com a reconciliação dizendo "sumiu da corretora". Saída de 45421,05, também de cache.
   - BTCUSD SHORT 1258354367 (`68d11014`): adotada 23:32 UTC, **ainda OPEN**, sem stop nem alvo.
   - Origem das posições não confirmada (pode ser manual do Cleber no MT5).

6. **Linha órfã antiga:** `310f2878` (BTCUSD SHORT, 16/12, sessão `ad99397a`, `broker_position_id` null, stop/alvo "0", `is_test_data = false`). Não tocada.

7. **Observação:** as linhas da sessão ao vivo `9891addd` (DEMO alinhada para LIVE) estão com `is_test_data = true`. Vale conferir antes de tratar como resultado real.

## Correções feitas nesta sessão

### 1. `open_position` recusa com conta real conectada e execução inativa — commit `58a51b5aa` (já feito pelo Cleber)
- `src/tools.ts`: importa `isUserBrokerConnected`. Se execução real inativa e conta conectada, recusa com erro. Nenhum trade é gravado. Sem conta conectada (DEMO), segue simulado como antes.

### 2. Posições manuais não são adotadas nem gerenciadas pela IA — **pendente de commit**
- `src/index.ts`: removidas a adoção automática (`unexpectedOnBroker`), a checagem ociosa a cada 60 s, a trava de breaker por falha de adoção e `MT5_IGNORE_EXTERNAL_BROKER_IDS` no caminho de adoção. Sem linha da IA no banco, a reconciliação não lê a corretora. A reconciliação ainda fecha no banco as linhas da IA que sumirem da corretora.
- `src/neuralBridge.ts`: `listMt5OpenPositions(sessionId, opts?)` filtra por padrão as posições manuais (`isExternalManualPosition`, que usa a marca `ai_reasoning` "Ordem aberta fora da plataforma"). Com `includeManual: true` (usado só pela reconciliação em `index.ts`), devolve todas.
- Efeito: stop/alvo, watchdog, fechamento, lista do LLM e limites ignoram posições manuais. A trava do lado oposto no mesmo ativo (`src/tools.ts` ~1717) também deixa de ver posições manuais, porque usa a mesma lista.

### 3. Marcação das posições manuais no banco — **rodado pelo Cleber**
- Migration `supabase/migrations/20261217_marca_posicoes_manuais.sql`: UPDATE que grava `correction_reason`, `corrected_at` e `original_values` nas 5 linhas (`68d11014` aberta; `6613c09a`, `6337905f`, `ff72651e`, `f10dfae6` fechadas). Não altera status, preço, P&L nem `broker_position_id`. Trigger `ai_trades_audit_trigger` registra a trilha em `ai_trades_audit_log`.
- Verificação: 5 linhas marcadas, todas com `corrected_at` 23:39:27 UTC.

### 4. IA opera de forma independente — **pendente de commit e reinício**
- `src/agent.ts`: princípio no prompt de sistema, logo antes de "Você é um trader discricionário disciplinado": operações manuais do Cleber não são da IA, não aparecem na lista dela, não devem influenciar a decisão e **não devem ser copiadas nem espelhadas**. Ela opera pelo método e pelas regras de treinamento (METODO_OPERACIONAL e as regras do prompt).

### Reinício
- Cleber reiniciou o motor pelo painel às 20:38 BRT (PID 23560). Breaker rearmado, execução real voltou a valer. Log pós-reinício: sem adoção, sem breaker, sem tentativa de abertura até o momento da verificação.
- Eu tentei reiniciar pelo navegador interno, mas o painel de desenvolvimento pede login na Vercel. Parei e pedi para o Cleber fazer o reinício pessoalmente. Não digitei credenciais.

## Regras de operação que valeram nesta sessão
- Reinício da IA só pelo painel, nunca por shell (`feedback_controle_motor_so_pelo_painel`).
- Commits e migrations: só entrega pronta, o Cleber roda.
- Correção de registro financeiro: sempre via trilha de auditoria (`correction_reason`/`original_values`), nunca UPDATE silencioso.

## Pendências

- **Commit pendente:** `llm-active-brain/src/index.ts`, `llm-active-brain/src/neuralBridge.ts` e `llm-active-brain/src/agent.ts`. Comando de commit já entregue. (O `agent.ts` ainda não está commitado; a versão do prompt só vale após reinício.)
- **Reinício pelo painel** depois de commitar o `agent.ts` para carregar o prompt novo.
- **Posição manual `68d11014` (BTCUSD SHORT 1258354367):** ainda aberta, sem stop nem alvo. Cleber pediu para deixá-la quieta. Nada foi feito.
- **Saídas das manuais fechadas:** conferir no histórico do MT5, porque os preços usados vieram de cache.
- **Linha órfã `310f2878`:** sem decisão. Não tocada.
- **P&L das manuais fechadas** ainda soma nas estatísticas da IA. Decisão pendente do Cleber.
- **Trava do lado oposto:** não vê mais posições manuais. Cleber pediu independência; se quiser manter a trava, é outra mudança.
- **Breaker:** a sensibilidade a um timeout isolado de `/broker/execute` continua. Decisão pendente sobre disparar só após falhas repetidas.
- **Feed do BTCUSD travado** e GER40 stale: causa não investigada nesta sessão.
- **`is_test_data = true`** nas linhas da sessão ao vivo: confirmar o significado antes de contar como resultado real.
- **Typecheck:** `npx tsc --noEmit` em `llm-active-brain` dá 20 linhas de saída, a mesma contagem de antes das mudanças. Nenhum erro novo nos arquivos tocados.

## Arquivos tocados

- `llm-active-brain/src/tools.ts` (commit `58a51b5aa`)
- `llm-active-brain/src/index.ts` (pendente)
- `llm-active-brain/src/neuralBridge.ts` (pendente)
- `llm-active-brain/src/agent.ts` (pendente)
- `supabase/migrations/20261217_marca_posicoes_manuais.sql` (rodada)
- Este arquivo.
