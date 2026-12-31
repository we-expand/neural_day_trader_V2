# Sessão 01/12/2026 — Vídeo PO3 (ICT): lição para a IA, prática e restart do motor

## Pedido
1. Absorver o vídeo sobre Power of Three (PO3, canal Golden Infinity), explicar para a IA e fazê-la praticar.
2. Reiniciar o motor para carregar a mudança.

## O que é o PO3
| Fase | O que acontece |
|---|---|
| Acumulação | Preço lateral perto da abertura do dia (00:00 de Nova York); ordens se juntam acima e abaixo da faixa |
| Manipulação | Perna falsa contra o viés, varre um lado e volta ("Judas Swing") |
| Distribuição | Expansão com força a favor do viés, rumo à liquidez oposta |

O vídeo diz que o PO3 não é setup automático: contexto e viés vêm primeiro.

A transcrição foi feita com o `whisper` local (modelo small).

## O que foi feito (em `llm-active-brain/`)
- `METODO_OPERACIONAL.md`: seção 13. O viés vem da seção 12; o PO3 nunca muda o lado, só ajuda no momento.
- `src/lessonContext.ts`: função `powerOfThree` (velas fechadas, dia de Nova York). Fases: `ACUMULACAO`,
  `ROMPIMENTO_EM_ABERTO`, `MANIPULACAO_COM_RETORNO`, `DISTRIBUICAO`.
- `src/atr.ts`: campo `licoes.po3` em `get_mt5_quote`.
- Scripts: `test-power-of-three.ts` (passa), `po3-backtest.ts`, `po3-practice.ts`. `tsc --noEmit` limpo.

A duração da acumulação (3 primeiras horas) é **escolha nossa**; o vídeo não define.

## Prática da IA
Em velas passadas de BTC, 11 casos dos 12 planejados:

| Medida | Resultado |
|---|---|
| Sem resposta utilizável | 3 |
| Fase certa, entre os respondidos | 6 de 8 |
| Lado furado certo, entre os respondidos | 7 de 8 |

Isso mede compreensão. **Não treina o modelo** e não prova ganho. Arquivos: `reports/po3-pratica.log` e `.json`.

Problema no caminho: as primeiras rodadas falharam (erro de conexão em respostas longas no modelo principal).
Resolvido com streaming e o modelo reserva.

## Backtest: sem vantagem
BTC e ETH em 1H, custo de 0,08%, cofre de 6 meses não aberto.

| Variante | Operações | Líquido por operação |
|---|---|---|
| Sem filtro de viés | ~560 em cada ativo | −0,02% a −0,03% |
| Com viés diário | 64 a 91 | −0,02% a −0,07% |

O único subgrupo positivo tinha 26 operações (ruído). **O PO3 entra como contexto, não como sinal de entrada.**

## Restart (14:50 BRT, `./restart.sh`)
- Uma instância (PID 68606, processo e filho), rodando em segundo plano, não mais na aba de terminal.
- Log anterior guardado em `llm-brain.log.antes-po3-0112-1450` (o script apaga o atual).
- Carregou junto a mudança antiga em `src/nyOpenTrade.ts`: só posição aberta pela IA bloqueia a entrada da
  abertura de Nova York; ordem manual não bloqueia mais.

## Conferência às 15:55
- Motor rodando, no ciclo 9 (cerca de 7 min por ciclo).
- **A IA já cita o PO3 nas análises.** Exemplo (BTCUSD): "PO3: MANIPULACAO_COM_RETORNO, lado furado ACIMA,
  ladoDoPO3 VENDA", e concluiu que o PO3 não muda o lado definido pela 1H. 3 registros de `log_thought` citam o PO3.
- Não conferi se a IA volta nas leituras anteriores para dizer se acertou, como a seção 13 pede.
- NVIDIA instável: o modelo principal caiu por 429 e timeout e o motor passou para o reserva mais de uma vez.
- Posição aberta no momento da leitura do log: US2000 LONG a 2774,84 (stop 2761,13; alvo 2795,40), em DEMO.

## Git
Commit `5a135b1e6` (14:50) com a lição PO3; `dev` alinhada com `origin/dev`.

Fora do commit: `src/nyOpenTrade.ts` (modificado, mas já rodando no motor), `reports/daily.log`, cópias de log e
scripts temporários (`scripts/_tmp_macd_at.ts`, `scripts/test-macd-force.ts`). Este arquivo também não foi commitado.

## Pendências
- Commitar `src/nyOpenTrade.ts` (decisão do Cleber).
- Acompanhar se a IA confere as próprias leituras de PO3 ao longo dos dias.
- Conferir os resultados reais antes de dar qualquer peso ao PO3 numa entrada.
