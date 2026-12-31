# Sessão 2026-12-02 (tarde): transição demo→real, posições, latência da MetaAPI e peso das entradas

Resumo da conversa, não é transcrição. Continua a [SESSAO_2026-12-02_CHECKLIST_LIVE_E_TELAS_REAIS.md](SESSAO_2026-12-02_CHECKLIST_LIVE_E_TELAS_REAIS.md).
Branch `fix/live-transicao-posicoes`, mergeada em `dev` pelo Cleber (merge travou no vim, orientado `:wq!`). Push, deploy e restart **não confirmados**.

## Pedidos do Cleber, em ordem
1. O que se espera ao clicar em "conectar conta real". A posição aberta deve continuar e ser encerrada no momento certo, e a plataforma deve trocar sozinha para o real (saldo, carteira, tudo).
2. "Sim, implementar."
3. No meio do trabalho: conectado ao MetaTrader, com uma posição aberta e a IA ativa logo após conectar. A IA não pode estar ativa, e ele suspeitou de coisa misturada do demo.
4. Rechecar a latência da API do MetaTrader e chegar a algo "quase instantâneo", nem que precise de outra tecnologia.
5. Mandar o commit e o restart.
6. Configurar a sessão com o capital real (~US$53). Conforme o patrimônio evolui, a IA sobe a mão proporcionalmente.
7. O peso das entradas tem que ser o mesmo do demo.
8. Colou a tela do vim travado no merge.
9. Caminho da pasta do projeto e salvar esta conversa.

## Conceito definido (resposta ao pedido 1)
- Posição simulada **não existe na corretora**. Ela nunca vira ordem real, continua no motor simulado até o stop ou alvo e encerra só no simulado.
- Posição que já existe na corretora no momento da conexão é **adotada** pelo motor.
- Toda posição aberta precisa ter um responsável pela saída.
- A tela segue só a conta real (feito na sessão anterior).

## Diagnóstico ao vivo (pedido 3), confirmado por SQL e log
- A posição aberta era **NAS100 LONG demo**: `broker_position_id` nulo, `is_live_execution=false`, aberta às 12:30Z. A conta real foi conectada às 13:05Z.
- A IA ativa era a sessão **demo** `6dd86e32…` (RUNNING desde 12/11, capital US$100).
- O motor rodava desde 09:39 (antes das mudanças do `.env` para o real). **Nenhuma ordem real foi enviada.**
- **Ação:** sessão `6dd86e32…` colocada em `STOPPED` via SQL. Uma sessão STOPPED não abre posição nova, mas a NAS100 demo segue vigiada pelo stop/alvo mecânico.

## Bugs achados e corrigidos (motor + servidor)
1. **Grave, dinheiro real:** o stop-watchdog (`enforceMt5StopsAndTargets`, `neuralBridge.ts`) fechava posição REAL **só no banco**: stop movido por breakeven/trailing, virada do dia, prazo. A corretora continuava com a posição, e a reconciliação a readotava **sem stop**.
   - Agora `closeOnBrokerFirst` fecha na corretora antes e só grava CLOSED se ela confirmar.
2. Breakeven e trailing mudavam o stop só no banco. Agora `syncBrokerStop` → `executeLiveModifyStops` (novo, `liveExecution.ts`, `POSITION_MODIFY`) espelha o stop na corretora, em modo best effort.
3. A saída parcial só reduzia a quantidade no banco. Agora fica **desligada em posição real**.
4. A reconciliação (`index.ts`) pulava usuário sem posição real esperada, então posições já abertas na corretora na hora da conexão nunca eram adotadas. Agora, com o kill-switch ligado e a corretora conectada, ela verifica a cada 60s.
5. Conectar a conta real (`POST` de `broker_credentials`, `supabase/functions/server/index.ts`) agora **coloca em STOPPED as sessões RUNNING** do usuário. Ele religa a IA na tela, já no modo real.
6. **Tamanho proporcional ao saldo (pedido 6):**
   - Em execução real, a base do tamanho é o **saldo real da corretora**. O "Capital para IA" vira teto só no demo (`tools.ts`).
   - O `MT5_HARD_RISK_USD` escala com o saldo por meio de `MT5_HARD_RISK_REF_CAPITAL_USD` (novo em `config.ts`; `.env` = 53).

