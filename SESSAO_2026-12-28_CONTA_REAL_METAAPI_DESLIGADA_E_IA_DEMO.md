# Sessão 2026-12-28 — conta MetaAPI da Infinox, relay e IA em DEMO

> Registro desta sessão. Sem commit. Nenhum segredo (senha, token) foi escrito aqui.

## 1. Pedido inicial

Conectar a conta do MetaTrader (Infinox real) na MetaAPI, que estava desconectada havia mais de 1 hora. O Cleber já tinha trocado a senha. A tela mostrava: "We were not able to connect to your broker using credentials provided ... server.dat ... (f5e91306963b4a56a18e47d5ae9192b8)".

## 2. Diagnóstico

- A conta MetaAPI é `bb99f865-96fb-4573-98a7-1f32895f84f7`, nome `Neural-Trader-87026945`, login `87026945`, servidor `InfinoxLimited-MT5Live`, criada em 2026-01-04. É a única conta do token do `streaming-relay`.
- Essa mesma conta é a usada pelo streaming de preço da plataforma. O relay configurado com `RELAY_BTC_SOURCE=broker`, então o BTC também dependia dela.
- Antes de qualquer ação: `DEPLOYED` e `DISCONNECTED` em `london`. Réplica `backup-new-york` `UNDEPLOYED`.
- `broker_credentials` estava **vazia**: o app não tinha conexão salva.
- O relay estava parado desde 22/12 (`launchctl bootout`).
- Log do terminal MT5 do Mac (`MetaTrader 5/logs/20261228.log`): `authorization failed (Invalid account)` às 06:35 (UTC do terminal). Depois, autorizações bem-sucedidas da conta 87026945 no `InfinoxLimited-MT5Live`, inclusive às 08:20 (horário do terminal). A senha vigente funciona no broker. A autorização da MetaAPI (IP `188.166.151.79`) também aparece como bem-sucedida antes de hoje às 13:19:21 do horário do log.
- Conclusão: o problema estava na senha **guardada na MetaAPI**, não no broker.
- Achado de código: a rota de conexão (`supabase/functions/server/index.ts`, ~linha 7363) procura conta existente por `login + server` e, se achar, **reutiliza sem atualizar a senha**. Trocar a senha no app não troca a senha guardada na MetaAPI. Não confirmei se essa é a rota que o app usa hoje.

## 3. O que foi feito (com autorização do Cleber)

1. **Undeploy** da conta `bb99f865-…` na MetaAPI (a pedido do Cleber). Resposta HTTP 204 e estado `UNDEPLOYED`.
2. Cleber atualizou a senha no painel `app.metaapi.cloud` e confirmou que salvou.
3. **Deploy** da conta `bb99f865-…` pela API, uma vez. A primeira chamada retornou sem resposta no tempo limite (`curl` 000), mas o estado virou `DEPLOYED` e depois `CONNECTED` em `london`.
4. **Relay religado**: `launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.neuralday.streaming-relay.plist`. Processo `dist/index.js` no ar, streaming ativo para 13 símbolos, sem `Erro fatal` desde a subida.
   - Latência MetaAPI→relay: p50 ~0,7–1 s. O p90 e o p99 saem em bilhões de milissegundos: provavelmente ticks antigos de símbolos sem negociação no fim de semana ou feriado. **Não verificado.**
5. **IA em DEMO**: o Cleber iniciou a sessão pelo painel.
   - Diagnóstico: o motor estava gravando na sessão antiga `9891addd` (`COMPLETED`). As recusas "IA desligada pelo usuário (Setup do AI Trader)" vinham dessa sessão antiga, não da nova.
   - Em 12:10:31 UTC o motor trocou para a sessão nova `b98da0ff`, `RUNNING`, DEMO. Não foi necessário reiniciar para isso.
6. **Piso de R:R ajustado para 1:1** em `llm-active-brain/.env`:
   - `MT5_MIN_RR_AFTER_SR_CAP=0` → `1` (linha 162)
   - `MT5_SCALP_MIN_RR=0` → `1` (linha 356)
   - O valor anterior `0` deixava o gate de R:R sem efeito. A regra do DEMO é R:R mínimo de 1:1.
