# Sessão 28/12/2026 — conta real: IA sem ordens, correções e modo LIVE

Resumo do que foi investigado, corrigido e deixado pendente nesta sessão. Ordem cronológica aproximada.

## 1. Checklist go/no-go

- Criado `CHECKLIST_GO_NO_GO_CONTA_REAL.md` (bloqueios A1–A10, processo B1–B6). Commitado pelo Cleber.
- Registro de eventos adicionado (posição manual fechada pelo Cleber, preflight, flag LIVE).

## 2. Revisão do diff do motor (antes de qualquer commit)

Alterações não commitadas revisadas em `llm-active-brain/src/` e `streaming-relay/src/`:

- **Permissão da corretora (`tradeAllowed=false`) deixou de bloquear por padrão** (`config.ts`, `tools.ts`). Justificativa no código: ordens do celular passaram com a flag em `false`. Rollback: `MT5_TRADE_ALLOWED_FLAG_BLOCKS=true`.
- **Cotação indisponível vira `null`**, não preço inventado (`tools.ts`). Não coberto por testes.
- **Trava de leitura repetida** (`agent.ts`): 2 chamadas idênticas de leitura por ciclo; ordens ficam de fora.
- **Candles de cripto pela Binance** (`config.ts`): desligado por padrão (`MT5_CANDLE_BINANCE_FALLBACK`).
- **Stream do relay ganhou 5 ativos** (`streaming-relay/src/index.ts`).
- Verificações: `npm run validate` 37/37 OK; `tsc --noEmit` em `src/` sem erro. Os 20 erros em `scripts/` não foram comparados com o HEAD.

## 3. Preflight de leitura (`scripts/preflight-live.ts`)

- Veredito: **NÃO LIBERADO**, 9 itens críticos.
- "Breakeven/trailing não chega à corretora" era **falso positivo** do checador: o padrão procurava `executeLiveModify`, mas o código chama `modifyLiveStopLoss` (que envia `modifyPosition`). Corrigido no checador.
- Reprovações reais: preço REST lento (mediana 3,3 s, limite 1,5 s); streaming instável (13 de ~39 símbolos, quedas e reconexões); ordem de teste não observada (exige ordem supervisionada do Cleber).

## 4. Posições e registros

- **Posição real de 14:45 (28/12)**: aberta manualmente pelo Cleber no MetaTrader e fechada por ele. Não estava em `ai_trades` (o motor não a adota, regra de 17/12).
- **Posição 1261282954**: origem ainda não confirmada (pendência A8).
- **Breaker**: disparou em timeout de `createMarketBuyOrder` na UKOUSD. O motor registrou "posição NÃO aberta", mas um timeout não prova que a ordem não executou. **Histórico do MetaTrader da UKOUSD não foi conferido** (pendência).
- **Sessão LIVE** (`b98da0ff-842a-41ed-b821-551311670b54`, iniciada 12:10 UTC, `execution_mode = LIVE`): tinha 2 posições OPEN **simuladas** (`is_live_execution = false`, sem id de corretora): XRPUSD SHORT e BNBUSD LONG, abertas durante o período do breaker.
  - Fechadas como **papel**, por ordem do Cleber ("é demo, não vale nada"). Nenhuma ordem enviada à corretora. Saída pelo último tick real do log. PnL não recalculado. Motivo e valores originais gravados na linha (`correction_reason`, `original_values`).

## 5. Modo DEMO × modo REAL (entendimento acordado com o Cleber)

- **DEMO**: mesma lógica da IA, dinheiro simulado. Trade é registro no banco.
- **REAL (LIVE)**: mesma lógica da IA, dinheiro real. Ordem vai à corretora. Não deve existir trade simulado numa sessão LIVE.
- Pedido do Cleber: não há adoção de posições manuais por enquanto; a IA deve abrir ordem real sozinha.

## 6. Correções no motor (`llm-active-brain`)

- **`src/agent.ts`**: o prompt dizia à IA que ela estava em "sessão DEMO isolada". Trocado por texto neutro: pode estar em DEMO ou LIVE, com regras e critérios idênticos.
- **`src/nyOpenTrade.ts`**: a abertura do NY gravava trade simulado quando a execução real estava inativa mesmo com a conta conectada. Agora, com conta real conectada e execução inativa, não abre e não grava. A origem das duas posições simuladas de hoje **não foi confirmada**: o caminho `open_position` (`tools.ts`, ~linha 3638) já tinha essa trava.
- **`src/mt5Broker.ts`** (parte B aprovada): após um 429 da MetaAPI na rota REST, o motor pausa o REST por 20 s e usa só o stream nesse intervalo.
- Motor reiniciado (`./restart.sh`) depois de cada mudança, com autorização explícita do Cleber.

