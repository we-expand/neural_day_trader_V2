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
