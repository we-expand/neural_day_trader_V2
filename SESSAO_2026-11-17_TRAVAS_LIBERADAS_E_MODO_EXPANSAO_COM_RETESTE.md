# Sessão 2026-11-17 — Travas liberadas e modo expansão com ciclo de reteste

## Contexto
- 16/11 noite: consultoria de monetização/regulatória (CFD, CVM, brokers B2B) — detalhe em `SESSAO_2026-11-16_CONSULTORIA_REGULATORIA_CFD_FUNDO_CLUBE_FUTUROS_E_SANDBOX_CVM.md`. Motor reiniciado 22:50 BRT.
- 17/11: Cleber perguntou por que a LLM não abria posições.

## Diagnóstico (log `llm-brain.log`)
Nenhum bug. Análise ok (chegou a montar BTCUSD LONG, XAUUSD SHORT), mas travas barravam:
1. **Limite de perda diária do Setup (5%)** — 41 bloqueios; prejuízo real do dia 8,22%. Valor vem do Supabase (`ai_user_config.dailyLossLimit`), não do `.env`.
2. **Janela de evento de alto impacto** — "Retail Sales MoM" 13:30Z (20 min antes a 60 depois).
3. Vetos de método: setupType REVERSAO sem padrão de candle, ROMPIMENTO sem candle fechado, estocástico rápido extremo (SPX500 2,45; NAS100 4,33), veredito 1H, sequência de 3 velas, alvo colado em suporte.
4. `MT5_EXPANSION_LIVE=false` no `.env` (provável herança do congelamento da réplica 02/09): modo expansão estava desligado, então nada liberava os vetos de estocástico/MACD em queda forte.

## Decisões do Cleber
- "Libera essas duas travas" (perda diária + janela de notícia): a LLM está em treino e não pode ficar parada.
- Modo expansão: quando o mercado rompe fundo/topo e cumpre degraus de Fibonacci, a IA deve acompanhar/entrar mesmo com estocástico e MACD sobrevendidos (e o espelho em sobrecompra).
- Rompimento correto (corrigiu minha leitura por duas vezes — 100% e "primeiro alvo"): degraus são 61,8% (1º), 100% (2º), 161,8% (3º). O gatilho é o rompimento do topo/fundo, que vira o **0% do Fibonacci**.
- Ciclo do rompimento: o mercado tem que **fechar além** do nível; fechando, na maioria das vezes volta a testar (vira resistência/suporte); a **entrada vem depois que ele resiste**. Vale para compra e venda.
- Exemplo do print (SPX500 15m, 13:21): queda de ~7.480 a ~7.295, tocou o degrau de 100%, reagindo; ainda podia romper ou voltar.

## Mudanças feitas
| Item | Onde | Detalhe |
|---|---|---|
| Janela de notícia desligada | `.env` | `HIGH_IMPACT_NEWS_GATE_ACTIVE=false` |
| Perda diária ignorada | `.env` + `src/neuralBridge.ts:494` | `DAILY_LOSS_LIMIT_DISABLED=true` faz `dailyLossLimitPct = null` |
| Modo expansão religado | `.env` | `MT5_EXPANSION_LIVE=true` |
| Expansão libera sem exigir estocástico validando | `src/tools.ts` (~1231) | rollback `MT5_EXPANSION_REQUIRE_STOCH=true` |
| Ciclo fechar → reteste → resistir | `src/fibCorridor.ts` | novo campo `reteste`: SEM_FECHAMENTO, AGUARDANDO_RETESTE, RETESTANDO, RESISTIU, FALHOU (tolerância do reteste = 10% da perna; velas fechadas = todas menos a atual) |
| Estado exposto à LLM | `src/fibLive.ts` | `reteste` no placar do corredor |
| Só RESISTIU libera as travas | `src/tools.ts` | rollback `MT5_EXPANSION_REQUIRE_RETEST=false` |
| Prompt da LLM | `src/agent.ts` | regra do rompimento + ciclo de reteste |

Passagem intermediária errada (removida): amarrar a liberação ao degrau de 100% rompido (`rompeu100`, `MT5_EXPANSION_BREAK100_RELEASES`).

## Continuam valendo
Tetos de risco/lote/exposição, integridade de cotação/spread, 1 lado por símbolo, cooldown de perdas, aborto automático do teste, validador de contradição do raciocínio.

## Estado / pendências
- `tsc --noEmit` limpo; motor reiniciado várias vezes e rodando com o código novo. Scripts de `scripts/test-*.ts` NÃO rodados.
- Não visto ao vivo: nenhum `[EXPANSAO-LIBERA]`/`[MODO-EXPANSAO]` nem entrada desde as mudanças; caso de ALTA nunca testado com dado real.
- Se o preço cai sem nunca retestar (como o SPX500), o motor espera e não persegue; condição de entrada sem reteste em movimento forte ficou em aberto para o Cleber definir.
- Perda diária desligada: prejuízo do dia em 8,22% e sem teto de proteção; sugestão (não adotada) de teto maior, ex. 15%.
- Commit pendente do Cleber (arquivos: `agent.ts`, `fibCorridor.ts`, `fibLive.ts`, `neuralBridge.ts`, `tools.ts`; `nyOpenTrade.ts` já vinha modificado antes e fica de fora). `.env` não vai para o git.
- Rollbacks: `HIGH_IMPACT_NEWS_GATE_ACTIVE=true`, `DAILY_LOSS_LIMIT_DISABLED=false`, `MT5_EXPANSION_LIVE=false`, `MT5_EXPANSION_REQUIRE_STOCH=true`, `MT5_EXPANSION_REQUIRE_RETEST=false`.

## Comandos entregues
```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add llm-active-brain/src/agent.ts llm-active-brain/src/fibCorridor.ts llm-active-brain/src/fibLive.ts llm-active-brain/src/neuralBridge.ts llm-active-brain/src/tools.ts
git commit -m "feat(llm-brain): modo expansao so apos fechar alem do nivel + reteste + resistir (compra e venda), libera estocastico/MACD; chave DAILY_LOSS_LIMIT_DISABLED"
git push origin dev
cd llm-active-brain && ./restart.sh
```
