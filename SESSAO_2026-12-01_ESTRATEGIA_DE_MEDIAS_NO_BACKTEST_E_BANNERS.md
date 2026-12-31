# Sessão 01/12/2026 — Estratégia de médias no backtest e remoção de banners

Registro resumido da conversa (não é transcrição literal).

## O que foi pedido
1. Montar no Strategy Builder uma estratégia de cruzamento de médias (EMA 10, SMA 30, SMA 200) para backtest no Gráfico. Não conseguia configurar nem salvar.
2. Retirar os banners (o "INP Issue" e os demais).
3. No meio do caminho: "isso tem que ser definido dentro das configurações, senão fica solto" — referia-se a Compra / Venda / Ambos.

## Causas encontradas
- Não salvava porque a direção (Compra/Venda) não tinha sido escolhida; o seletor ficava solto no topo da aba Entrada.
- Os 6 blocos montados comparavam todas as médias com a de período 21.
- Três cruzamentos na entrada exigiriam todos no mesmo candle.
- Stop/Take diziam "%", mas o backtest lia como pontos.
- "Acima"/"Abaixo" só comparavam com número fixo, não com outra média.
- "INP Issue" é a Vercel Toolbar, não código do app.

## O que mudou
- Direção Compra / Venda / **Ambos** na aba **Configurações** (antiga "Risco"). "Ambos" espelha as condições para a venda e exige comparação entre indicadores.
- "Acima"/"Abaixo" aceitam outra média em "Comparar com".
- Stop/Take do builder passam a ser percentuais (`stopLossMode`/`takeProfitMode = 'PERCENT'`).
- Removido o banner de notícia de alto impacto (`App.tsx`).
- Vercel Toolbar escondida por CSS em `index.html`.

## Como montar a estratégia
| Aba | Bloco | Período | Operador | Comparar com | Período |
|---|---|---|---|---|---|
| Entrada | EMA | 10 | Cruza Acima | SMA | 30 |
| Saída | EMA | 10 | Cruza Abaixo | SMA | 30 |
| Filtros | SMA | 30 | Acima | SMA | 200 |

Configurações: **Ambos**. Na tela do backtest, direção também "Ambos". Os 200 como filtro de tendência é interpretação minha da ideia, não confirmada.

## Estado
- Commits `cdb82ccfe` (backtest) e `1c781f6ee` (barra da Vercel), feitos pelo Cleber.
- `npm run validate` e build passaram antes do primeiro commit; teste com dados artificiais gerou compras e vendas.
- **Não verificado na tela:** salvamento da estratégia, resultado do backtest e sumiço da barra da Vercel. Push/deploy não conferidos.

## Limites conhecidos
- O backtest da tela não desconta custo (resultado bruto).
- O filtro "Horários de Operação" é ignorado.
- O motor ao vivo antigo não faz o espelho de "Ambos".
- Se a barra da Vercel continuar: Vercel → Settings → General → Vercel Toolbar → desativar em Preview.
