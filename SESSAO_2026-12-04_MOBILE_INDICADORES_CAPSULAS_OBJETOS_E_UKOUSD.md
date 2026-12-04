# Sessão 2026-12-04 (madrugada) — Mobile: indicadores, cápsulas de posição, página de Objetos + motivo da entrada UKOUSD

Tudo só frontend (Vercel), exceto a consulta do item 4. **Nada testado na tela** (dev local exige login) — conferir no celular pelo alias `dev`. Commits entregues ao Cleber, não rodados por mim.

## 1. Folha de Indicadores Técnicos no celular (nova)
Pedido: repaginar a página que abre ao tocar em **Indicadores** no menu do gráfico mobile, "padrão DDB/BBDO", criativo, limpo, seguindo as guias da plataforma; depois: "refinamento nos botões, tamanho, proporções" e "detalhes que enriqueçam".

- Arquivo novo `src/app/components/chart/mobile/MobileIndicatorSheet.tsx`; `ChartView.tsx` renderiza ele quando `isPhone`, desktop mantém o modal antigo.
- Folha inferior 90dvh, puxador, brilho radial, cantos 32px (mesma linguagem do `MobileChartMenu`).
- Cabeçalho com "N no gráfico · M disponíveis"; busca em cápsula 44px com limpar.
- Chips de família com rolagem horizontal, cor própria (Tendência azul, Momentum violeta, Volatilidade âmbar, Volume verde, S&R rosa) e contagem.
- Carrossel "No gráfico" com cartões dos ativos: mini traçado SVG por família, posição (sobre o preço/painel), "+ Outra", lixeira.
- Catálogo agrupado por família; selo "ATIVO"; tocar na linha expande descrição + seletor segmentado "Sobre o preço / Painel abaixo".
- Botões: alvo de toque 44px, círculo visível 36px com anel, ícones 16/18px.
- Comportamento idêntico ao modal (mesmas funções: `addMALineDirect`/`addGenericIndicatorInstance`, `toggleIndicator`, `changeIndicatorPlacement`).

## 2. Linhas de entrada/alvo/stop atrapalhando o gráfico no celular
Print do Cleber (UK100 1H): etiquetas longas cobrindo as velas. Solução "cápsula que espia":
- No celular a linha vira fio fino tracejado; a informação vai numa **cápsula curta encostada no eixo de preço** (`▲ −$1.14`, `🎯 +$2.82`, `⛔ −$4.02`), na cor da linha.
- **Tocar numa cápsula abre as etiquetas completas por 5 s** (preço, R:R, líquido, pts, ✕) e recolhem sozinhas.
- Implementação em `ChartView.tsx`: `positionLabelMode`/`peekPositionLabels`/`compactPositionLabel` no overlay `positionLabelLine`; tique `labelPeekTick` nas dependências do efeito das linhas; clique `figureKey === 'chip'` na entrada, stop e alvo. Arraste de stop/alvo intocado.
- `tsc`: 37 erros no ChartView antes e depois (pré-existentes), nenhum novo.
- Atenção: com entrada colada no preço atual, cápsulas podem encostar uma na outra.

## 3. Página de Objetos (menu do gráfico mobile)
Cleber mandou print de referência (tela de Objetos de app de trading) e pediu o mesmo conteúdo. `MobileChartMenu.tsx`:
- Cabeçalho: voltar redondo, "Objetos" centralizado, botão azul de lixeira (apagar todos; desabilitado sem objetos).
- "Bloquear tudo" / "Ocultar tudo" lado a lado (viram "Desbloquear"/"Mostrar tudo" em azul quando ligados).
- Grupo "Adicionar objeto" (abre barra de desenho) e "Adicionar texto" (ferramenta `text`).
- Atalhos: Fibonacci (`fib-extension`), horizontal, vertical, tendência, ângulo — via nova prop `onSelectTool` → `handleDrawingToolSelect`.
- Dica "Toque longo no objeto gráfico para editar ou apagá-lo."
- Lista sob o nome do ativo: ícone, "TF + tipo" (ex.: "M5 Extensão de Fibonacci"), tipo embaixo, lixeira individual (no lugar do ">" da referência, porque a edição segue pelo toque longo no gráfico). `DrawingItem` ganhou `type`/`kind`.

## 4. Motivo da entrada UKOUSD (consulta em `ai_trades`)
Aberta: **SHORT** 23:54 BRT de 03/12, entrada 94,263, stop 94,747, alvo 93,294 (R:R ~1:2). Motivo da IA: 1H em baixa (MACD 1H baixa, 4H neutro); tendência curta −0,58% e longa −3,63%; volume 1,71×; rompeu e fechou abaixo do suporte 94,723; Fibonacci 15m em expansão de baixa (rompeu 94,865, retestou e resistiu, alvo 61,8%); MACD vendedor expandindo; estocástico sobrevendido ignorado pela exceção de expansão.

Cuidado registrado: às 10:36 BRT de 03/12 a IA fez SHORT quase idêntico no UKOUSD e tomou **stop −US$9,04**; naquela o HMM marcava CHOQUE_DE_VOLATILIDADE ("direção não confiável" no próprio texto). Mesma tese duas vezes — a exceção do estocástico sobrevendido já custou uma vez.

## Commit pendente (Cleber)
```bash
git add src/app/components/chart/mobile/MobileIndicatorSheet.tsx src/app/components/chart/mobile/MobileChartMenu.tsx src/app/components/ChartView.tsx SESSAO_2026-12-04_MOBILE_INDICADORES_CAPSULAS_OBJETOS_E_UKOUSD.md
git commit -m "feat(mobile): folha de indicadores, cápsulas de posição e página de Objetos"
git push origin dev
```
