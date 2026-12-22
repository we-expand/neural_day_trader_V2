# Sessão 2026-12-06 — LLM não abria posições: aborto do teste barrava o DEMO; travas por resultado agora só no real

## Pergunta do Cleber
"Por que a nossa LLM não está abrindo posições nenhuma? Tem alguma trava ligada nela?"

## Diagnóstico (15:05 BRT, ciclo 94/95)
- Motor de pé (1 processo, cotações frescas, LLM analisando os 9 ativos da cesta: BTCUSD, XETUSD, SOLUSD, ADAUSD, DOGUSD, DOTUSD, BNBUSD, UNIUSD, LNKUSD). Nenhuma posição aberta.
- Causa: **aborto automático do teste** (`getTrialAbortReason`, `llm-active-brain/src/neuralBridge.ts`), chamado em `open_position` (`src/tools.ts`). Ativo por `MT5_TRIAL_START_ISO=2026-12-04T14:35:00Z` (`.env:219`).
- Motivo registrado (59 recusas `[TESTE-ABORTADO]` no log): `E[R] líquido médio de -0,41R em 14 entradas (limite -0,3R) desde 2026-12-04T14:35Z`.
- Esse bloqueio não expira sozinho: só destrava com novo `MT5_TRIAL_START_ISO` + restart.
- A função tem 3 regras: pausa de 60 min após 3 perdas seguidas (expira), E[R] médio < -0,3R com ≥10 entradas (firme), perda acumulada ≥ 60% do capital (firme, longe).
- Sem relação com o bloqueio: erro `[tuning] ... mt5LotMultiplier ... has only a getter` a cada ciclo (conflito do getter do multiplicador de fim de semana 1,75x com o perfil de tuning, já anotado em 05/12). Não bloqueia entrada, mas o perfil de tuning não é aplicado.

## Decisão do Cleber (repetida, regra fixa)
Travas que bloqueiam operação **só existem no dinheiro real**. No DEMO elas deixam de existir: "o demo é para treinar, a IA tem que funcionar, tem que andar, tem que operar".

## O que foi feito (`llm-active-brain/src/tools.ts`)
1. Aborto automático do teste: `getTrialAbortReason` só é consultado com `liveExecActive` verdadeiro (linha ~1279).
2. Cooldown de perdas seguidas no mesmo símbolo+lado (`mt5LossStreakThreshold`): só vale no real (linha ~1784); em DEMO a lista de fechados recentes vai vazia.
- `tsc --noEmit`: nenhum erro novo em `tools.ts`.

## Auditoria do que ainda barra no DEMO
- Já liberado/só real: limite diário (só real), circuit breakers de saldo/perda absoluta (caminho de execução real), teto 24h = 1000, confiança mínima = 0, mesa desligada (`MT5_DESK_MODE=off`).
- Ainda barra no demo (não mexido, decisão pendente do Cleber):
  - Teto de exposição correlacionada (`MT5_MAX_CORRELATED_NOTIONAL_USD=15000` × multiplicador). Limita tamanho, não depende de resultado.
  - Vetos de método (estocástico extremo, exaustão, extremo do dia, dia anterior): julgamento de entrada que o Cleber ensinou; mexer muda a estratégia.

## Restart
Motor reiniciado com `./restart.sh` (dentro de `llm-active-brain/`) a pedido do Cleber. 1 processo confirmado, ciclo 1 iniciado, sessão elegível encontrada. **Primeira entrada pós-restart ainda não confirmada no log.**

## Commit (entregue ao Cleber, não rodado por mim)
```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add llm-active-brain/src/tools.ts
git commit -m "fix(llm-brain): aborto do teste e cooldown de perdas seguidas so valem no real; demo nunca e barrado por resultado" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
git push origin dev
```

## Pendente
- Conferir no log que a LLM abriu a primeira posição após o restart.
- Decidir se o teto de exposição correlacionada também sai do DEMO.
- Conflito `mt5LotMultiplier` (getter) × perfil de tuning segue aberto.
- O −0,41R em 14 entradas (desde 04/12) é o resultado real do período; o protocolo de rodadas de 10 continua valendo para julgar, mas sem travar o DEMO.
