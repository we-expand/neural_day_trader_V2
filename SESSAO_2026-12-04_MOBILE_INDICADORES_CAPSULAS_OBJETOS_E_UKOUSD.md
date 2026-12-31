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

---

## 5. Linha de entrada (compra/venda)
- Primeiro pedido: cinza claro (`#cbd5e1`). Depois: "bem mais escura, delicada, pontilhada com pontilhados mais largos" → agora `#475569`, 1px, tracejado `[6,5]` (stop/alvo seguem com tracejado curto `[2,4]` no celular). Etiqueta continua verde (compra) / vermelha (venda); a cápsula do celular pega a cor da etiqueta. Interpretei "linha de preço" como a linha da ENTRADA — se era a linha laranja do preço atual, ajustar.

## 6. UKOUSD — a IA vê o degrau de Fibonacci? (investigação)
- Motor entregava só o PRÓXIMO degrau do corredor de 15m (61,8% em 92,92, ~1,3% abaixo); não havia aviso de "preço em cima de degrau".
- A IA percebeu exaustão pelo estocástico (5m 17,96 / 1H 6,52 sobrevendidos) e tentou fechar a venda no zero a zero — bloqueada pela suspensão de fechamento discricionário (conselho, 11/09).
- Comprar no degrau não existia: contra a 1H só REVERSAO com padrão de candle; o método tratava degrau como alvo da venda.
- Lembrete: backtest de 14-15/10 = Fibonacci sem vantagem sobre o acaso.

## 7. Opção A implementada (aprovada pelo Cleber) + "pode romper" + "lupa no micro"
- `fibLive.ts`: `getFibStepHit` (preço a ≤ `MT5_FIB_STEP_ZONE_PCT`=0,15% de qualquer degrau 61,8/100/161,8% do 15m ou 1H em expansão) → campo `fibonacci.degrauAtingido` na cotação; `getMicroTrend` (lupa do 1m: estrutura das últimas 20 velas, inclinação da EMA9, fechamentos acima dela) → `degrauAtingido.lupa` com sinal MICRO_VIRANDO / A FAVOR DA PERNA / LATERAL.
- Regra (`agent.ts`): no degrau, decidir pela VELA FECHADA + lupa. (a) SEGURA E VIRA (padrão de reversão, micro virando): realiza a posição a favor e pode entrar do outro lado mesmo contra a 1H com `setupType="REVERSAO"` + padrão. (b) ROMPE (vela fecha além, micro a favor): segura, alvo vai pro degrau seguinte. Só encostando / micro lateral: não abre nada.
- `tools.ts`: única exceção à suspensão do fechamento discricionário — posição do lado da perna com degrau atingido (log `[FIB-DEGRAU]`). O código não confere o padrão de candle antes de liberar o fechamento (decisão fica com a IA).
- Limiares (0,15%, 10×10 velas, 0,01%) são julgamento, sem validação.
- `tsc` limpo, `npm run validate` ok. **Motor reiniciado ~01:00 BRT de 04/12 com autorização do Cleber** (1 processo, sessão `6dd86e32…`).

## 8. Barra lateral de desenho e espaço vazio no eixo (celular)
- Barra lateral escondida sempre no celular; Objetos → "Adicionar objeto" virou subpágina em grupos (Linhas, Canais, Fibonacci, Formas, Medição), no formato dos prints de referência. Ficaram de fora ferramentas que não desenham de verdade (Elliott, linhas de ciclo, canal de desvio padrão).
- Espaço morto à direita: `setOffsetRightDistance(14)` no celular (era ~80px) e eixo Y 85→58px no celular.

## Commits pendentes (Cleber)
```bash
git add src/app/components/ChartView.tsx src/app/components/chart/mobile/MobileChartMenu.tsx src/app/components/chart/mobile/MobileIndicatorSheet.tsx llm-active-brain/src/fibLive.ts llm-active-brain/src/tools.ts llm-active-brain/src/agent.ts SESSAO_2026-12-04_MOBILE_INDICADORES_CAPSULAS_OBJETOS_E_UKOUSD.md CLAUDE.md
git commit -m "feat: mobile (objetos, eixo, linha de entrada) + degrau de Fibonacci com lupa no 1m"
git push origin dev
```
