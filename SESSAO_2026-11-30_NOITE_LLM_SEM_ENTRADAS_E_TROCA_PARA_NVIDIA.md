# Sessão 2026-11-30 (noite): LLM sem entradas e troca do Ollama para a NVIDIA

Horários em BRT. Continuação de `SESSAO_2026-11-30_AUDITORIA_TRAVAS_SIMULACAO_MACD_E_RESTAURACAO.md`.

## Pedido
Monitorar de 10 em 10 minutos por que a LLM não abria posições. Depois: por que não NVIDIA, testar, trocar pelo modelo mais rápido e inteligente possível, reiniciar e registrar a sessão.

## Por que não abria (18:04 às 20:27)
Última entrada: UK100 LONG, 17:12. Tudo em DEMO (`MT5_LIVE_EXECUTION_ENABLED=false`).

| Horário | Tentativa | Bloqueio |
|---|---|---|
| 18:04 | NAS100 compra | resistência perto demais para o alvo |
| 18:06-18:07 | XETUSD, BTCUSD venda | veto de exaustão |
| 18:09-18:13 | EURUSD venda, XAUUSD compra | reversão sem padrão de candle |
| 18:30-19:22 | várias | virada do dia do MT5 (30 min antes e depois das 19:00) |
| 19:44 | EURUSD venda | reversão sem candle de confirmação |
| 19:46 | EURUSD venda | mercado lateral com 1 fator só (exige 2) |

- Cotações de índices/ouro paradas de 19:00 até cerca de 20:05.
- A partir de ~20:09, com os 8 ativos ao vivo, o motor **travou no modelo local**: `qwen35-trading-48k` estourou o limite de 5 min 3 vezes seguidas. Quase 30 min sem decisão.
- Ciclos do Ollama levavam 13-16 min. O texto da IA citou posições que não existiam.
- Timeouts repetidos do `spreadCollector` (não param o motor; não investigados).

## Por que estava no Ollama
Réplica do 02/09 em 11/11 trocou NVIDIA por Ollama; a restauração de hoje (config de 12-16/11) manteve.

## Teste da NVIDIA (prompts sintéticos, ~300 e ~20 mil tokens)
6 decisões por modelo (cotação parada, veto de exaustão, entrada válida), thinking desligado nos Nemotron.

| Modelo | Acertos | Tempo |
|---|---|---|
| nemotron-3-ultra-550b-a55b | 6/6 | 2,4-4,8 s |
| nemotron-3.5-super-vl-120b-a12b | 6/6 | 1,3-3,8 s |
| minimax-m3.1-flash | 6/6 | 4-10 s |
| step-5-preview | 6/6 | 8-12 s |
| mistral-large-4 | 6/6 | 9-37 s |
| glm-5.3-flash | 6/6 | 21-53 s |
| kimi-k3.1-pro | 6/6 | 42-89 s |
| nemotron-3.5-lightning-30b | 4/6 | 0,7-5,5 s (quis comprar 2x com cotação parada) |

Desligados pela NVIDIA (HTTP 410): `nemotron-3-super-120b-a12b`, `gpt-oss-20b`, `gpt-oss-120b`.
Limites: casos simples, não ordenam inteligência entre os 6/6; contexto menor que o real (~49 mil); limite por minuto não testado.

## Mudança feita (autorizada: "Sim, troca e reinicia")
`llm-active-brain/.env`:
- `LLM_PROVIDER=nvidia`
- `LLM_MODEL=nvidia/nemotron-3-ultra-550b-a55b`
- `LLM_FALLBACK_MODELS=nvidia/nemotron-3.5-super-vl-120b-a12b`
- `LLM_CALL_TIMEOUT_MS=60000` (era 300000)

Motor reiniciado às 20:37 (`./restart.sh`). Nenhum código alterado.
- Rollback: restaurar `llm-active-brain/.env.bak-20261130-pre-nvidia` e reiniciar.
- Log anterior: `llm-active-brain/llm-brain.log.antes-nvidia-3011`.

## Estado ao registrar (20:39)
Ciclo 1 em andamento na NVIDIA, sem erro, timeout, 429 ou failover; sem tentativa de entrada e sem posição aberta. Cedo demais para avaliar.

## Pendências
1. Confirmar o primeiro ciclo completo e a primeira entrada no modelo novo; vigiar 429 e `finish_reason=length`.
2. Julgar pelas próximas 10 entradas (líquido e acerto). Não comparar direto com 12-16/11 (era Ollama).
3. Monitoramento de 10 em 10 min (cron `1c6fdea2`) vive só na sessão do Claude e some quando ela fechar.