## 7. Servidor (`supabase/functions/server/index.ts`, deploy aprovado e feito)

- **Candles simulados removidos**: quatro caminhos de `mt5-candles` (token inválido, conta ausente, erro da MetaAPI) devolviam candles gerados por `Math.random` com `source: 'SIMULATED'` e `success: true`. Agora devolvem 503 com `source: 'UNAVAILABLE'`.
- **Preço simulado removido** em `mt5-prices` (token inválido): 503 com erro.
- **Failover de região só usa réplica `DEPLOYED`**. A réplica `backup-new-york` está `UNDEPLOYED` e `DISCONNECTED` desde setembro. Chamar conta não implantada gerava `NotFoundError` em série.
- Deploy feito duas vezes com `supabase functions deploy server`.

## 8. Diagnóstico das cotações ruins (causa)

- O endpoint `mt5-prices` respondia HTTP 200 o tempo todo, mas por dentro devolvia `price: null` com `"error": "HTTP 429"`. O 200 escondia o erro.
- O erro completo da MetaAPI: `TooManyRequestsError` — "acessar muitas contas inexistentes ou não implantadas". A causa é o acesso à réplica não implantada (acima). **Causa parcialmente comprovada**: o 429 caiu após o deploy, mas não há série longa de medição para afirmar que é a causa única.
- Quedas do stream: `london` com "ping timeout" e "timed out waiting for connection status". Não resolvido.
- Depois do deploy: no ciclo 3, 17 cotações frescas e 5 stale.

## 9. Monitoramento (5 em 5 min, a pedido do Cleber)

- Até o ciclo 3 (15:28): nenhuma tentativa de `open_position`, nenhum disparo de breaker, nenhum erro novo. Cotações ruins observadas: XETUSD, SPX500, EURUSD, UK100 (feed obsoleto), candles de UKOUSD, NAS100 e US2000 sem dado real.
- Modelo principal em rate limit (429) com troca para o modelo de reserva.
- Monitoramento encerrado pelo Cleber nesta sessão, após o restart com a parte B.
- **Após o último restart, ainda não há observação de tentativa de ordem real.**

## 10. Pendências

1. ~~Histórico da UKOUSD no MetaTrader~~ — **resolvido em 28/12**: o Cleber confirmou que não há nenhuma operação de UKOUSD no histórico, nem da IA nem dele. A ordem do timeout não executou.
2. **Bloqueio A1 (Infinox)**: recusa `TRADE_RETCODE_SERVER_DISABLES_AT` em 28/12 às 14:47. Não reconfirmado desde então. Se persistir, a ordem real falha mesmo com o motor certo.
3. **Breaker**: só volta com restart. Política de rearme automático **não decidida** (o Cleber recusou rearme por leitura da corretora; quer reabertura em modo real).
4. **Origem da entrada simulada** na sessão LIVE: não identificada com certeza. Corrigido o caminho do NY; o `open_position` já tinha trava.
5. **Réplica `backup-new-york`**: decisão do Cleber em 28/12 — **não ativar** (custa ~US$ 6,84/mês). Permanece `UNDEPLOYED`; o servidor não a usa como failover.
6. **Stream do relay** (`london`): quedas e ticks velhos. Não resolvido.
7. **Preflight**: não reexecutado após as correções. Recomendado antes de liberar.
8. **Chave `MT5_LIVE_EXECUTION_ENABLED=true`** (`llm-active-brain/.env`, linha 272): continua ligada.
9. **Teste de ordem supervisionado** (lote mínimo, B4): não feito.

## 11. Arquivos alterados e não commitados (commit é do Cleber)

- `CHECKLIST_GO_NO_GO_CONTA_REAL.md`
- `llm-active-brain/scripts/preflight-live.ts`
- `llm-active-brain/src/agent.ts`
- `llm-active-brain/src/mt5Broker.ts`
- `llm-active-brain/src/nyOpenTrade.ts`
- `supabase/functions/server/index.ts` (já deployado)
- Além de outras alterações anteriores do motor, já listadas em `git status`.

Sugestão de mensagens de commit: `fix(servidor): sem candle/preco simulado; failover so para replica DEPLOYED` e `fix(motor): REST pausa 20s apos 429; NY nao grava trade simulado com conta real; prompt neutro quanto ao modo`.
