# Sessão 2026-12-05 — Mobile: salvamento automático do gráfico no servidor

## Pedido do Cleber
"Precisamos arrumar uma forma de poder salvar toda a configuração que foi feita pelo usuário no mobile. Ele precisa fazer as inserções de indicadores, de objetos, enfim, tudo que ele quiser salvar, e quando ele puder retornar, encontrar isso salvo aqui no mobile."

## Ponto de partida
Já existia (sessão de 04/12, [SESSAO_2026-12-04_MOBILE_SALVAR_GRAFICO_E_FIBONACCI_TOQUE.md](SESSAO_2026-12-04_MOBILE_SALVAR_GRAFICO_E_FIBONACCI_TOQUE.md)) um botão **Salvar** manual no menu ⋯ do celular, gravando em `chart_favorite_setup` (indicadores, parâmetros, timeframe, grade, S/R e desenhos por ativo em `drawingsBySymbol`) e restaurando ao reabrir. Ainda não commitado. Faltava: o usuário depender de lembrar de apertar.

## O que foi feito
- **Salvamento automático no celular** (`ChartView.tsx`, telas < 768 px):
  - a cada 4 s compara uma assinatura (ativo, timeframe, indicadores + parâmetros/posição/MAs, grade, S/R, desenhos com pontos/estilo/trava/visibilidade) com a última salva; mudou → grava no servidor (reusa `handleSaveLayoutToServer`);
  - grava também ao sair do app (`visibilitychange` hidden e `pagehide`);
  - 1ª leitura vira linha de base (não grava sem mudança); troca de ativo zera a linha de base.
- **Proteção contra apagar o servidor**: `useFavoriteChartSetup.ts` ganhou `remoteLoaded` (true só depois da leitura do Supabase sem erro). O automático só começa com `remoteLoaded` + gráfico já restaurado (`initialRestoreDoneRef`).
- Botão **Salvar** manual mantido.

## Limites / não testado
- Não testado na tela (dev local pede login). Teste: colocar indicador + Fibonacci, esperar ~5 s, fechar e reabrir o app.
- Mudança feita menos de 4 s antes de trocar de ativo pode não ser salva.
- Desktop continua como antes (só "Salvar como favorita").
- `tsc`: nenhum erro novo nos trechos alterados (erros do `ChartView.tsx` são pré-existentes).

## Commit (inclui o botão Salvar de 04/12)
```bash
git add src/app/hooks/useFavoriteChartSetup.ts src/app/components/chart/mobile/MobileChartMenu.tsx src/app/components/ChartView.tsx SESSAO_2026-12-05_MOBILE_SALVAMENTO_AUTOMATICO_DO_GRAFICO.md && git commit -m "feat(mobile): gráfico salva sozinho no servidor (indicadores, ajustes e objetos por ativo) + botão Salvar" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin dev
```