## Leitura das 20:47
- **1ª entrada pós-troca:** US2000 LONG às 20:43, entrada 2756,45, stop 2746,04, alvo 2767,71 (DEMO, aberta).
- Ultra falhou 2x seguidas (conexão/timeout) no ciclo 1 e o motor passou para o Super VL (failover, volta a tentar o Ultra em 10 min).
- A IA teve a compra de US2000 recusada como `ROMPIMENTO` (candle não fechado, 20:42) e reenviou como `OUTRO`, que passou. A trava de rompimento é contornável trocando o rótulo. Não corrigido.

## Continuação: 20:57 de 30/11 às 09:51 de 01/12 (monitoramento a cada 10 min)

### Operações desde a troca para a NVIDIA (DEMO)
| Entrada | Operação | Saída | Líquido (US$) |
|---|---|---|---|
| 20:43 | US2000 compra | 06:23 | +1,91 |
| 20:51 | US2000 compra (2ª no mesmo ativo) | 06:23 | +1,52 |
| 22:51 | BTCUSD venda | 23:15 | -16,83 |
| 04:34 | BTCUSD compra (`FOMC_BTC_PLAY`) | 08:12 | +21,60 |
| 05:18 | UK100 compra | 05:31 | -8,33 |
| 05:40 | EURUSD venda | 07:06 | -4,88 |
| 08:26 | SPX500 compra | 08:53 | +1,10 |

7 fechadas, 4 com ganho, líquido **-US$ 3,91**, todas encerradas por stop (inclusive ganhos, com stop movido). Sem a `FOMC_BTC_PLAY`: -US$ 25,50. Amostra insuficiente (combinado: 10 entradas). Às 09:51 não havia posição aberta.

### Achados
- **`FOMC_BTC_PLAY` ainda ligada** (criada para o FOMC de 16/09, ligada por padrão): stop/alvo fixos de 1.500 pontos, ignora a cesta. Arriscou ~US$ 45 sobre capital de US$ 100; risco aberto somado chegou a ~US$ 69. A intenção no código era 10% de exposição, o que não bate com a posição de ~US$ 1.817 (cálculo não investigado). Desligar: `FOMC_BTC_PLAY_ENABLED=false` + restart. **Perguntado, sem resposta; não alterado.**
- BTCUSD venda arriscou ~US$ 16, acima dos ~US$ 8 das outras. Causa do teto não ter cortado: não investigada.
- Trava de `ROMPIMENTO` (candle fechado) contornável reenviando com outro rótulo (US2000 20:43; provável no EURUSD 05:40, rótulo não conferido).
- Validador de contradições devolvendo resposta vazia várias vezes (fail-open). Estado após o restart de 06:15 não reavaliado.
- Fechamento pela IA (`AI_SIGNAL`) está suspenso desde 11/09; ela insistiu várias vezes.
- Limite de 1 posição por ativo: trava vista funcionando às 01:34.
- NVIDIA instável: Ultra com timeouts e 429 repetidos, failover para o Super VL; o Super VL também falhou (até tentativa 4/6). Colocar o Super VL como principal foi perguntado, sem resposta; não alterado.

### Mudanças por outras sessões no período
Validador, US30, limite 1 por ativo (ver `SESSAO_2026-11-30_NOITE_2_MONITORAMENTO_US30_E_LIMITE_POR_ATIVO.md`) e restart das 06:15 (commit `da73f2a1c`). Esta sessão só alterou o modelo/`.env` às 20:37 de 30/11.

## Encerramento (01/12, 09:57 às ~10:25)

- 09:57 a 10:17: sem entrada nova e sem posição aberta. Bloqueios: BTCUSD e XAUUSD (alvo além da resistência; XAUUSD também rompimento sem candle fechado). Ultra seguiu com 429 e timeouts, com failover.
- Pedido: "desarme qualquer tipo de monitoramento". Cancelado o cron `1c6fdea2` (a pendência 3 acima deixa de valer). Não há tarefa agendada no app. Motor não alterado.
- Pedido: desativar o relatório diário. `com.neuralday.error-report` (20:00) descarregado e desativado via `launchctl`; `streaming-relay` segue ativo. Reativar:
  `launchctl enable gui/$(id -u)/com.neuralday.error-report && launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.neuralday.error-report.plist`
- Continua fora desta sessão: cron semanal de pesquisa de concorrentes (segunda 8h) e, possivelmente, o monitoramento `a22f9187` de outra sessão (cancelar lá; não verificado).
- Perguntas sem decisão: desligar `FOMC_BTC_PLAY`; Super VL como modelo principal; fechar a brecha do rótulo de `ROMPIMENTO`.

## Pedidos do Cleber nesta conversa, em ordem
1. Monitorar de 10 em 10 min por que a LLM não abria posições.
2. Por que não NVIDIA; testar; pedir o modelo mais rápido e inteligente, com desempenho igual ou superior (avisado que desempenho financeiro não se garante).
3. Trocar e reiniciar.
4. Salvar a sessão em .md (20:39 e 09:51).
5. Desarmar o monitoramento e o relatório diário.
6. Salvar toda a conversa.

Este arquivo é um resumo, não a transcrição literal.
