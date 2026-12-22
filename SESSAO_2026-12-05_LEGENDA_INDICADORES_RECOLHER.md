# Sessão 2026-12-05 — Recolher/expandir a legenda dos indicadores do gráfico

## Pedido do Cleber
Print do gráfico mobile (BTCUSD 1H) com a legenda no topo (EMA(20), SMA(20), SMA(30), MA(20), MACD, STOCH LENTO).
O usuário precisa poder recolher ou expandir essa legenda com uma setinha. Vale também para o desktop.

## Investigação
- A legenda é a tooltip nativa da klinecharts (v9.8.10) com ícones ⚙ e ✕ (`INDICATOR_SETTINGS_ICON` / `INDICATOR_CLOSE_ICON`), em `src/app/components/ChartView.tsx`.
- Estilo global em `indicator.tooltip` (icons, text). `showRule` aceita `'always' | 'follow_cross' | 'none'`.
- Mobile e desktop usam o mesmo `ChartView`, então uma mudança só cobre os dois.

## O que foi feito (só `ChartView.tsx`)
1. Estado `indicatorLegendCollapsed`, persistido em `localStorage` (`neural_chart_indicator_legend_collapsed`) + ref para o init do chart.
2. Efeito que aplica `chart.setStyles({ indicator: { tooltip: { showRule: 'none' | 'always' } } })`.
3. `showRule` também no estilo inicial do chart (sobrevive a troca de símbolo/timeframe).
4. Botão com seta (ChevronUp = recolher, ChevronDown = mostrar) no canto superior esquerdo, **irmão** do container da klinecharts (nunca filho, por causa do bug `insertBefore`).
5. `text.marginLeft: 24` na legenda para não ficar sob a seta.

## Limites / pendências
- Uma seta recolhe TODAS as legendas (preço e sub-painéis MACD/Estocástico). Não é por indicador.
- Linhas dos indicadores continuam desenhadas; só a legenda some.
- Type-check sem erro novo nas linhas editadas. **Não testado na tela** (dev local exige login).
- Commit pendente (Cleber roda):
```bash
git add src/app/components/ChartView.tsx SESSAO_2026-12-05_LEGENDA_INDICADORES_RECOLHER.md && git commit -m "feat(grafico): seta para recolher/expandir a legenda dos indicadores (mobile e desktop)" && git push origin dev
```
