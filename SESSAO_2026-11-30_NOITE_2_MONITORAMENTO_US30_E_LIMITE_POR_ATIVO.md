# Sessão 30/11, noite (parte 2): monitoramento, validador, US30, 6 gráficos e limite por ativo

Registro da conversa (resumo fiel, não é transcrição literal). Horários de Brasília. Tudo em DEMO.

## 1. Pedido: monitorar a LLM de 10 em 10 min e ver por que não abria

- Antes da troca das 20:37: Ollama local estourava 5 min por chamada (20:09 a 20:37). De 18:04 a 19:46 eram travas legítimas (confluência, candle sem confirmação, veto de exaustão, virada do dia no MT5).
- Depois da troca para NVIDIA, 1º ciclo abriu US2000 LONG (20:43). Recusas legítimas no ciclo: ROMPIMENTO sem candle fechado (NAS100, US2000) e NAS100 colado na resistência.
- Ultra 550B falhou 2x por tempo; failover para `nemotron-3.5-super-vl-120b-a12b`.
- **Anomalia:** o validador semântico usava o modelo principal e abortava em 20s (fail-open). Correção no `.env`: `MT5_REASONING_VALIDATOR_MODEL=nvidia/nemotron-3.5-super-vl-120b-a12b`. **Correção (21:27):** a barragem de citação falsa vista às 20:51 foi antes do reinício, portanto NÃO prova esta mudança. No modelo rápido o validador devolveu resposta vazia 3x (até 1405 de 1500 tokens gastos pensando). Subido para `max_tokens` 4000 e timeout 30s em `reasoningValidator.ts`; vale após reiniciar.
- Monitoramento agendado a cada 10 min (job `a22f9187`), só vive enquanto a sessão estiver aberta.

## 2. US30 no cardápio

- Cleber perguntou pelo "S30" (interpretado como US30, sem objeção). Tinha saído da cesta em 28/08 ("só moedas") e não voltou.
- Spec MetaAPI: `contractSize` 1, USD, lote mínimo 0,01. Cotação (spread 2,1 pts) e velas de 15m respondem.
- Cadastrado em `assetBasket.ts`, `agent.ts`, `commissionModel.ts`, `platformCommissionLedger.ts`, `spreadCollector.ts`, `llmBrainBasket.ts`. Commit `5bcae76fd`.
- **Falta:** marcar o US30 no Setup (não estava na cesta lida pelo motor).

## 3. Gráfico com até 6 painéis

Não implementado. História para outra sessão em [HISTORIA_GRAFICO_ATE_6_PAINEIS.md](HISTORIA_GRAFICO_ATE_6_PAINEIS.md), commit `644b190d6`.

## 4. Duas posições iguais em US2000

| Entrada | Preço | Lote | Tamanho | Risco | Alvo projetado |
|---|---|---|---|---|---|
| 20:43 (`8eef6907`) | 2756,45 | 0,78 | forte | US$ 8,12 | US$ 8,78 |
| 20:51 (`f7c7605f`) | 2757,05 | 0,82 | normal | US$ 8,08 | US$ 8,85 |

**Causa:** a instrução da IA dizia "no máximo 1 posição por símbolo" e que o código recusaria a 2ª, mas `MAX_POSITIONS_PER_SYMBOL` estava em 5 desde 31/08 (teste). A IA viu a 1ª no começo do ciclo e pediu a 2ª sem mencioná-la. No mesmo ciclo, escreveu falsamente que a 1ª tinha fechado por stop em -US$ 2,48.

**Decisões do Cleber:**
- Não fechar as posições abertas.
- Isso não pode se repetir: limite voltou a **1** (`tools.ts`, commit `5252ffd9c`), `tsc` sem erro, motor reiniciado às 21:02.
- Entrada mais pesada é permitida, com muita certeza e numa única boleta.
- Reforço de posição (`increase_position`): **deixar ligado**.

Na última leitura (após o reinício das 21:02): as duas abertas, -US$ 1,01 e -US$ 1,56, com stop e alvo originais.

## 5. Ressalvas e pontos em aberto

- A recusa de uma 2ª entrada ainda não foi vista ao vivo.
- Entrada "forte" não pesa mais que a "normal": o teto de risco (3% × 2,7 ≈ US$ 8) corta as duas. Subir o teto só para a forte aumenta a perda possível e não foi feito. A "certeza" declarada pela IA não é calibrada.
- Reforço: segunda ordem na posição existente, só em lucro, nunca maior que o lote original, bloqueado em conta real. No modelo de custo do motor, spread e comissão são proporcionais ao volume (conferir no extrato se a Infinox cobra mínimo por ordem).
- Abertura da NY (`nyOpenTrade.ts`) tem caminho próprio de abertura; está desligada no `.env`.
- `nyOpenTrade.ts` e outros arquivos já estavam modificados antes desta sessão e ficaram fora dos commits.

## Reinícios do motor nesta sessão

20:54 (validador), 20:57 (US30), 21:02 (limite 1). Sempre com autorização e um único processo depois.

## Rollback

- Validador: apagar `MT5_REASONING_VALIDATOR_MODEL` do `.env`.
- Limite: `MAX_POSITIONS_PER_SYMBOL` em `llm-active-brain/src/tools.ts`.
- US30: reverter `5bcae76fd`.

## 01/12: noite, jogada FOMC e encerramento

- 04:34: a IA usou `FOMC_BTC_PLAY` (de 16/09, pula o teto de risco): BTCUSD 0,03 lote, US$ 45 em risco numa conta de US$ 100. Fechou no stop móvel com +US$ 21,60. Realizado da sessão até 10:17: -US$ 3,91.
- Monitoramento desarmado. 10:23: `FOMC_BTC_PLAY_ENABLED=false` no `.env` e motor reiniciado (autorizado pelo Cleber), sem posição aberta.
- Em aberto: `MT5_HARD_RISK_USD` desligado (o piso de lote 0,01 x 2,7 ainda leva o BTC acima do teto, visto em US$ 15,90); `risco_real_usd` superestimado quando o stop é apertado por pavio (EURUSD); Ultra 550B instável e erros 429.
