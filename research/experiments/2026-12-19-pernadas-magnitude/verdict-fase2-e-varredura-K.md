# Veredito: varredura de K (robustez) e fase 2 (fim de semana e dia anterior)

Hipóteses: [hypothesis-fase2.md](hypothesis-fase2.md). Saídas: `results_sweepK1.5.json`, `results_sweepK2.json`, `results_sweepK3.json` (a fase 2 roda no mesmo arquivo, com M3 e M4), logs `sweep_K*.txt`.
Código: [analise2.mjs](analise2.mjs), parametrizado por `K` (variável de ambiente).

## 1. Varredura de K (exploratória, não é critério)
- Nenhuma combinação de K e modelo atinge melhora de 5% no quantil 0,75 em nenhum dos 4 casos.
- Maior melhora observada: BTC 1H com K = 1,5 (modelo M1, +1,6%). O IC é estatisticamente abaixo de zero, mas
  **ETH 1H com K = 1,5 não reproduz** (+0,2%, IC acima de zero). Isolado, não é sinal.
- Em K = 3 a amostra cai para ~380 avaliações em 1H: estimativas instáveis, sem conclusão.
- Conclusão: a fase 1 não depende de um K escolhido a dedo. Em nenhum K a condição de estado (volatilidade) ajudou.

## 2. Fase 2, pré-registrada (K = 2)
| Caso | M3 melhora q75 | M3 IC 99,375% sup. | M4 melhora q75 | M4 IC 99,375% sup. |
|---|---|---|---|---|
| BTC 1H  | +0,22% | +9,0e-3 | −0,50% | +1,6e-2 |
| ETH 1H  | +0,48% | +4,4e-3 | −0,18% | +1,2e-2 |
| BTC 15m | +0,20% | +5,4e-3 | −0,34% | +8,4e-3 |
| ETH 15m | +0,26% | +2,7e-3 | −0,28% | +7,5e-3 |

Critério: melhora ≥ 5%, IC superior < 0, calibração entre 0,70 e 0,80, nos 4 casos, para o mesmo modelo.
**Resultado: M3 e M4 reprovados em 4 de 4 casos.** M4 (dia anterior) não ajuda e, no 1H, piora um pouco.

## 3. O que os números dizem sobre fim de semana
- Em unidades de ATR, a pernada no fim de semana é **parecida** com a da semana. No 1H de cripto ela é um
  pouco maior (mediana ~4,3 contra ~4,0 ATR em K = 2), mas no 15m a diferença some (~3,9 contra ~4,0).
- Isso faz sentido: o ATR já sobe quando o mercado explode no fim de semana, então a pernada em ATR se
  ajusta sozinha. O que muda de fim de semana para semana é o **nível de volatilidade**, e isso o cálculo
  já pega pelo ATR. Separar o calendário não acrescenta nada além disso, pelo menos em cripto.
- **Limite importante**: BTC e ETH negociam todo fim de semana. Não dá para testar aqui a hipótese do fim de
  semana em que o mercado **fecha** (índices, forex, ouro na Infinox), que é justamente onde a separação
  semana/fim de semana pode fazer diferença de verdade (abertura com gap, liquidez baixa, volta na segunda).

## 4. Decisão
- Nenhuma das features novas (fim de semana, amplitude do dia anterior, lado da média do dia anterior) entra
  no motor como previsão.
- O cálculo dinâmico continua como **descrição**: pernadas em ATR, atualizadas a cada candle, com a
  distribuição recente servindo de referência. Não é previsão com vantagem.
- Próximo passo com chance real de mostrar algo: testar índices e forex (com fins de semana fechados), o
  que depende de histórico vindo da MetaAPI. É o teste certo para a sua hipótese de fim de semana.
