# Conversa 2026-12-17 — Ligar a IA na conta real, travas e o que faltou

Registro da sessão de 17/12/2026 (Claude Code, branch `dev`). Conta MetaTrader mascarada (login começa com 8702). Nenhuma credencial foi registrada. Horários locais (Brasília, UTC-3) salvo onde marcado.

## 1. Pedido do Cleber

Conectou a conta real da Infinox (saldo ~US$ 52, aporte de US$ 50 alocado na IA). Quer que a IA opere **de verdade**, com ordens reais, **igual ao demo de hoje**, sem "mudança de comportamento". Fluxo desejado: configurar no AI Trader → salvar → **Iniciar** → a IA já opera em real, porque a conta está conectada.

## 2. Estado encontrado no início da sessão

- Motor (`llm-active-brain`) **desligado**. Nenhum processo `tsx src/index.ts` neste Mac. Log parado desde 15:50.
- Sessão `9891addd-…` (LLM_ACTIVE_BRAIN_MT5) em `RUNNING`, mas `execution_mode = DEMO`.
- Conta real: duas vendas BTCUSD abertas (`1258301426`, `1258305462`) e uma **compra limite pendente sem stop** (`1258306342`, 0,04 BTC a 45732,64). Cancelamento retornou `TRADE_RETCODE_TRADE_DISABLED`. Cleber decidiu **não mexer** nessas ordens e fechou as vendas depois.
- Painel mostrava "MT5: Disconnected" e "Sessão parada" (print do Cleber).

## 3. Diagnóstico: por que a IA não operava no real

1. **Modo da sessão separado da conexão.** O painel grava `ai_sessions.execution_mode`, mas o motor decidia ordem real só por kill-switch + conexão. Na prática, a sessão mostrava DEMO enquanto a conta real estava conectada.
2. **Trava de sessão removida por revert.** Commit `6128cfa1b` ("modo real/demo por sessão, demo nunca vira real") tinha uma checagem de `execution_mode`. O commit `e6568cd8d` voltou o código da LLM ao estado de 17/11 e essa checagem sumiu junto. Achado em 17/12.
3. **Feed travado.** NAS100 (e às vezes GER40/SOLUSD) devolvia o mesmo preço por dezenas de minutos com horário de tick "fresco". A checagem existente só olhava a idade do tick.
4. **BTC com preço diferente.** O motor decidia BTCUSD com a Binance (~US$ 27 de diferença do broker) e executava na Infinox.
5. **Travas exclusivas do real:** teto de drawdown flutuante de 10% (disparava o circuit breaker e travava todas as entradas reais até reinício); pirâmide (`increase_position`) bloqueada em real.
6. **Dança dos tempos.** Citada no CLAUDE.md e em memórias, mas **não encontrei o módulo `timeframeDance` no código atual** (buscas por `DANCA`, `DANCE_GATE`, `judgeDance` sem resultado). Não é possível removê-la; não há o que remover.

## 4. Decisões do Cleber (com data/hora)

- 17/12 ~16:30: manter limite de perda diária de 10% e a dança no real **(depois revisada)**.
- 17/12 ~17:00: confirmou que lote 0,02 e risco 10% cabem em US$ 50 (**ver achado sobre BTC mínimo em 16/12 no CLAUDE/memória, ainda não verificado no log de bloqueios**).
- 17/12: "Opção 1: adicionar trava" → depois substituída por: **conta conectada = LIVE automático**, sem passo extra.
- 17/12 ~17:10: "retire as travas que estão no real e deixe que nem o demo. A gente precisa testar."
- Pirâmide e FOMC_BTC_PLAY: **mantidas bloqueadas em real**, por decisão técnica e pedido anterior do Cleber (pirâmide no real teria segunda ordem de mercado sem teste de reconciliação; FOMC restrito a demo por pedido explícito anterior).

## 5. Alterações feitas (commit `5b4dd1e09`, push para `origin/dev`)

Commits anteriores da mesma sequência, também no `dev`:
- `9523692ee` — `fix(motor)`: bloqueia entrada em feed travado (preço+bid+ask parados por 90 s, com contagem reiniciada se o símbolo ficar 30 s sem consulta).
- `3357ec9e6` — `chore(comissao)`: pausa lançamentos da comissão da plataforma (`PLATFORM_COMMISSION_ACCRUAL_ENABLED`).
- `d24e43991` — `fix(relay)`: `hardExit` com SIGKILL para o launchd religar; log de latência; `RELAY_BTC_SOURCE` opcional.
- `b1a0d3d76` — `feat(btc)`: BTCUSD pelo broker quando conta real conectada (servidor + frontend). **Função `server` publicada.**
- `36013fdb9` — `style(ia)`: remove badge DEMO/REAL da linha "Modo da sessão".
- `5b4dd1e09` — `fix(motor/real)`:
  - `liveExecution.ts`: `isLiveExecutionActive` = kill-switch + breaker + conta conectada; ao detectar conexão, alinha a sessão RUNNING para `execution_mode = LIVE` (escrita não bloqueante).
  - `mt5Broker.ts`: `preferBroker: true` na requisição de preço quando a cesta inclui BTCUSD; detecção de feed travado (`frozen` / `frozenForSeconds`).
  - `tools.ts`: bloqueio `FEED_TRAVADO` em `open_position`; **removido** o teto de drawdown de 10% do caminho de abertura.
  - `src/app/services/AITradingPersistenceService.ts`: `createSession` e `resumeSession` gravam `execution_mode` conforme conexão em `broker_credentials` (LIVE/DEMO).

