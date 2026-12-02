# Sessão 2026-12-02 — Modo DEMO mostrava posições e dados da conta REAL

## Pedido do Cleber
1. "Saí do modo dinheiro real, fui para o modo demo. Quando cheguei no modo demo, todas as posições do modo real estão abertas no modo demo. Isso não pode acontecer."
2. "Todos os dados que estão do modo real estão aparecendo no modo demo, no dashboard, etc. Também não pode acontecer."

## Causa
- O motor (`llm-active-brain`, commit `45b2cf84f`) grava as posições reais adotadas na **mesma sessão** de `ai_trades` usada pelo DEMO.
- Na tela (`useApexLogic.ts`), o filtro só existia para o LIVE (`!isLiveConnected || is_live_execution === true`). Em DEMO a tela mostrava **tudo**, inclusive o que era real.
- O saldo do DEMO (`getSessionRealizedPnl` e o poll de saldo) somava o `net_pnl` das operações reais.
- As posições importadas do MetaTrader (`mt5-<id>`) ficavam em `activeOrders` depois de desconectar, porque ninguém as removia.

## Correção (só na tela, sem mexer no motor nem no banco)
- `src/app/hooks/useApexLogic.ts`
  - Regra nova `isRealTrade(t)`: uma operação conta como real se `is_live_execution === true` OU se tem `broker_position_id`.
  - Posições abertas, histórico (no reconcile e na carga da página): em LIVE mostra só as reais, em DEMO nunca mostra nenhuma real.
  - O saldo do DEMO no poll deixa de somar operações reais.
  - Na passagem conectado → desconectado: remove as posições `mt5-*` e as reais, limpa a curva e o histórico, e recarrega a página.
- `src/app/services/AITradingPersistenceService.ts`: `getSessionRealizedPnl` ignora as operações reais.
- `src/app/contexts/TradingContext.tsx`: `disconnectLive` recarrega a página 0,8s depois de desconectar, para o DEMO voltar limpo na hora.

## Verificação
- `npm run validate`: passou.
- Checagem de tipos (`tsc`): 2 erros, os mesmos que já existiam antes da mudança (`AIRecoveryChallenge.tsx` e `TradingContext.tsx`), então não são novos.
- **Não testado na tela.** Para testar depois do deploy: conectar a conta real, desconectar e conferir que o DEMO aparece sem nenhuma posição, histórico ou saldo real.

## Atenção
- Desconectar a conta **não fecha** a posição real na corretora: ela continua aberta no MetaTrader, só deixa de aparecer no DEMO.

## Commit (pendente, o Cleber roda)
```bash
git add src/app/hooks/useApexLogic.ts src/app/services/AITradingPersistenceService.ts src/app/contexts/TradingContext.tsx SESSAO_2026-12-02_DEMO_MOSTRAVA_DADOS_DA_CONTA_REAL.md && git commit -m "fix(demo): modo demo nunca mostra posicoes, historico ou saldo da conta real; desconectar recarrega o demo limpo" && git push origin dev
```
