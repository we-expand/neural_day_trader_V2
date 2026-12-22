# Veredito: pernadas (tamanho) — fase 1

**Resultado: REJEITADO para promoção. Nenhum dos 4 casos atende o critério decidido antes de rodar.**
Hipótese e critério em [hypothesis.md](hypothesis.md). Saída bruta em [results.json](results.json).
Código: [dl.mjs](dl.mjs) (candles públicos Binance), [analise.mjs](analise.mjs) (ZigZag causal + walk-forward).

## Números (fora da amostra, previsões a partir de 50% do histórico)

| Caso | Pernadas | Avaliações | Perda q75 B0 | Perda q75 M1 | Melhora M1 | IC 98,75% sup. (M1−B0) | Calibração q75 M1 |
|---|---|---|---|---|---|---|---|
| BTC 1H  | 1429 | 723  | 1,0671 | 1,0608 | 0,59% | +2,0e-3 | 0,725 |
| ETH 1H  | 1413 | 738  | 1,0941 | 1,0874 | 0,61% | +2,1e-4 | 0,728 |
| BTC 15m | 3134 | 1627 | 1,0535 | 1,0513 | 0,21% | +4,5e-3 | 0,741 |
| ETH 15m | 3068 | 1549 | 1,0726 | 1,0698 | 0,26% | +2,7e-3 | 0,739 |

Critério: melhora ≥ 5%, IC superior < 0 e calibração entre 0,70 e 0,80, nos 4 casos. Resultado: **0 de 4**.
A melhora máxima observada foi 0,9% (ETH 1H, modelo M2), e mesmo assim o IC não fica abaixo de zero.

## O que os números dizem

1. **Em unidades de ATR, a pernada é estável.** A mediana fica em ~4 ATR e o quantil 75 em ~5,6–5,8 ATR,
   nos 4 casos. A calibração do B0 (que ignora o estado do mercado) já é ~0,73–0,74, perto do ideal de 0,75.
   Ou seja: normalizando pelo ATR, o regime de volatilidade já está quase todo descontado.
2. **Condicionar pelo regime de volatilidade não acrescenta previsão útil** (M1 é no máximo 0,6% melhor
   que a distribuição incondicional). Condicionar também pela direção (M2) não mudou o quadro.
3. **Os fallbacks não atrapalharam**: em nenhuma avaliação o grupo condicional ficou abaixo de 30 pernadas.

## Limites desta fase (o que NÃO foi testado)

- **K = 2 fixo** (pré-registrado). Não há varredura de K; a definição de pernada pode mudar o resultado.
- **Hora UTC foi calculada, mas não entrou em nenhum modelo.** Não está testada, e não dá para dizer que
  não ajuda.
- **Só dois ativos (cripto) e 1–2 anos.** Índices e forex, que a IA opera de verdade, não entraram.
- **Fibonacci só descritivo.** As razões entre pernadas consecutivas perto de 0,618 / 1 / 1,618 ficam entre
  3,6% e 8%, sem comparação com nenhum nulo. Não é evidência de nada.
- **Lucro não foi medido.** Saber o tamanho da pernada não diz se o alvo é alcançado antes do stop.

## Decisão

- Não entra no motor. Nada de "pernada esperada" no `get_mt5_quote` com base nesta fase.
- O cálculo da pernada (ZigZag causal em K x ATR) continua útil como **descrição dinâmica**: a distribuição
  das pernadas recentes em ATR, atualizada a cada candle, serve de referência para dimensionar alvo e
  escolher POUCOS / MÉDIOS / MUITOS, sem alegar previsão.
- Próximas perguntas, se você quiser continuar: (a) varredura de K (1,5 / 2 / 3) como robustez, declarada
  como exploratória para não virar caça a resultado; (b) incluir hora UTC e estado do corredor de Fibonacci
  como features, com o mesmo critério; (c) incluir índices e forex, que dependem de histórico vindo da MetaAPI.
