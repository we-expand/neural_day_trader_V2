# Sessão 2026-12-18/19 — Conta real Infinox, região Nova York, ordem de teste e sincronia

> Arquivo de handoff desta conversa. Não contém senhas nem tokens (ficam só no
> MetaAPI, no `streaming-relay/.env` e nos secrets do Supabase).
> Pendências no fim. Nada disto foi commitado.

## 1. Objetivo do Cleber

- Fazer a IA (`llm-active-brain`) operar **dinheiro real** na conta Infinox
  (login 87026945, servidor `InfinoxLimited-MT5Live`, cerca de US$ 60 alocados),
  **do mesmo jeito que opera no DEMO**.
- Enquanto a LLM estiver em treino, **sem travas de julgamento**. Só R:R 1:1 e
  teto de risco de US$ 7 ficam.
- Tamanho proporcional ao saldo real (US$ 60).
- Termômetro de risco parar de oscilar.
- A IA abrir e gerenciar ordens reais sozinha. Ele pediu para ser avisado se a
  IA não abrir posição logo, e para acompanhar de perto a primeira entrada real.
- Latência: "sem delay algum" como ideal. Ele quer otimizar "absurdamente".
- A plataforma precisa conseguir enviar ordem ao MetaTrader e sincronizar de
  volta, com latência baixa.

## 2. O que foi feito (commits já no `origin/dev`, feitos pelo Cleber)

| Commit | O que faz |
|---|---|
| `2b567d893` | Engine: real segue as regras do DEMO (`MT5_LIVE_SAME_AS_DEMO`, padrão ligado). Tamanho pelo patrimônio real, limitado ao capital alocado. |
| `4ebab1048` | Termômetro de risco usa saldo e patrimônio da corretora (`liveAccountBalance` em `TradingContext.tsx`, `AITrader.tsx`). Antes oscilava entre o saldo real (~US$ 60) e o saldo contábil da sessão (~US$ 159). |
| `05556615f` | `liveExecution.ts`: fallback para o relay (`live_account_state`) quando o REST `account-information` falha. Aviso quando `tradeAllowed` vem falso. |

Detalhes desses três:

- `llm-active-brain/src/config.ts`: `mt5LiveSameAsDemo`. Desligar com `MT5_LIVE_SAME_AS_DEMO=false`.
- `llm-active-brain/src/tools.ts` (`open_position`): `gatesAsDemo = !liveExecActive || config.mt5LiveSameAsDemo`. Travas de julgamento viram DEMO no real (sameSideOpen, spread, stop mínimo, assimetria, lote mínimo, valor mínimo). Logs `[REAL-COMO-DEMO]` e `[DEMO-SEM-TRAVA]`. Mantidas: `RR_MINIMO`, `TETO_POSICOES_ABERTAS`, `TETO_ATIVOS_SIMULTANEOS`, `FEED_TRAVADO`.
- Dimensionamento: com conexão real, usa `min(equity, balance)` da corretora. Se não consegue ler o saldo, recusa. Se `tradeAllowed === false`, recusa com `[REAL-SEM-PERMISSAO]`.

### Não commitado (feito nesta conversa)

- **`supabase/functions/server/index.ts`** — `resolveMetaApiRegionCandidates` (~linha 360):
  - O cache de região só vale se o primeiro item estiver `CONNECTED`.
  - Ordem: `CONNECTED` primeiro, depois regiões com `new-york` no nome, depois o resto.
  - Antes, o código tentava `london` primeiro mesmo com `london` DISCONNECTED.
  - **Deployado** com `supabase functions deploy server` (rodado pelo Cleber).
  - **Commit pendente.** Comando entregue ao Cleber, ainda não confirmado.
  - Backup do arquivo antes da mudança: `/private/tmp/claude-501/s/856257591602/scratchpad/server-index.ts.bak`.
- `llm-active-brain/.env` (não versionado):
  - `LLM_PROVIDER=nvidia`, `LLM_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b`.
  - `LLM_FALLBACK_MODELS=nvidia/nemotron-3.5-lightning-30b-a3b,qwen/qwen4-35b-a3b`.
  - `LLM_CALL_TIMEOUT_MS=60000`. Linhas do Ollama comentadas.
  - Backup: `llm-active-brain/.env.bak-20261218-pre-nvidia`.
