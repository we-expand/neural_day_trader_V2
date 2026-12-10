# 10/12/2026: boleta, candle, preço do botão e "1H manda o lado"

## Pedidos do Cleber
1. O painel "ABERTAS" não pode flutuar sobre o gráfico; ficar na boleta, cada informação uma vez só.
2. O conteúdo deve preencher o box até a borda.
3. O candle deve se formar como mola, vivo e fiel ao preço, sem "soquinhos".
4. Vídeo: venda de SOLUSD mostrando prejuízo com o preço em cima da entrada.
5. O 1H manda o lado: sobrevendido é só compra; o 5m dá o instante.

## O que foi feito
| Commit | Mudança |
|---|---|
| `af4d1be86` | Total das posições dentro da boleta; aparece só com 2+ posições ou posição em outro ativo. Avisos "posição aberta em X" removidos. |
| `88892cf83` | Candle com mola criticamente amortecida (`chart/candleSpring.ts`), sem passar do preço real; rótulo da posição do motor mostra "fecha a X"; linha de totais preenche o box. |
| `fcbefacf6` | Botão de venda mostra o bid, de compra o ask (só com cotação real da corretora). |
| `4d7bee810` | Ordem manual DEMO abre no preço do botão e fecha no lado oposto, sem cobrar o spread duas vezes (marca `indicators_snapshot.filledAtQuote`); 1H manda o lado nas zonas. |

## Prejuízo da SOLUSD (não era erro de conta)
Spread mediano medido na corretora: ~0,87% (BTCUSD ~0,027%). A venda fecha comprando no ask (~59,89), e o
gráfico desenha o bid (59,36). Em US$ 475 são ~US$ 4. A SOLUSD precisa cair quase 1% só para empatar.

## Regra de entrada da IA (substitui a de `85266cbd4`)
- 1H com %K até 20: só compra. %K de 80 para cima: só venda. Vale também para reforço.
- Entre 20 e 80: vale a direção do estocástico do 1H.
- 5m na direção do lado: instante da entrada.
- 4H e MACD seguem como contexto.

Código em `llm-active-brain/src/timeframeDance.ts`, texto na seção 0 do `METODO_OPERACIONAL.md`, teste
`scripts/test-timeframe-dance.ts` passando. Motor reiniciado às 08:39 em DEMO.

## Incidente
Um `git stash pop` indevido aplicou um stash antigo (29/07) e trocou o `vercel.json` para a página de
manutenção. Restaurado antes de qualquer commit. O stash continua guardado. Sobraram arquivos antigos em
`dist/assets/` sem rastreio, inofensivos.

## Em aberto
- Nada conferido na tela (o gráfico exige login), incluindo mola, boleta e preço do botão.
- Venda de BTCUSD de 07:48 ainda aberta quando o motor foi reiniciado; a regra nova não a fecha.
- Nenhuma entrada observada sob a regra nova no momento do registro.
- Ordens pendentes (Limit/Stop) continuam preenchendo no preço do gráfico.
- A boleta recolhida ainda repete o nome do ativo e o selo DEMO (proposto, sem resposta).
- O cálculo de custo no motor mudou (`neuralBridge.ts`) e já está carregado pelo reinício.
