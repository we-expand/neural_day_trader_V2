# Sessão 2026-11-11 — Réplica do 02/09, vetos desligados, lote 2,7 e teto duro de risco

Teste do LLM Brain (`llm-active-brain/`, DEMO) replicando a configuração do dia 02/09/2026 (80% de acerto) pra achar o edge.
Sessão do motor: `aa69a1bd-6361-4c2e-8b17-ba39dd1a159c`.

## Critério de sucesso do Cleber
Rodadas de **10 entradas fechadas**: acerto **60–80% E dólar líquido positivo** ("não adianta 60% de acerto e entregar prejuízo"). Depois mais 10, e assim por diante. Poucas modificações: "a gente encontrou o edge, cuidado".

## Perguntas e respostas
- **80% em ~15 trades pode ser sorte?** Sim, amostra pequena demais pra provar edge; só rodadas de 10+ dizem.
- **IA sem entradas** — causas achadas e corrigidas abaixo.

## Problemas e correções
| Problema | Correção |
|---|---|
| Timeout de 45s da LLM local (Qwen via Ollama) | `LLM_CALL_TIMEOUT_MS=300000` |
| Prompt estourando contexto (31,6k/32k; depois 48,7k/49k) | Modelo novo `qwen35-trading-48k` (`/tmp/Modelfile48k`, `num_ctx 49152`). Ciclo 2 ainda perdeu 1 vez por `finish_reason=length` (não resolvido estruturalmente: exigiria cesta menor/cotações mais curtas) |
| Swap do Mac até ~14,8GB deixando o motor lento | Cleber fechou WhatsApp/MetaTrader; cesta reduzida a 6 ativos (BTCUSD, EURUSD, NAS100, SPX500, XETUSD, US2000) |
| Vetos pós-02/09 barrando entradas | `MACD_5M_TURN_GATE=false` e `MT5_STOCH_EXTREME_GATE_ALL_SETUPS=false`. Veto de REVERSAO exigir padrão de candle **continua ligado** |
| Limite de perda diária 5% voltando sozinho | Setup do navegador re-salva `ai_user_config` e sobrescreve o SQL. `dailyLossLimit=0` via SQL; motor só lê se >0 (`neuralBridge.ts:493`). **Zerar também na UI do Setup** |
| Captura baixa por entrada | `MT5_LOT_MULTIPLIER=2.7` (Cleber: manter exatamente, "a máquina tem que fazer dinheiro") |
| Piso de lote aplicado depois do teto de risco: BTCUSD 0,03 lote, risco US$15,88 (alvo US$23,82) | Escrito teto duro `MT5_HARD_RISK_USD` (inerte por padrão). Cleber decidiu **congelar** e não ativar; R:R 2,0 (`MT5_RR_POUCOS`) e teto também não aplicados |

## Código alterado (não commitado)
- `llm-active-brain/src/config.ts`: `mt5HardRiskUsd` (env `MT5_HARD_RISK_USD`, default 0).
- `llm-active-brain/src/tools.ts`: após o piso de lote, se `mt5HardRiskUsd>0` e o risco real passa dele, reduz lotes (mín. `MIN_LOTS`) e recalcula risco. `tsc --noEmit` passou.
- Comando de commit entregue ao Cleber (ele roda).

## Config congelada (`.env.bak-20261111-congelado`)
`MT5_LOT_MULTIPLIER=2.7`, dois vetos off, cesta de 6, `LLM_CALL_TIMEOUT_MS=300000`, `LLM_MODEL=qwen35-trading-48k`, daily loss 0, WATCHER off, `MT5_MIN_CONFIDENCE=0`. Backups: `-pre-timeout`, `-pre-vetos`, `-pre-mult27`, `-pre-rr2`.

## Resultado parcial (6 fechadas, 1 aberta)
SPX500 +12,14 (TP) · NAS100 +10,52 (TP) · BTCUSD SHORT +4,16 (trailing) · EURUSD SHORT +0,64 · SPX500 −6,40 · US2000 −7,31.
**4/6 = 67%, líquido +US$13,75**, ganho médio ≈6,87, perda média ≈6,86. BTCUSD LONG aberta (entrada 74491,01; stop 73961,73; TP 75284,93; 0,03 lote). Amostra pequena, sem prova de edge.
Obs.: a IA disse que o stop da US2000 estava no breakeven; não estava (fechou no SL original, −7,31).

## Pendências
1. Cleber roda o commit (config.ts + tools.ts, inerte por padrão).
2. Zerar limite de perda diária na UI do Setup.
3. Consolidar a 1ª rodada quando houver 10 fechadas (faltam 4): acerto 60–80% + dólar líquido positivo, ganho médio × perda média.
4. Risco: swap do Mac perto do limite pode travar o modelo local.
5. Acompanhamento encerrado a pedido do Cleber; motor roda sozinho. Não reiniciar nem mexer no `.env` sem pedido.
