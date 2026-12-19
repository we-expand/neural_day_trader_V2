# Sessão 2026-12-04 — Mobile: Salvar gráfico no servidor + Fibonacci travando no toque

## Pedidos do Cleber (em ordem)
1. "Precisamos ter um ícone para salvar o que foi configurado no gráfico do mobile (indicadores, objetos etc.). Tudo tem que ficar salvo no servidor. A pessoa sai do app e, quando voltar, tem que estar lá."
2. (no meio) Expansão de Fibonacci no mobile: traça a linha de baixo, depois a de cima; ao tocar na bolinha de cima e arrastar, ela não vai para a direita — trava e não deixa terminar.
3. (no meio) "Vamos precisar da barra direita, pelo menos alguns itens para salvar ou deletar indicador, objeto etc."
4. Decisão: **Fibonacci primeiro**, depois a barra lateral.

## 1. Botão Salvar (feito, não testado na tela — dev local pede login)
- Menu ⋯ do gráfico no celular: botão azul **Salvar** ao lado do X (mostra "Salvo"/"Falhou").
- Grava no Supabase, tabela já existente `chart_favorite_setup` (coluna `config` jsonb) — **sem migration**: indicadores + parâmetros, timeframe, grade, S/R e **objetos desenhados por ativo** (`drawingsBySymbol`).
- Ao reabrir o app: setup aplicado sozinho; desenhos do ativo recriados (uma vez por ativo por montagem). Se o Supabase responder depois do gráfico carregar (aparelho novo), aplica na chegada.
- "Salvar como favorita" do desktop preserva os desenhos já salvos.
- Arquivos: `src/app/hooks/useFavoriteChartSetup.ts` (save agora async → bool, campo `drawingsBySymbol`), `src/app/components/chart/mobile/MobileChartMenu.tsx` (botão, prop `onSaveLayout`), `src/app/components/ChartView.tsx` (`handleSaveLayoutToServer`, semeadura dos desenhos do servidor, efeito de chegada tardia).
- tsc: nenhum erro novo nos arquivos.

Commit:
```bash
git add src/app/hooks/useFavoriteChartSetup.ts src/app/components/chart/mobile/MobileChartMenu.tsx src/app/components/ChartView.tsx && git commit -m "feat(mobile): botão Salvar grava indicadores, objetos e ajustes do gráfico no servidor" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin dev
```

## 2. Fibonacci travando no toque (feito, não testado num celular real)
- Causa: klinecharts 9.8.10 só move o ponto pendente de um desenho em construção com MOUSE (`mouseMoveEvent` → `eventMoveForDrawing`). No toque, arrastar caía em rolagem do gráfico; a bolinha ficava presa.
- Correção em `src/app/components/chart/mobile/useTouchAxes.ts`: com desenho em andamento (≥1 ponto), o arraste move o ponto pendente com o dedo (sem rolar o gráfico); ao soltar, fixa o ponto (`nextStep`, e conclui com `progressInstanceComplete` + `onDrawEnd` se acabou). Toque simples segue igual. Vale para todas as ferramentas. Usa API interna da lib (versão fixada).
- Teste sugerido: expansão — marcar os 2 pontos de baixo, arrastar a bolinha de cima para a direita e soltar.

Commit:
```bash
git add src/app/components/chart/mobile/useTouchAxes.ts && git commit -m "fix(mobile): arrastar o dedo move o ponto pendente do desenho (Fibonacci) em vez de rolar o gráfico" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin dev
```

## 3. Pendente
- Barra lateral direita enxuta no celular: Salvar, Indicadores, Objetos, Apagar o selecionado, Lápis (abre ferramentas). Não iniciada — aguardando OK.
- Confirmar no celular os itens 1 e 2.