- `llm-active-brain/llm-brain.log` foi copiado para backup antes de cada reinício.

## 3. Modelo de IA (latência)

- Antes: Ollama local `qwen35-trading-48k` (Qwen 3.5 4.7B Q4 no Mac). Ciclos de 10 a 20 min.
- Agora: NVIDIA em nuvem, `nemotron-3.5-super-vl-120b-a12b`. Cerca de 5,5 s por chamada com prompt de ~10k tokens.
- Testes de latência com outros modelos:
  - `openai/gpt-oss-120b` e `gpt-oss-20b`: EOL (HTTP 410). Não usar.
  - `nemotron-3-ultra-550b`: estourou 90 s.
  - `z-ai/glm-5.3-flash`: 78 s.
  - `moonshotai/kimi-k3.1-pro`: 36 a 44 s.
- Tempo de ciclo completo com o modelo novo **não medido ainda**.
- Prompt de ~27k tokens (método e regras) ainda não foi enxugado.

## 4. Achados de latência

- Relay → MetaAPI: p50 ~600–850 ms, p90 ~2 s, p99 até ~9 s.
- Binance → relay: p50 ~150 ms.
- Atraso observado entre a execução na corretora e a linha em `live_account_state`: ~14 a 22 s.
- Medir com `node streaming-relay/scripts/latency-probe.cjs 120000`.

## 5. Conta MetaAPI e região

- Conta MetaAPI: `bb99f865-96fb-4573-98a7-1f32895f84f7` (também em `broker_credentials`).
- Região primária `london`: **DISCONNECTED** no momento.
- Réplica `backup-new-york`: **CONNECTED**. Na URL é `backup-new-york`; `new-york` dá 504.
- Senha da plataforma de negociação: o Cleber atualizou no painel MetaAPI e confirmou que é a mesma da plataforma MetaTrader.
- Teste direto da réplica NY (`account-information`): HTTP 200, balance 60, equity 60, **`tradeAllowed: false`**.
- O token e a senha **não** foram pedidos de novo. O Cleber disse que já estavam corretos. Regra: não pedir de novo, checar antes.

## 6. Problema aberto: 401 no servidor

- `/broker/execute` e o `account-information` feitos pelo **servidor/engine** com o token gravado em `broker_credentials.token_ciphertext` respondem **HTTP 401**.
- Mesmo depois do deploy da região. Não resolvido.
- O relay (com `METAAPI_TOKEN` do `streaming-relay/.env`) funciona.
- Hipótese: o token gravado está defasado ou é diferente do `METAAPI_TOKEN`. Ainda não confirmado.
- **Proposta, não autorizada:** o servidor cair para o secret `METAAPI_TOKEN` quando o token gravado for recusado (401). O Cleber não respondeu.
- Consequência: a engine lê o saldo pelo relay (US$ 60), mas o caminho de **ordem** (`/broker/execute`) ainda não foi provado.

## 7. Divergência: `tradeAllowed: false` × broker aceitou ordem

- O Cleber colocou **manualmente** uma ordem BTCUSD BUY 0,01 no MetaTrader.
- O broker executou:
  - Posição `1258820252`, POSITION_TYPE_BUY, BTCUSD, volume 0,01.
  - openPrice 45.833,24, currentPrice ~45.810,94.
  - Profit ~−0,22 a −0,36, comissão −0,03, `POSITION_REASON_CLIENT`.
  - Hora: 2026-12-18T18:15:37Z.
- A mesma posição apareceu em `live_account_state` (updated_at 18:15:59 UTC, ~14 a 22 s depois).
- Conclusão: o broker **aceita** ordens nessa conta, mas o campo `tradeAllowed` da MetaAPI diz `false`. Ou o campo não é confiável para essa conta, ou é uma configuração da MetaAPI. **Não resolvido.**
- Ainda **não** se sabe se o caminho de ordem da plataforma (`/broker/execute`, ações `createMarketBuyOrder`/`createMarketSellOrder`) funciona. Depende do 401 do item 6.

## 8. Posição de teste BTCUSD (estado atual)

