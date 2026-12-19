# Fase 2: fim de semana e candle do dia anterior como referência da pernada

Escrito ANTES de rodar. Pedido do Cleber (19/12): (a) separar semana e fim de semana, porque há fins de
semana parados e fins de semana em que o ativo explode; (b) usar a máxima e a mínima do candle do dia
anterior como referência para o tamanho da pernada.

## Varredura de K (robustez, exploratória)
K = 1,5 / 2 / 3, mesmos modelos e critérios da fase 1. Não é critério de aprovação: serve só para saber se o
resultado da fase 1 depende da escolha de K. Qualquer K diferente de 2 que aparecer como "aprovado" fica como
pista para uma fase futura, nunca como promoção.

## Novas features (causais)
- Fim de semana: sábado ou domingo em UTC (cripto negocia 24/7; o que muda é o volume, não a abertura).
- Dia anterior: máxima e mínima do último dia UTC completo, antes do instante da previsão.
  - Amplitude do dia anterior em ATR (faixa terciles calculados sobre o pool).
  - Lado do pivô inicial em relação à média (máxima + mínima)/2 do dia anterior (acima ou abaixo).

## Modelos (K = 2)
- M3: pool filtrado pelo MESMO tipo de dia (semana ou fim de semana) e pelo MESMO terço de volatilidade de
  M1. Se houver menos de 30 pernadas, cai para M1.
- M4: pool filtrado pela MESMA faixa de amplitude do dia anterior (terço) e pelo MESMO lado em relação à
  média do dia anterior. Se houver menos de 30, cai para B0.

## Critério de sucesso (fase 2, pré-registrado)
Para M3 e M4, em cada um dos 4 casos (BTC/ETH x 1H/15m):
- melhora de perda no quantil 0,75 de pelo menos 5% frente ao B0;
- limite superior do IC 99,375% da diferença (M − B0) abaixo de zero (Bonferroni: 2 modelos x 4 casos, alfa
  bilateral 0,05 dividido por 8 testes = 0,00625 por lado; bootstrap com 5000 reamostragens);
- calibração do quantil 0,75 entre 0,70 e 0,80.

Aprovação só se o critério valer nos 4 casos para o mesmo modelo. Resultado parcial é registrado como "sinal
fraco, não promovido".

## Descritivo (não é critério)
Mediana e quantil 75 do tamanho da pernada (em ATR) separados por fim de semana e por amplitude do dia anterior.
