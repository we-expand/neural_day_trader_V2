# Sessão 2026-12-02: preparação do modo real (LIVE) com US$ 50

Resumo da conversa, não é transcrição. Só o `llm-active-brain/.env` mudou, nenhum código. Motor **não** reiniciado: nada está valendo ainda.

## Pedidos do Cleber, em ordem
1. Pôr US$ 50 de dinheiro real para a mesma LLM do demo operar no real. Ambiente preparado antes do depósito (dinheiro ainda não estava na conta).
2. Ajustar a LLM para capturar por volta de R$ 10 por entrada, ou um pouco mais, operando do mesmo jeito.
3. Mudou para "capturar de 5 em 5%", pelo menos no começo. Entendido como alvo de 5% do saldo por entrada (~US$ 2,50 com US$ 50).

## Como o modo real liga (levantado nesta sessão)
- Chave mestra: `MT5_LIVE_EXECUTION_ENABLED` (`config.ts`, ~linha 1090). Estava `false`.
- Com a chave ligada, o motor só manda ordem real se o usuário tiver conta conectada em `broker_credentials` (tela AI Trader). A checagem é dinâmica, feita por `isLiveExecutionActive()` em `liveExecution.ts`. A sessão demo do usuário vira real.
- O limite de perda do real é `MT5_LIVE_ABSOLUTE_LOSS_LIMIT_PCT=10` (10% do saldo real). Ao passar disso, o circuit breaker trava o motor até o restart.

## Problema achado antes de mudar
- O sizing estava calibrado para o teste demo de hoje: risco de até US$ 15 por entrada, que é 30% de uma conta de US$ 50.
- O piso de lote (`MIN_LOTS × MT5_LOT_MULTIPLIER 2,7`, em `tools.ts`, ~linhas 3230) é aplicado depois do teto percentual. Só `MT5_HARD_RISK_USD` reduz o lote de novo, e nunca abaixo de `MIN_LOTS`.
- Precedente: em 09/09, US$ 22 terminaram em Stop Out e saldo zero (ver `SESSAO_2026-09-09_EXECUCAO_REAL_LIVE_METAAPI_STOP_OUT.md`).

## Estado final do `.env`
| Variável | Antes (demo de hoje) | Agora | Com US$ 50 |
|---|---|---|---|
| `MT5_TARGET_REWARD_USD` | 5.5 | **1.85** | alvo ~US$ 2,50 (5%), que acompanha o saldo |
| `MT5_HARD_RISK_USD` | 15 | **2.5** | perda máxima no stop ~US$ 2,50 (fixo em US$) |
| `MT5_MAX_RISK_PCT_PER_TRADE` | 0.056 | **0.0185** | 50 × 0,0185 × 2,7 ≈ US$ 2,50 |
| `MT5_LIVE_EXECUTION_ENABLED` | false | **true** | libera o real (exige conta conectada) |

Inalterados: `MT5_LOT_MULTIPLIER=2.7`, `MT5_HEAVY_MULTIPLIER=1.0` e `MT5_LIVE_ABSOLUTE_LOSS_LIMIT_PCT=10`.

Valor intermediário, já substituído: alvo de R$ 10, com `TARGET=1.4`, `HARD_RISK=2` e `PCT=0.015`.

Fórmula do alvo: `MT5_TARGET_REWARD_USD × (saldo / 100) × 2,7`. O dólar usado na conta foi R$ 5,57.

## Backups
- `.env.bak-20261202-pre-live50`: antes de tudo (config do demo, risco US$ 15).
- `.env.bak-20261202-pre-alvo5pct`: versão de R$ 10 (1.4 / 2 / 0.015).

## Ressalvas registradas
- O risco também é 5% por entrada. 2 stops seguidos levam ~US$ 5, que é o limite de 10% do modo real, e aí o motor para até o restart.
- No BTCUSD, o lote mínimo pode passar de US$ 2,50 de risco, porque o motor não abre menos que `MIN_LOTS`. Conferir o `[SIZING DEBUG]` na 1ª entrada.
- `MT5_HARD_RISK_USD` é fixo em dólar: se a conta crescer, o risco não sobe junto sem ajuste.
- Depois do restart com a conta conectada, a sessão demo vira real.
- Tamanho não cria vantagem: o motor segue sem edge comprovado (ver CLAUDE.md, "Cérebro de decisão").

## Passos pendentes (Cleber)
1. Depositar US$ 50 na Infinox e conferir o saldo no MT5.
2. Conectar a conta real na tela **AI Trader** (MetaAPI Account ID + Token).
3. `cd llm-active-brain && ./restart.sh`
4. No log: 1ª entrada com `live_execution:true`, alvo ~US$ 2,50 e risco ≤ ~US$ 2,50.

Commit: só deste `.md` (opcional). O `.env` não vai para o git.