- `1258820252`, BTCUSD BUY 0,01, aberta **manualmente** pelo Cleber, direto no MetaTrader.
- **Sem stop e sem alvo.** Não foi aberta pela IA, então o motor não gerencia a saída.
- O Cleber decidiu: **"Deixar aberta"**, para testar a sincronia.
- Não fechar nem mexer nela sem pedido explícito do Cleber.
- Ele precisa conferir no painel se a posição aparece e quantos segundos depois da execução.
- O motor pode tentar gerenciar a posição se ela entrar em `live_account_state`. Ainda não verificado. Checar antes de qualquer reinício.

## 9. Estado do motor e da IA

- Motor reiniciado com o modelo NVIDIA (~14:43 BRT do dia 18). Depois, reiniciado de novo no dia 19 (~13:04 BRT) com o código da régua do dia anterior.
- Primeira tentativa de entrada real (SOLUSD LONG, ciclo 1): **recusada** por `saldo real ... não foi lido` (REST 401) e depois por travas (`LIMITE_PERDA_DIARIA` com prejuízo do dia de 15,68%).
- O circuit breaker é global. Dispara em erro de broker (timeout de 15 s no `/broker/execute` no ciclo 34, sem erro de trading). Só zera com reinício. Esse ponto foi registrado nos registros do dia 19.
- Nenhuma entrada real **verificada** pela IA até o fim desta conversa.
- Consequência: a IA ainda não abriu nenhuma ordem real sozinha. O Cleber pediu atenção nisso.

## 10. Fim de semana (régua do dia anterior)

Trabalho separado, documentado em `SESSAO_2026-12-19_REGUA_DIA_ANTERIOR_VETO_FIM_DE_SEMANA.md`.
Resumo: máxima, meio e mínima do dia anterior dão o lado no método (seção 14). Há um veto em `open_position` só no fim de semana (`MT5_WEEKEND_DAY_RANGE_VETO=false` desliga). Commit `b4886c0e3` e `47f71ede5`. Não testado ao vivo.

## 11. Erros e correções do assistente nesta conversa

- Assumiu que a engine já estava com o código novo antes do reinício. Corrigido reiniciando (com backup do log, com aprovação "Pode reiniciar").
- Pediu de novo o token e a senha, depois de o Cleber dizer que estavam corretos. Ele reclamou. O assistente passou a checar antes de pedir.
- Pediu para "reconectar a conta com o modelo principal" sem checar. O Cleber reclamou. Checagem feita antes de pedir.
- Em um momento, o assistente afirmou que o `tradeAllowed: false` era o motivo de não operar, com base em uma única ordem. O Cleber mostrou que a ordem foi executada. Conclusão corrigida.
- Ferramenta Bash bloqueada pelo plugin de privacidade em dois comandos (`git diff --stat` e `deno check` com `which deno`). Não repetido. O Cleber rodou o `deno check` por conta própria.

## 12. Pendências

1. **Commit** de `supabase/functions/server/index.ts` (região NY primeiro). Comando entregue, aguardando o Cleber.
2. **Decidir** se o servidor pode cair para o `METAAPI_TOKEN` quando o token gravado der 401. Pergunta feita, sem resposta.
3. **Confirmar** se a posição `1258820252` aparece no painel e em quantos segundos.
4. **Provar** o caminho de ordem da plataforma (`/broker/execute`) com autorização explícita do Cleber. O assistente **não** envia ordem real por conta própria.
5. **Investigar** o `tradeAllowed: false` contra a execução real.
6. **Medir** o tempo de ciclo completo com o modelo NVIDIA. Enxugar o prompt (~27k tokens).
7. **Reduzir** a latência relay → plataforma (medir com `latency-probe.cjs`).
8. **Verificar** a primeira entrada real da IA em `llm-active-brain/llm-brain.log`, sem reiniciar sem pedir.
9. **Circuit breaker global** que trava até reinício após erro de broker. Decidir se muda.
10. **Régua do dia anterior**: teste ao vivo no fim de semana (ver o arquivo próprio).

## 13. Regras que valem para a próxima sessão

- Nunca enviar ordem real sem autorização explícita do Cleber.
- Nunca pedir de novo token ou senha que ele já disse estarem corretos. Checar antes.
- Nunca reiniciar o motor sem pedir (memória `feedback_nao_reiniciar_llm_sem_pedir`).
- Não commitar: entregar o comando e o Cleber roda.
- Não usar URL de deployment com hash. Usar o alias `dev`.
- Migrações e secrets: o Cleber aplica.
