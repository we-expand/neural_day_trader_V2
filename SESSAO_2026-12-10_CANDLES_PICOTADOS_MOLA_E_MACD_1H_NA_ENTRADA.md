# Sessão 10/12/2026: candles picotados, mola entre ticks e entrada com MACD do 1H

## O que o Cleber pediu
1. Candles do gráfico "picotados" (US30 15m).
2. Candle em formação "duro": quer movimento de mola, como nos concorrentes.
3. A IA não lê o estocástico: a decisão é no 1H (estocástico e MACD), o 5m só dá o instante e tem que permitir a entrada.
   Prova dele: as últimas operações tomaram stop.

## Candles picotados
- Causa: a klinecharts ignora `updateData` de vela mais antiga que a última. A vela que virava ficava congelada
  incompleta (02:45 na tela: volume 30, fecho 50.458; no banco: volume 863, fecho 50.525). O banco estava contínuo.
- Conserto: `src/app/components/chart/reconcileCandles.ts` (novo), usado no refresh do `ChartView.tsx`; se faltar
  vela no meio, recarrega preservando a posição.

## Mola
- Antes assentava em ~0,3 s e ficava parado até o próximo preço. Agora a rigidez se ajusta ao intervalo entre
  ticks (`candleSpring.ts`) e o fechamento desenhado nunca sai da faixa real. O candle fica uma fração atrás do cabeçalho.
- Concorrentes: uma busca, sem documentação oficial de TradingView/IQ Option; a técnica descrita é interpolar quadro a quadro.

## Entradas (sessão `ece88558`, demo, 3 vendas, 3 stops, −US$ 26,69)
| Entrada | O que ignorou | Resultado |
|---|---|---|
| BTCUSD 07:48 | 1H sobrevendido (16,5): só compra | −4,70 |
| SOLUSD 07:55 | 1H sobrevendido (9,6): só compra | −6,48 |
| US30 08:49 | 5m em 2,8: vendeu no fundo | −15,51 |

- BTC e SOL entraram antes da regra das zonas (08:39). A do US30 passou porque a trava via só a direção do 5m.
- US30: stop planejava ~US$ 7; o preço saltou às 10:30 e a saída foi a 50.662,70 (stop 50.493). Risco não resolvido.

## Regra no código (`timeframeDance.ts`, seção 0 do método)
1. 1H até 20 só compra, 80 para cima só venda; no meio, direção do estocástico do 1H.
2. MACD do 1H do mesmo lado.
3. 5m virado para o lado; não vende com 5m até 20, não compra de 80 para cima.

As três entradas acima agora são recusadas; o teste `scripts/test-timeframe-dance.ts` passa. Sem promessa de acerto.

## Estado
- Commit `31b524c3d` no `origin/dev` (feito pelo Cleber).
- Motor reiniciado às 10:33 sob o watchdog, demo. Nenhuma entrada ou veto observado depois do reinício.
- Falta conferir na tela os candles e a mola.
- Erro meu: disse que o commit estava pendente sem conferir o git.