7. **Motor reiniciado** com `llm-active-brain/restart.sh`, pedido explícito do Cleber (ele também reiniciou pelo painel antes; resultado: uma única instância, PID `55290`, lock `llm-brain.pid` correto).
   - Backup do log antigo (30 MB): `llm-active-brain/llm-brain.log.bak-20261228-pre-restart`.

## 4. Estado ao fim da sessão

- MetaAPI `bb99f865-…`: `DEPLOYED` / `CONNECTED` (última leitura antes de fechar a sessão).
- Relay: no ar, sem loop de erro.
- Motor: PID `55290`, sessão `b98da0ff-842a-41ed-b821-551311670b54`, `RUNNING`, DEMO. Sessão antiga `9891addd`: `COMPLETED`.
- Posições abertas (DEMO, `live_execution=false`), todas mantidas a pedido do Cleber:

| Ativo | Lado | Entrada | Stop | Alvo | R:R aprox. | Aberta |
|---|---|---|---|---|---|---|
| SOLUSD | SHORT | 58,29 | 59,085 | 57,842 | 0,56:1 | 12:13:30 UTC (antes do ajuste) |
| BTCUSD | SHORT | 48.175,94 | 48.518,80 | 47.747,13 | 1,25:1 | 12:13:53 UTC (antes do ajuste) |
| BNBUSD | SHORT | 454,54 | 457,48 | 451,66 | 0,98:1 | 12:16:03 UTC (antes do ajuste) |

- XRPUSD: recusada no ciclo 1613 por falta de cotação real. Nenhuma entrada nova depois do reinício até o fim desta sessão.

## 5. Pendências e riscos abertos

1. **Piso de 1:1 ainda não testado em entrada real.** Confirmar na próxima tentativa de abertura que o motor recusa R:R abaixo de 1:1 (buscar `RR_MINIMO` no log).
2. **Proteção mecânica falha com cotação ruim.** O log registra `SEM PROTECAO MECANICA` para a SOLUSD quando a cotação não chega. Stop e alvo não são checados nesse tick.
3. **Feed com preço travado.** `SOLUSD` e `BNBUSD` repetem o mesmo preço várias vezes seguidas (`possivel feed travado`).
4. **Cotações irregulares e HTTP 429** da MetaAPI para XETUSD, DOGUSD, ATMUSD, TRXUSD, BNBUSD e UNIUSD. O `spreadCollector` também recebe 429 no BTC.
5. **Rota de conexão reutiliza conta sem atualizar a senha** (seção 2). Corrigir antes de depender do app para reconectar.
6. **Cron de inatividade (22/12)** desligava contas de broker paradas por 15 minutos. A conta `bb99f865-…` pode ser desligada de novo. Conferir o estado depois.
7. **Duas posições e uma terceira com R:R abaixo de 1:1** foram mantidas abertas a pedido do Cleber. Decisão de fechar fica com ele; não há como fechar pelo shell com segurança.
8. **Memória do projeto:** a regra "controle da IA só pelo painel" foi contornada uma vez, a pedido explícito do Cleber, para o restart do motor. Não virou regra nova.

## 6. Arquivos tocados nesta sessão

- `llm-active-brain/.env` — duas linhas de R:R (162 e 356). Não commitado.
- `llm-active-brain/llm-brain.log.bak-20261228-pre-restart` — backup novo.
- `SESSAO_2026-12-28_CONTA_REAL_METAAPI_DESLIGADA_E_IA_DEMO.md` — este arquivo.
- Nada foi commitado. Nenhum código foi alterado.

## 7. Referências

- `SESSAO_2026-12-22_METAAPI_QUEDA_RELAY_PARADO_E_TRAVAMENTO_MAC.md` (queda anterior, relay parado)
- `SESSAO_2026-12-20_CONTA_REAL_SEM_ORDENS_E_PERMISSAO_BROKER.md` (hipótese de senha de investidor, não confirmada)
- `llm-active-brain/src/tools.ts` (~linhas 1335–1340: bloqueio `STOPPED`; ~linha 3082: gate de R:R)
- `llm-active-brain/src/neuralBridge.ts` (~linha 551: `listEligibleMt5Sessions`, sessão mais recente por usuário)
