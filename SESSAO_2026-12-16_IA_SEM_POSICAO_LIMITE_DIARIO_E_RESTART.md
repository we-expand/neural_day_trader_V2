# Sessão 2026-12-16 — LLM não abre posição: diagnóstico, limite diário e restart

## Pergunta do Cleber

"A nossa LLM não está abrindo posições. Precisa verificar o porquê e se ela está trabalhando e funcionando corretamente."

## Veredito

A LLM está funcionando: decide, loga e aplica os gates. Hoje ela não abre posição por dois motivos:

1. **Limite de perda diária do Setup (5%) atingido** — o principal bloqueio. Bloqueia novas entradas até 00:00 BRT.
2. **Vetos de método** (confirmação de candle para ROMPIMENTO/REVERSAO, vetos de MACD e estocástico) antes do restart.

Não há bug de execução identificado.

## Estado do motor

- Processo: `llm-active-brain`, PID **92497**, reiniciado às **17:41 BRT** (lock em `llm-brain.pid`).
- Execução real ligada (`MT5_LIVE_EXECUTION_ENABLED=true`).
- Sessão: `3d863649-4092-4abc-8d5a-2f7a1e204fb5`.
- Config do Setup: risco 10%/trade, capital alocado US$50, limite diário 5%, cadência AGRESSIVA, timeframe 15m, alvo POUCOS, lote máximo 1, máx. 5 posições.
- Ciclo a cada ~40s.

## Bloqueio por limite diário (causa principal)

- Código: `src/tools.ts` (~linhas 1480–1495), no `open_position`.
- Regra: se o prejuízo realizado de hoje (desde 00:00 BRT, `getTodayRealizedPnl`) ≥ `dailyLossLimitPct` do saldo, bloqueia nova entrada. Não fecha posições existentes.
- Saldo usado (`getMt5AccountBalance`) = `initial_balance` + soma de `net_pnl` dos trades fechados da sessão.
- Dados de hoje (banco, 5 trades fechados desde 00:00 BRT): **−US$7,14**.
- Denominador implícito: ~US$93 (7,14 / 7,69%). Inferido a partir da mensagem do motor; `initial_balance` não conferido no banco.
  - Se o denominador fosse US$50 (capital alocado), a perda seria 14,3%. O bloqueio ocorreria do mesmo jeito.
- Tentativa bloqueada após o restart: NAS100 LONG, confiança 79,2%, às 19:13 UTC.

## Vetos de método antes do restart (hoje, 14h–16h BRT)

- SOLUSD VENDA (ROMPIMENTO): último candle fechado ainda não confirmou o rompimento.
- SOLUSD VENDA (REVERSAO): sem padrão de candle de reversão alinhado a SHORT.
- BTCUSD COMPRA (REVERSAO): sem padrão de candle de reversão alinhado a LONG.
- XAGUSD VENDA (ROMPIMENTO): mesma regra de candle fechado.
- Vetos de estocástico e MACD 1H/5m, e de R:R, citados nos ciclos 3–4.

## Problemas encontrados (não corrigidos)

1. **A LLM confunde % com US$.** Escreve "perda diária $7.69 > $5.0", mas são percentuais. Não altera a decisão; polui o log.
2. **Fechamento discricionário suspenso pelo LLM council** (regra de 2026-09-11, `close_position`). A XETUSD SHORT segue aberta com tese invalidada, em torno de −US$5,80, até o stop mecânico.
3. **Divergência com a memória do projeto.** A memória registra "limite diário só no real", mas o gate roda para qualquer sessão com `dailyLossLimitPct` definido. Este Setup tem 5%. Não está claro se a sessão é DEMO ou LIVE. Precisa de decisão do Cleber.
4. **Cesta:** US30 está no Setup mas fora de `MT5_ASSET_BASKET` (ignorado em silêncio). GER40 com cotação de ~53 mil segundos (stale, não abre). XETUSD com aviso de "preço travado" repetido.
5. **Escrita de `ai_brain_activity_log`:** a coluna `event_type` não existe (usar `message`).

## Estado do código (não commitado)

- HEAD do motor: `e0a623a7a` (fechamento mecânico e stop/breakeven chegam à corretora, com confirmação). Anteriores: `dce27dc19` (trava de confiança 75%+), `e25efabca` (alvo dinâmico sem a mesa + US30 de volta).
- Working tree com alterações não commitadas em `llm-active-brain/src/`:
  - 13 arquivos removidos: `b3/contracts.ts`, `compactForPrompt.ts`, `danceScanner.ts`, `dayRollover.ts`, `exaustaoContra1h.ts`, `fibCascade.ts`, `lessonContext.ts`, `macdForce.ts`, `mediasDoCaminho.ts`, `mtfConfluence.ts`, `prevDayRange.ts`, `rompimentoEntrada.ts`, `timeframeDance.ts`.
  - Modificados: `assetBasket.ts`, `atr.ts`, `config.ts`, `desk.ts`, `fibCorridor.ts`, `fibLive.ts`, `index.ts`.
- Verificação: `tsc --noEmit` sem erros em `src/`. Erros apenas em `scripts/` que importam os módulos removidos (ex.: `scripts/audit-dance.ts`, `scripts/test-lesson-context.ts`, `scripts/test-fib-cascade.ts`, `scripts/b3-contracts.test.ts`). O restart carregou esse estado.
- Commit: **não feito**. Comando sugerido, para revisão antes:

```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add llm-active-brain/src && git commit -m "llm-brain: estado atual do motor (remocao de modulos antigos e ajustes)"
```

## Ações desta sessão

- Consultas read-only no Supabase (`ai_trades`, `ai_brain_activity_log`) e leitura de código e logs.
- Restart do motor (`./restart.sh`), autorizado pelo Cleber, às 17:41 BRT.
- Nenhuma alteração de config, código ou banco.

## Pendências

- [ ] Decidir sobre o gate de limite diário: real-only (memória) ou todas as sessões (código atual).
- [ ] Revisar a remoção dos 13 módulos `src/` e commitar (comando acima).
- [ ] Corrigir ou atualizar os scripts de teste que importam módulos removidos.
- [ ] Corrigir o texto do log que mistura % com US$ no bloqueio de perda diária.
- [ ] Decidir sobre a posição XETUSD SHORT com tese invalidada e o bloqueio de fechamento discricionário.
- [ ] Incluir US30 na cesta, ou tirá-la do Setup; investigar GER40 e XETUSD (preço travado).
- [ ] Após 00:00 BRT, verificar se o motor volta a abrir posições.