Verificações: `npx tsc --noEmit -p llm-active-brain/tsconfig.json` → 20 erros, os mesmos da baseline, nenhum em arquivos alterados. `node scripts/validate.mjs` (raiz) → 37/37 OK (cobre programa de parceiros e indicadores, **não** cobre as travas de entrada do motor).

Não commitado (decisão de não incluir): `dist/`, `supabase/.temp/`, `llm-active-brain/reports/daily.log`, arquivos de conversa soltos.

## 6. Estado do motor e da sessão no momento de salvar (~17:20)

- Motor **ligado pelo `restart.sh`** às 17:18:03, PID 85829 (`tsx src/index.ts`), modo contínuo, 20000 ciclos, 40 s entre ciclos. Backup do log anterior feito antes do restart.
- Log mostra `[live] MT5_LIVE_EXECUTION_ENABLED=true -- ordens REAIS possíveis`.
- Sessão `9891addd-…` em `RUNNING`. No banco ainda aparece `execution_mode = DEMO` na última leitura (17:14). A sessão vira LIVE na primeira chamada a `isLiveExecutionActive` com conta conectada; ainda não confirmado.
- Config da sessão (log): `riskPerTradePct 10`, `allocatedCapitalUsd 50`, `dailyLossLimitPct 5`, `direction AUTO`. Cesta do Setup com 8 ativos; US30 ignorado (fora de `MT5_ASSET_BASKET`).
- Posição NAS100 LONG (`460e76ec-…`, entrada 27299,27, stop 27165, **simulada**, `broker_position_id` nulo) ainda aberta no banco de uma sessão demo anterior.
- Ciclos iniciais: vários `open_position` **bloqueados pela própria IA** (setup REVERSAO sem padrão de candle em XAGUSD e XETUSD; ROMPIMENTO sem candle fechado em SPX500). Nenhuma ordem enviada até o último registro.
- Relay de preços (`streaming-relay`, PID 79575, `dist/index.js`) vivo, com `RELAY_BTC_SOURCE=broker`.
- Ollama vivo (modelo local da IA).

## 7. Resultado do demo de hoje (fonte: `ai_trades`, sessão 9891addd)

- 14 trades fechados desde a manhã: 10 ganhos, 4 perdas (uma a zero). ~71% de acerto, ~+US$ 38 líquidos. **Não é 80%.** Intervalo de confiança 95% (Wilson) ≈ 42%–89%. Amostra pequena.

## 8. Problemas observados (ainda não resolvidos)

1. **Ordem pendente 1258306342** (0,04 BTC a 45732,64, sem stop) na conta. O motor não a gerencia e não conhece a ordem. Se for executada, vira posição comprada sem proteção. Decisão do Cleber: manter.
2. **Duas vendas BTCUSD** (`1258301426`, `1258305462`): o Cleber disse que fecharia sozinho se fechasse. Estado a confirmar no MetaTrader.
3. **Fallback silencioso para Binance** no servidor se a busca do BTC pelo broker falhar (`fetchOnePrice` cai no cache/Binance). Sem aviso ao motor.
4. **Resposta do modelo truncada**: vários ciclos terminam com `finish_reason=length` (prompt ~48 k tokens, completion ~429) e "Nenhuma ferramenta chamada. Encerrando o ciclo." Ciclos sem decisão.
5. **NAS100 com preço repetido** (feed travado): a trava nova bloqueia entrada nesse ativo após 90 s parado. Confirmar no log que o bloqueio dispara (`FEED TRAVADO`).
6. **Lote 0,02 em US$ 50 / risco 10%** (~US$ 5 por operação): não confirmado contra o mínimo de cada ativo (BTCUSD foi apontado em 16/12 como acima do teto de risco). Conferir no log de bloqueios.
7. **Não confirmado que o Diário do MetaTrader está sem "Trade is disabled"** para a conta. O cancelamento de 17/12 retornou esse erro.
8. **Mensagens de status do motor**: o log antigo (até 15:50) ainda aparecia como "parado" nas leituras iniciais; o log novo começa em 17:18.

## 9. Pendências para o próximo passo

- Acompanhar a **primeira entrada** real: log (`llm-active-brain/llm-brain.log`), banco (`ai_trades` com `broker_position_id`) e aba Negociação do MetaTrader (Cleber).
- Se não houver entrada em ~15 min: investigar bloqueios (log `[BLOQUEADO]`/`BLOQUEIO` e `ai_brain_activity_log`), o problema de truncamento do modelo e a cesta efetiva.
- Confirmar que a sessão do banco passou para `execution_mode = LIVE`.
- Decidir sobre a ordem pendente 1258306342 e sobre as duas vendas.
- Commit de `llm-active-brain/…` e arquivos desta sessão **só quando o Cleber pedir**.

## 10. Regras reafirmadas nesta sessão

- Controle do motor pelo painel do usuário. Nesta sessão, o restart foi feito pelo `restart.sh` a pedido explícito e confirmado do Cleber ("sim, ligar agora").
- Nada de commit/push sem pedido explícito (o push de 5b4dd1e09 foi pedido: "Sim, retire as travas…" respondendo à pergunta de commit/push).
- Dado financeiro não se corrige com UPDATE silencioso.
- Nenhum número apresentado como validado sem fonte.