`tsc --noEmit` do motor passou limpo. **Nada foi testado com ordem real.** O aviso na tela para a posição demo que segue aberta depois da conexão **não foi feito**.

Arquivos: `llm-active-brain/src/{config,index,liveExecution,neuralBridge,tools}.ts`, `supabase/functions/server/index.ts`, `llm-active-brain/.env` (fora do git).

## Latência medida (pedido 4), probe de ~45s, sem ordem
| Trecho | Tempo |
|---|---|
| Relay → Supabase Realtime → motor | 15–23 ms |
| Tick da corretora → motor (stream) | p50 0,65–1,9 s, p95 1–4,8 s |
| REST `/mt5-prices` (fallback do motor e da tela) | 2,1–2,7 s por chamada |

- O gargalo é MetaAPI (Londres) → relay no Mac (Brasil), e o caminho REST. Parte do número tick→motor pode ser diferença de relógio.
- A latência de **ordem** não foi medida, porque exigiria uma ordem real. Ela passa por magic link (JWT em cache) → Edge Function → MetaAPI REST → `getPositions` de confirmação. Estimativa: alguns segundos.
- **Recomendação, em ordem:**
  1. Relay + motor num servidor em Londres, perto da MetaAPI e da Infinox.
  2. Ordens pela conexão de streaming da MetaAPI nesse processo, sem Edge Function/REST.
  3. Motor e tela usarem só o stream.
  4. Nível máximo: terminal MT5 próprio em VPS no Equinix LD4, com ponte direta, sem MetaAPI.
- O Cleber ainda não decidiu.

## Peso das entradas (pedido 7), PENDENTE de decisão do Cleber
O real ficou com ~1/3 do peso do demo, por causa da preparação da manhã ([SESSAO_2026-12-02_PREPARACAO_LIVE_50_USD.md](SESSAO_2026-12-02_PREPARACAO_LIVE_50_USD.md)).

| | Demo de hoje (teste US$15) | Demo antes do teste | Real agora |
|---|---|---|---|
| `.env` | TARGET 5.5 / PCT 0.056 / HARD 15 | TARGET 5.5 / PCT 0.03 / HARD 8 | TARGET 1.85 / PCT 0.0185 / HARD 2.5 |
| Risco no stop | ~15% do saldo | ~8% | ~5% |
| Com US$53 | ~US$8 | ~US$4,25 | ~US$2,50 |

- Conflito: a trava de perda do real é 10% (US$5,30). Com o peso do demo de hoje, **um stop já passa da trava**.
- Igualar ao demo exige decidir também a trava diária.
- Para o novo `MT5_HARD_RISK_USD`, ajustar `MT5_HARD_RISK_REF_CAPITAL_USD` para o saldo em que ele foi calibrado (ex.: HARD 15 com REF 100).
- Pergunta feita, sem resposta: qual peso do demo, e para quanto sobe a trava diária.

**DECIDIDO pelo Cleber:** peso "demo antes do teste", ~US$4,25 de risco por entrada (máximo US$5), "diminuir a ambição com US$50".
- `.env` aplicado: `MT5_MAX_RISK_PCT_PER_TRADE=0.03`, `MT5_HARD_RISK_USD=8`, `MT5_HARD_RISK_REF_CAPITAL_USD=100`, `MT5_TARGET_REWARD_USD=5.5`.
- Inalterados: `MT5_LOT_MULTIPLIER=2.7`, `MT5_HEAVY_MULTIPLIER=1.0`.
- Backup: `.env.bak-20261202-pre-peso425`.
- Com US$53: risco ~US$4,24, alvo ~US$7,87. Tudo escala com o saldo real.
- Trava diária mantida em 10% (US$5,30): 1 stop cabe, o 2º para o motor.

