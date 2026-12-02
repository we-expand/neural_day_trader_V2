# Sessão 2026-12-02 (~13:57 BRT) — AI Trader "bagunçado", 7 ordens US30, lote e termômetro

## Relato do Cleber
- AI Trader mostrando 7 posições US30 com "10273 contratos", exposição US$30.814, termômetro 61,92%/5% "negociação bloqueada". Achava que as ordens nem existiam mais.
- Não consegue reconectar/operar na conta real.
- Dashboard idem (mesmas 7 posições).
- "Só devem existir as ordens abertas no MetaTrader agora. O delay está altíssimo."

## Achados (dado real, Supabase)
- `ai_trades`: 7 OPEN, todas US30, sessão `6dd86e32...` (STOPPED), com `broker_position_id` real.
- **Não foram abertas pela IA**: `ai_reasoning` = "Ordem aberta fora da plataforma (direto no terminal MetaTrader) -- sincronizada automaticamente pela reconciliação", entre 16:48 e 16:52 UTC. A trava de lado oposto do motor (`tools.ts` ~1723) já existe — não mexida. (Corrige o que eu disse antes na conversa, que a IA tinha aberto compra e venda juntas.)
- `live_account_state` (conta 87026945, InfinoxLimited-MT5Live), atualizado ~8s antes da consulta (16:59 UTC): **7 posições** (5 SELL: 4×0,05 + 1×0,10; 2 BUY: 0,10 + 0,20), saldo 54,76, equity 47,38, **`tradeAllowed: false`**.
- 1 linha em `broker_credentials` (conexão existe).
- Equity parado em 47,38 por >2 min com o preço do US30 mexendo → suspeita de retrato velho da MetaAPI (explicaria o delay "gordo"). Se o MT5 do Cleber mostrar menos posições, a MetaAPI está desatualizada.
- `tradeAllowed: false` → conexão com senha de investidor (só leitura) ou bloqueio da Infinox. Explica não conseguir operar. (Já registrado na sessão de transição de manhã.)

## Correções (só tela, `src/app/components/AITrader.tsx`, sem commit, não testado no navegador)
- Card de posição: "N contratos" (era o nocional em US$) → `lotes · $nocional`, lote = amount / (lotSize × entrada). Import de `getAssetBySymbol`.
- Termômetro de risco: com conta real conectada lê `liveAccountEquity` (perda aberta = (saldo − patrimônio)/saldo, ~13%) em vez do drawdown da sessão demo.
- Dashboard já estava certo (0,60 lote total, SEGURO, P&L −8,56) — nada mudado.
- `tsc`: 2 erros no arquivo, ambos pré-existentes em linhas não tocadas (import `/utils/supabase/info`, `MT5Adapter`).

Commit:
```bash
git add src/app/components/AITrader.tsx SESSAO_2026-12-02_AI_TRADER_ORDENS_US30_LOTE_E_TERMOMETRO.md && git commit -m "fix(ai-trader): lote real no card e termometro le a conta real quando LIVE" && git push origin dev
```

## Pendente
- Cleber informar quantas posições US30 aparecem no MT5 agora e se conectou com senha principal ou de investidor.
- Se divergir: forçar ressincronização da conta na MetaAPI (redeploy da conta `bb99f865...`) e conferir.
- Resolver `tradeAllowed: false` (senha master ou suporte Infinox).
- Origem das 7 ordens "fora da plataforma" não confirmada (Cleber manual no terminal? boleta?).

## Adendo (~14:46 BRT)
- Commit `5ea5b8776` no `origin/dev`; Cleber confirmou tela correta.
- Cleber fechou 6 das 7 posições US30 **manualmente no MT5** (confirmado por ele). Reconciliação baixou as 6 no banco sozinha; 1 segue aberta (banco e corretora batem).
- Conta real após os fechamentos: saldo US$1,50, patrimônio US$23,83 (era 54,76/47,38 às 13:57) → ~−US$53 realizado, manual (não da IA).
- `tradeAllowed` continua `false`.
- Recomendação: não religar a IA no real com esse saldo; precisa de aporte + liberar `tradeAllowed` antes. Origem das 7 ordens: manuais do Cleber.

## Adendo 2 — sincronia de fechamento (fecha cá, não fecha lá)
- Causa: o X de fechar do Dashboard (`MarketScoreBoard.tsx`) chamava `closeManualPosition`, que só remove da tela e nunca manda ordem à corretora. Toast dizia "Posição fechada"; a posição continuava no MT5 e a reconciliação a trazia de volta.
- Correção: o X agora usa `closeLiveManualPosition` quando há `brokerPositionId` (fail-closed: só baixa no banco depois da corretora confirmar; erro vira toast vermelho). Guarda em `closeManualPosition` (`useApexLogic.ts`): posição real nunca sai só da tela.
- A boleta do Gráfico (`OrderTicket.tsx`) já fazia certo.
- Sentido inverso (fecha lá, some cá) já funciona pela reconciliação — confirmado hoje com os 6 fechamentos manuais.
- Enquanto `tradeAllowed=false`, o fechamento pela plataforma vai FALHAR na corretora (agora com aviso claro, em vez de sumir da tela). Não testado no navegador.

## Fechamento da conversa
Sequência: (1) print do AI Trader bagunçado → diagnóstico das 7 posições US30 reais e `tradeAllowed=false`; (2) "dash idem" → Dashboard já certo; (3) correção de lote/termômetro no AI Trader, commit `5ea5b8776`, tela confirmada pelo Cleber; (4) Cleber fechou 6 posições no MT5 (manual, ~−US$53, saldo US$1,50); (5) sincronia de fechamento corrigida (X do Dashboard), commit pendente:
```bash
git add src/app/components/dashboard/MarketScoreBoard.tsx src/app/hooks/useApexLogic.ts SESSAO_2026-12-02_AI_TRADER_ORDENS_US30_LOTE_E_TERMOMETRO.md && git commit -m "fix(live): X do Dashboard fecha posicao real na corretora; posicao real nunca sai so da tela" && git push origin dev
```
Pendências: liberar `tradeAllowed` (senha principal ou suporte Infinox); aporte antes de religar a IA no real; testar o X do Dashboard numa posição real depois de liberar.
