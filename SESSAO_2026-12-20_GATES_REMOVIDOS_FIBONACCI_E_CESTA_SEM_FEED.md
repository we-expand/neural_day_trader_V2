# Sessão 2026-12-20 — gates removidos, IA reiniciada, Fibonacci e cesta sem feed

## O que o Cleber decidiu hoje (conta real Infinox, US$ 8,84 no início)

- Foco: fazer a LLM operar sozinha e treiná-la. Tudo que trava a entrada deve sair.
- Ordens manuais do Cleber (BTCUSD): ele cuida delas. **Não mexer, não reportar stop/alvo de novo.**
- Stops e alvos das posições: o Cleber afirmou que estão posicionados e corretos. Não verificar de novo sem pedido.

## Alterações feitas (todas sem commit; commits entregues ao Cleber)

### Gate de risco do servidor (Supabase, KV `risk-config:aeb3ec15-…`)
- `maxDailyLossPercent` 5 → 100; `maxDrawdownPercent` 35 → 100. Pico, kill-switch (0) e tamanho máximo (10%) mantidos.

### Configuração do app (`ai_user_config`, usuário aeb3ec15-…)
- `dailyLossLimit` 5 → 100; `maxDrawdown` 35 → 100; `minWinRate` 30 → 0.
- Motivo do valor antigo: `dailyLossLimit` 5% bloqueava com saldo abaixo do pico.

### Frontend (commit `1d4f96e0d` cobre runTradingCycle; `useApexLogic.ts` pendente)
- `src/app/hooks/useApexLogic.ts`:
  - SAFE MODE em LIVE não chama mais `forceCloseAllLivePositions()`; só registra log.
  - Queda de conexão com o MT5 em LIVE não aciona mais SAFE MODE (só log).
  - Import removido.
- `src/app/services/strategy/runTradingCycle.ts` (commit `1d4f96e0d`): proteção de cauda e kill-switch não fecham mais posições LIVE; só registram aviso.
- `src/app/components/ChartView.tsx` (pendente): cópia viva dos desenhos gravada no sessionStorage a cada 1,5s (chave `chart_live_drawings_<usuário>`), restaurada no mesmo ativo ao recarregar; apagar tudo limpa a cópia.
  - **Não testado na tela.** O travamento da página segue sem causa identificada.

### Motor da IA (`llm-active-brain/.env`, backup `.env.bak-20261220-sem-bloqueios` e `.env.bak-20261220-sem-teto`)
- `MT5_MIN_CONFIDENCE` e `MT5_MIN_CONFIDENCE_WEEKEND`: 75,01 → 0.
- `MT5_MIN_RR_AFTER_SR_CAP` e `MT5_SCALP_MIN_RR`: 1,0 → 0.
- `BLOCK_ENTRY_ON_STALE_INDICATORS=false` (antes ligado por padrão).
- `MT5_HARD_RISK_USD`: 2,6 → 0 (teto de perda por operação removido).
- Motor reiniciado pelo `restart.sh` às 10:34 BRT: 1 processo, PID 47007.

## Riscos registrados (não resolvidos)

- **Sizing sem teto por operação**: `MT5_MAX_RISK_PCT_PER_TRADE=0,10`. Com saldo de ~US$ 4 a 9, um lote mínimo de BTCUSD pode arriscar mais que a conta. Não verificado como o motor trata lote mínimo acima do risco.
- **Saldo caiu de US$ 8,84 para US$ 4,36** (equity US$ 5,02) em 13:35 UTC.
- **`tradeAllowed=false`** na última leitura da corretora. Não identificado se bloqueia ordens.
- **Travamento da página**: "Página sem resposta" recorrente. Causa não identificada. Recarregar a aba era o único jeito.

## Decisão em aberto (cesta da IA sem preço)

Símbolos da cesta sem feed de preço no relay: **DOGUSD, ATMUSD, AVAUSD, TRXUSD, XETUSD, UNIUSD**.

- No log do motor, DOGUSD, ATMUSD e TRXUSD voltam com preço `null`.
- Cotação via REST leva 8–37 s por símbolo. Ciclos de minutos e a IA não avalia esses símbolos.
- Teste de cobertura do relay (2026-12-20): XETUSD, UNIUSD e TRXUSD sem nenhum tick. DOGUSD, ATMUSD e AVAUSD fora do relay por desenho.

Opções:
1. **Tirar os seis da cesta da IA** (só configuração). Restam BTCUSD, SOLUSD, XRPUSD, BNBUSD, ADAUSD.
2. **Corrigir o relay** (`streaming-relay/src/index.ts`, loop sobre `DEFAULT_ANALYSIS_BASKET`) para transmitir XETUSD, UNIUSD e TRXUSD. Exige rebuild e reinício do relay.

**Pendente do Cleber:** escolher 1 ou 2.

## Comandos para o Cleber rodar (commit)

```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add src/app/hooks/useApexLogic.ts src/app/components/ChartView.tsx && git commit -m "fix(safe-mode): queda do MT5 nao desliga a IA; grafico preserva desenhos ao recarregar (2026-12-20)" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>" && git push origin dev
```

## Estado do código (para retomar)

- `git status` do frontend: `useApexLogic.ts` e `ChartView.tsx` modificados, não commitados.
- `runTradingCycle.ts`: já no commit `1d4f96e0d`.
- Verificação: `tsc --noEmit` sem erro novo nas linhas tocadas (há erros pré-existentes em outras partes de `ChartView.tsx`).