## Colocação no ar (fim da sessão, ~10:20 BRT)
- Merge em `dev` e push feitos: `45b2cf84f` (código) e `5feb088c7` (docs).
- O 1º restart (10:12) subiu **antes** da mudança de peso (10:16). Foi refeito às **10:17:09** e confirmado: 1 processo só (PID 10017), com o peso de ~US$4,25 e `MT5_LIVE_EXECUTION_ENABLED=true` valendo.
- O 1º deploy da função `server` falhou porque rodou dentro de `llm-active-brain/`. O Cleber refez na raiz e respondeu "feito" (sucesso não conferido no Supabase).
- Setup salvo pelo Cleber: `allocatedCapitalUsd=53` e cesta de 11 ativos (BTCUSD, EURUSD, NAS100, SPX500, XETUSD, US2000, XAUUSD, UK100, XAGUSD, UKOUSD, SOLUSD). No real, o capital alocado não limita o tamanho; a base é o saldo real.
- Na última checagem, **a IA ainda NÃO estava ligada**: nenhuma sessão RUNNING, e `6dd86e32…` segue STOPPED.
  - A única posição aberta era a NAS100 LONG demo (`live=false`). Nenhuma ordem real havia sido enviada.
  - Ao ligar, provavelmente reusa a sessão `6dd86e32…` (initial_balance 100, histórico demo). A tela filtra `is_live_execution`, mas vale conferir.
- O Cleber vai ligar a IA e acompanhar **de 10 em 10 minutos em outra sessão**.

## Roteiro do monitoramento de 10 em 10 min (para a próxima sessão)
A cada checagem:
1. Processo único: `pgrep -fl "tsx src/index.ts"`.
2. Sessão RUNNING: `ai_sessions`.
3. Entradas novas: `ai_trades` com `is_live_execution=true` e `broker_position_id`.
4. No log, procurar:
   - `[SIZING DEBUG]`: risco ≈ US$4,24 com saldo de US$53;
   - `CIRCUIT BREAKER`;
   - `fechamento REAL ... nao confirmado`;
   - `stop novo ... NAO aplicado na corretora`;
   - `[live-reconcile]`.
5. Comparar as posições do banco com as da corretora (o relay grava `live_account_state`).
6. Trava diária de 10% (US$5,30): 2 stops param o motor até o restart.
7. A NAS100 demo deve fechar só no simulado, sem nenhuma ordem real.

## Pendente (Cleber), em ordem
1. ~~Merge e push~~ (feito).
2. ~~Deploy `server`~~ (Cleber disse "feito", não conferido).
3. ~~Decidir o peso~~ (feito: ~US$4,25).
4. ~~Restart~~ (feito às 10:17:09).
5. **Ligar a IA na tela** (Setup já salvo). Na 1ª entrada, conferir `live_execution:true` e o risco no `[SIZING DEBUG]`.
6. Decidir a arquitetura de baixa latência (Londres + ordens por streaming).

## Ressalvas
- O motor segue sem edge comprovado. Mais peso = mais ganho e mais perda na mesma proporção.
- `ChartView.tsx` tem mudanças de outra sessão e ficou fora do commit.
- O token da MetaAPI foi colado inteiro numa conversa anterior. Recomendado revogar e gerar outro (não confirmado).

## Adendo (~10:45 BRT): IA cega, token e opção A de risco
- `METAAPI_TOKEN` do Supabase dava 401 → candles SIMULATED (recusados) e preço sem MetaAPI: a IA operava sem indicadores. Cleber regravou o secret com o token do relay; dados reais voltaram (candles ~0,3–2,9 s). Índices (NAS100/SPX500/US2000) ainda chegam sem MACD/estocástico no motor — causa não investigada.
- Conta real com `tradeAllowed: false` em `live_account_state`: nenhuma ordem real sai até a Infinox liberar.
- Trava diária vinha do Setup em 5% (~US$2,65), menor que 1 stop. Opção A do Cleber: risco ~US$10/entrada, alvo ~US$18, trava diária 40% (Cleber ajusta no Setup).
- `.env`: `MT5_MAX_RISK_PCT_PER_TRADE` 0.03→0.069, `MT5_HARD_RISK_USD` 8→18.6 (ref 100), `MT5_TARGET_REWARD_USD` 5.5→12.4. Backup `.env.bak-20261202-pre-opcaoA`. Restart ~10:45 BRT, processo único. Aviso de governança no boot é intencional.
- Termômetro de risco 68%: lê patrimônio da sessão demo, não da conta real (US$53,77, drawdown 0). Não corrigido.
