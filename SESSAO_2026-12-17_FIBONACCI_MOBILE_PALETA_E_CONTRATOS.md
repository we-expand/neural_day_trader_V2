# Sessão 2026-12-17 — Fibonacci no mobile, paleta dos indicadores e número de contratos

Status: **nada corrigido e nada commitado.** Tudo abaixo é diagnóstico e pendência.

## 1. Bug: Fibonacci no mobile — pontos não manipuláveis depois de fechado

Relato do Cleber: no celular, ao criar um Fibonacci (dois pontos), depois não consegue manipular os pontos; há um "bug visível". Ainda sem sintoma exato.

Achados no código (sem reprodução):

- Toque em desenho já fechado passa pelo `touchStartEvent` da klinecharts 9.8.10, que despacha para `mouseDownEvent` das figuras (`node_modules/klinecharts/dist/index.esm.js`, ~linhas 12702 e 8530-8560). Em teoria o arraste de ponto funciona.
- `src/app/components/chart/mobile/useTouchAxes.ts` intercepta o toque em fase de captura. Quando o eixo de preço foi esticado manualmente (`getAutoCalcTickFlag()` falso), um toque dentro do corpo do gráfico vira gesto `pan` que move a escala **sem** `stopPropagation`. A klinecharts também move o ponto, então o gráfico inteiro se mexe junto. Defeito real, mas pode não ser o sintoma relatado.
- A seleção do desenho (`buildDrawingOnClickHandler`, [ChartView.tsx:4313](../src/app/components/ChartView.tsx:4313)) usa `overrideOverlay` para destacar a linha (+2 de espessura). Não foi verificado se isso interfere no arraste.
- O toque simples no corpo do gráfico abre o menu mobile (handler em [ChartView.tsx:3151](../src/app/components/ChartView.tsx:3151)), exceto quando seleciona desenho. Pode competir com o arraste.

Não reproduzido: a aplicação exige login para mostrar o gráfico e eu não tenho acesso à conta.

Perguntas pendentes ao Cleber: o que exatamente acontece ao arrastar o ponto fixado (nada, o gráfico rola, o menu abre, o ponto pula, o desenho some)? Ele tinha esticado a escala de preço antes?

## 2. Paleta de cor dos indicadores

- Editor de médias (`ChartView.tsx`, ~linha 9503): um `<input type="color">` nativo por linha. Sem paleta de swatches na UI.
- `MA_LINE_COLOR_PALETTE` ([ChartView.tsx:3343](../src/app/components/ChartView.tsx:3343)): 8 cores fixas, usadas só como padrão para linhas novas.
- Paleta de desenhos existe em `chart/DrawingContextToolbar.tsx:394`.
- Pedido do Cleber: "existe uma paleta de cor mais personalizável e mais ampla dentro da configuração dos indicadores". Ambíguo: não ficou claro se é para usar uma paleta já existente ou criar uma nova. Pendente de definição (quantas cores, hex livre ou não).

## 3. Número de contratos que a pessoa está posicionando

Pedido: "Tem que indicar o número de contratos que a pessoa está posicionando." Ainda não está claro em qual tela (gráfico mobile, linha de posição, boleta, Dashboard). Pendente de definição.

## 4. Arquivo anexado pelo Cleber

Caminho informado: `/Users/clebercouto/Library/Application Support/Google/DriveFS/114749877112368941246/.tmp.driveupload/1/724076`. **Não existe mais**: a pasta `.tmp.driveupload/1` está vazia (modificada às 20:49). Não foi possível ler. Pedir novo envio ou o conteúdo colado no chat.

## Próximos passos

1. Cleber responder sobre o sintoma exato do Fibonacci (e se o gráfico rola junto).
2. Definir a paleta dos indicadores (fonte e tamanho).
3. Definir em qual tela aparece o número de contratos.
4. Reenviar o arquivo mencionado.
5. Depois: corrigir o `pan` do `useTouchAxes` (stopPropagation quando há ponto de desenho sob o dedo) e testar no celular pelo alias `dev`.

## 5. Número de contratos no gráfico mobile — FEITO (não commitado, não testado na tela)

Resposta do Cleber: "Gráfico mobile".

Achados:

- `order.amount` (`TradeVisual`, `src/app/types/tradingState.ts`) é a **exposição em USD**, não o lote. Vem de `ai_trades.quantity` (`neuralBridge.ts:128`). Não existe coluna de lote/contratos gravada no banco.
- Convenção do próprio código (`openManualPosition`, `useApexLogic.ts`): `amountUsd = volume × lotSize × preço` para pares normais, e `volume × lotSize` para pares com base USD (USDJPY, USDCNH...). Portanto contratos = `amount / (preço × lotSize)` (ou `amount / lotSize` para base USD).

Mudanças em `src/app/components/ChartView.tsx`:

- Import de `getAssetBySymbol` (`@/app/config/assetDatabase.ts`).
- Nova `formatPositionContracts(symbol, amountUsd, price)`: devolve ex. `0,02 ct`, ou `null` se o ativo não for conhecido (nunca inventa número).
- Texto da linha de entrada: `▲ COMPRA 0,02 ct <preço> · …` (ou `▼ VENDA`).
- `compactPositionLabel` (cápsula do celular, que é o padrão): `▲ 0,02 ct +$1,20`.

Verificação: `tsc --noEmit` sem erro nas linhas editadas (o projeto tem erros pré-existentes em outras partes de `ChartView.tsx`, como `Stocks US` e tipos de ferramenta). Não testado na tela, porque o gráfico exige login.

Ressalvas:

- Para ativos cotados em moeda estrangeira (JPN225, AUS200, HKG33, CHINA50), o `amount` foi convertido para USD com câmbio fixo, então o número de contratos pode diferir do lote real da corretora. Confirmar com uma posição real.
- Não há contagem própria do lote vindo do MT5. Se o Cleber quiser o lote exato da corretora, é preciso gravar o `volume` no banco.

## 6. Pendências em aberto (Fibonacci e clique)

- **Toque direto nas guias (escolhido pelo Cleber):** tocar numa guia do Fibonacci deve selecionar o desenho na hora e mostrar uma barra flutuante com "Apagar" e "Fechar", sem abrir o menu de contexto. Ainda não implementado. Os pontos de ancoragem continuam sendo arrastáveis pela própria klinecharts.
- **Fecha o objeto ao clicar de novo (relato do Cleber, desktop e celular):** depois de terminar o objeto, o botão direito ou um novo toque o fecha. Causa ainda não identificada. Candidatos a verificar: (a) a ferramenta de desenho continua ativa e o próximo clique inicia outro ponto, ou o objeto é concluído pelo clique seguinte; (b) o `progressInstance` da klinecharts continua apontando para o desenho concluído; (c) o clique direito cai no handler de cancelamento de ordem pendente (`onRightClick`, ChartView ~6155), que só vale para ordens pendentes. Pergunta enviada ao Cleber: o objeto some, só perde a seleção, ou a ferramenta continua ativa e o toque seguinte começa outro desenho?
