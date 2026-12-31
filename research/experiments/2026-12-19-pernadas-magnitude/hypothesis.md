# Pernadas: dá para prever o TAMANHO da próxima pernada (não a direção)?

Escrito ANTES de rodar. Pedido do Cleber (19/12): um módulo "matemático" que calcule quanto cada
pernada de alta e de baixa tende a andar, para a IA usar como referência de alvo. Não é previsão de
direção: direção já foi testada várias vezes no projeto e não tem vantagem.

## Por que tamanho pode ser diferente de direção
A volatilidade se agrupa no tempo (dias calmos seguem calmos, dias agitados seguem agitados). Se isso
for verdade, a pernada que começa agora tende a ter tamanho parecido com as pernadas recentes na mesma
escala de volatilidade. Isso é uma hipótese a medir, não um fato.

## Definição de pernada (causal, sem look-ahead)
- Pivôs por ZigZag com reversão de K x ATR14 (K = 2). Um pivô só é confirmado quando o preço
  devolve K x ATR14 do extremo. Isso significa que o pivô é conhecido depois de acontecer, do
  mesmo jeito que a IA veria em tempo real.
- Pernada i = do pivô i-1 ao pivô i confirmado. Tamanho medido em ATR14 calculado no instante
  em que a pernada começa (pivô i-1 confirmado). Assim o tamanho alvo é conhecido só com dado
  passado para as features, e o alvo (tamanho da pernada) só é conhecido depois.
- Alvo da previsão: tamanho da pernada i, em ATR, previsto no instante em que o pivô i-1 é confirmado.

## Features (todas causais, calculadas até o instante da previsão)
- Regime de volatilidade: ATR14 atual dividido pela mediana do ATR14 dos últimos 500 candles.
- Tamanho das últimas 3 pernadas (em ATR).
- Direção da pernada (alta ou baixa).
- Hora UTC do pivô.

## Modelos comparados (walk-forward: cada previsão usa só o que já aconteceu)
- B0 (baseline ingênuo): quantil empírico de TODAS as pernadas passadas, sem condicionar em nada.
- M1 (condicional): quantil empírico só das pernadas passadas no MESMO terço de regime de volatilidade
  do instante atual (terços calculados com dado passado). Mínimo de 30 pernadas no grupo; senão cai no B0.
- M2 (condicional em duas dimensões): mesmo que M1, mais a direção da pernada.

## Métrica
- Perda de quantil (pinball) nos quantis q = 0,50 e q = 0,75, fora da amostra (todas as previsões
  feitas depois dos primeiros 50% do histórico).
- Calibração: a fração de pernadas que fica abaixo do quantil 0,75 previsto deve ficar perto de 75%.
- Intervalo de confiança 95% da diferença de perda entre o modelo e o B0, por bootstrap sobre as
  pernadas (reamostragem por blocos de 50 pernadas, para respeitar dependência no tempo).

## Dados
- Binance (spot, dado público, sem chave). BTCUSDT e ETHUSDT.
- 1H: últimos ~2 anos. 15m: últimos ~1 ano. Salvos em `data/` (sem credenciais).

## Critério de sucesso (decidido antes de rodar)
APROVADO só se, em TODOS os 4 casos (BTC/ETH x 1H/15m), M1 reduzir a perda de quantil 0,75 em pelo menos
5% frente ao B0 E o IC 95% da diferença ficar inteiramente abaixo de zero, com calibração do q75 entre
70% e 80%. Como são 4 casos, o IC usa Bonferroni (alfa 0,0125 por lado).

REJEITADO se qualquer caso falhar. Resultado parcial (só em um ativo ou só em um tempo gráfico) é
registrado como "sinal fraco, não promovido".

## O que NÃO é testado aqui
- Fibonacci como preditor. Os degraus 61,8/100/161,8% entram só como análise descritiva (razão entre
  pernadas consecutivas), sem alegar vantagem. Teste próprio fica para depois, se a fase 1 passar.
- Lucro. Medir tamanho de pernada não diz se a IA ganha dinheiro com o alvo. Isso é fase 2.
- Custos de execução. Não entram nesta fase.
