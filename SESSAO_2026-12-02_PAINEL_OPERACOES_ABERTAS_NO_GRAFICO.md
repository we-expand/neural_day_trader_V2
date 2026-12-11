# Sessão 2026-12-02 — Painel "ABERTAS" no Gráfico (total das operações abertas)

## Pedido do Cleber
"Construa um item para o gráfico que eu consiga ver o total das operações que
estão sendo feitas e que estão abertas no momento."

## O que foi feito
- **Componente novo:** `src/app/components/chart/OpenPositionsSummary.tsx`.
- **Encaixe:** `src/app/components/ChartView.tsx`: um import e o painel
  renderizado como irmão do container da klinecharts (`chartContainerRef`),
  nunca como filho. É o mesmo cuidado dos chips de indicador, para evitar o
  `NotFoundError: insertBefore`.
- **Posição:** canto superior esquerdo do gráfico, `z-[55]`, recolhível.

### Linha recolhida (sempre visível)
`ABERTAS` · quantidade · ▲compras · ▼vendas · lote total · P&L flutuante total
(verde/vermelho).

### Expandido (ao clicar)
- Tabela por ativo: Qtd, Lado (▲/▼), Lote, P&L, com linha de Total.
- Exposição nocional somada em US$.
- Clicar numa linha troca o gráfico para aquele ativo (`setSelectedAsset`).

## Fonte dos números (sem dado fabricado)
- **Lista de posições:** `activeOrders` do `useTradingContext()`, a mesma que
  desenha as linhas de posição no gráfico. Cobre todos os ativos, não só o
  símbolo exibido.
- **P&L:** `currentProfit`, já calculado em `useApexLogic.ts`. Não é
  recalculado no painel.
- **Lote:** `amount / (lotSize × preço de entrada)`, a mesma conta do card do
  AITrader (`AITrader.tsx` ~l.831). Usa `getAssetBySymbol`.
- **Nocional:** soma de `amount`.

## Verificação
- `tsc --noEmit`: nenhum erro novo. Os erros em `ChartView.tsx:8901`
  (`DrawingTool` vs `"presentation"`/`"eraser"`) já existiam antes.
- **Não testado na tela:** o dev local exige login. Pendente: conferência
  visual do Cleber no alias `dev` depois do deploy.

## Pendências
- Commit + push (comando abaixo, não rodado por Claude).
- Atenção: o `ChartView.tsx` já tinha alterações não commitadas anteriores, que
  vão juntas neste commit.

```bash
git add src/app/components/chart/OpenPositionsSummary.tsx src/app/components/ChartView.tsx SESSAO_2026-12-02_PAINEL_OPERACOES_ABERTAS_NO_GRAFICO.md && git commit -m "feat(grafico): painel com total das operacoes abertas (qtd, lado, lote, P&L) por ativo" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin dev
```
