# Conversa 2026-12-12 — IA sem entradas, boleta e acompanhamento do motor

> Registro da conversa com o Cleber. Reconstruído a partir do resumo de contexto da sessão e das últimas mensagens trocadas. Não é uma transcrição literal: os trechos longos de log e os detalhes de código estão resumidos. A transcrição completa fica no arquivo de sessão `dcd2425d-5168-405d-965e-1128bb4cbf0b.jsonl` (pasta de projetos do Claude Code).

## Pergunta inicial

- **Cleber:** "a ai nao abre posições"

Investigação do motor `llm-active-brain` (conta DEMO) para entender por que não abria posições.

## Diagnóstico

- A causa principal foi uma leitura incompleta do mercado no mesmo ciclo. Para o BTCUSD, todas as leituras da Dança dos Tempos vieram nulas: as velas falharam por timeout de 8 s e a falha não era registrada. Sem leitura do 1H, `judgeDance` devolvia "sem leitura do 1H" e gerava `[VETO-DANCA]`. Uma chamada seguinte para o mesmo símbolo voltou com as leituras completas (SO_COMPRA).
- Foi achado um conflito entre dois critérios. Na mesma cotação, a Dança dava SO_COMPRA (a inclinação da linha do MACD 1H estava subindo) enquanto o consenso de direção dava BAIXA (o sinal do MACD 1H estava abaixo de zero).

## Decisão e correções

- **Cleber:** "Sim, faça as duas"
  1. Tornar visível a falha de vela e tentar de novo.
  2. Unificar a definição de MACD 1H entre a Dança e o consenso de direção, usando o sinal do histograma.
- Commit `ba7b21d60` (já existia no HEAD antes do reinício): `fix(danca): candle falho registra motivo e tenta de novo; MACD 1H da danca usa o mesmo lado da direcao`.
  - `llm-active-brain/src/atr.ts`: `requestCandles` com até 2 tentativas e log `[candles]` com o motivo.
  - `llm-active-brain/src/timeframeDance.ts`: `judgeDance` exige que o sinal do MACD 1H bata com o lado. Desligamento: `MT5_DANCE_MACD1H_BY_SIGN=false`.
- Verificação: `npm run validate` na raiz do repositório, 37/37. O script fica na raiz, não em `llm-active-brain`. `scripts/test-timeframe-dance.ts` passou.
- Pendências de tsc que já existiam e não são desta mudança: `src/dayRollover.ts`, `src/mtfConfluence.ts` e `scripts/test-lesson-context.ts`.

## Reinício do motor

- **Cleber:** "Sim, reinicia"
- Antes do reinício, o log foi copiado para `llm-active-brain/logs/llm-brain.log.antes-candle-retry-danca-1211`.
- `./restart.sh` executado às 14:02:57. Novo PID 95592, uma instância só.
- Leitura às 14:08:34: CICLO 1 ainda em andamento; 4 timeouts de vela registrados com motivo (NAS100 5m; UK100 5m, 15m e 4H); 0 tentativas de abertura; 0 vetos de Dança; feed travado em XAGUSD (tick com mais de 35.000 s) e UK100.

## Boleta manual não lançava ordem

- **Cleber:** "Veja que eu não estou conseguindo lançar a ordem." (print: ordem DEMO em NAS100 bloqueada pelo guarda-costas, "Você já perdeu 5.7% hoje (limite 5%)")
- **Cleber:** "pela boleta"
- Causa: `evaluateManualOrder` (`src/app/services/risk/manualOrderGuard.ts`) aplicava o bloqueio de perda diária também no DEMO. A regra salva do Cleber diz que o limite diário vale só no real.
- Correção: `GuardInput` ganhou `executionMode`, e o bloqueio de perda diária só se aplica quando `executionMode !== 'DEMO'`. `OrderTicket.tsx` passa o modo ao guarda.
- **Cleber:** "Sim, commit e push"
- Commit `6824b76a2` — `fix(boleta): limite de perda diaria so no REAL (DEMO nao tem limite)` — enviado para `origin/dev`. Não foi testado na tela; depende do build da Vercel no alias `dev`.

## Acompanhamento

- **Cleber:** "Sim, acompanhe"
- Foram feitas leituras pontuais do log e do Supabase (`ai_trades`) conforme o pedido. Antes do reinício: 2 entradas em 11/12, 8 em 10/12, 4 em 09/12 e 1 em 08/12.
- Problemas que continuam abertos e não foram corrigidos: feeds travados (XAGUSD, UK100, XETUSD); timeouts de vela na conta MetaAPI compartilhada; erro `[tuning]` (`mt5LotMultiplier` com getter apenas); timeouts recorrentes do `spreadCollector`.
- Pendente do Cleber: conferir na Setup o limite de perda diária do real. A configuração está em 5 %, mas a memória registra 10 %. Não foi alterado.
- **Cleber:** "pode desmontar o acompanhamento."
- Resposta: não havia nada para desmontar. Nenhum agendamento, cron, loop ou watcher em background foi criado nesta sessão. O motor não foi parado.

## Salvar a conversa

- **Cleber:** "Salve toda a sua conversa no arquivo.md."
- Este arquivo.

## Estado ao final

- Motor rodando (último PID observado: 95592), modo DEMO, `MT5_LIVE_EXECUTION_ENABLED=false`.
- Commits enviados ao `origin/dev`: `6824b76a2` (boleta). O commit `ba7b21d60` já existia.
- Nada foi commitado por este arquivo; ele fica no working tree para o Cleber revisar e commitar, conforme a regra do projeto.
