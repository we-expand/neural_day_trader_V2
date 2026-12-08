# Sessão 2026-12-07 — Quedas de energia/internet, ledger gigante e watchdog

## Pedido
Garantir que o motor (llm-active-brain, DEMO) estivesse rodando bem depois de quedas de energia/internet.

## Achados
- Motor parado de ~17:11 a 17:45 BRT: chamadas ao Ollama local estourando 5 min. No meio, bateria a 1% e Mac dormindo 17:31-17:38; falhas de DNS ao Supabase. Causa das primeiras chamadas travadas não determinada (bateria e memória são suspeitas).
- `ledger/actions.json` com 434 MB, relido e regravado inteiro a cada ação (`src/ledger.ts`). Perto de ~512 MB o Node não leria mais o arquivo (inferência).
- `watchdog.sh` não estava rodando.
- Swap quase cheio (12,4 GB de 13,3 GB).
- Erro conhecido no log: `mt5LotMultiplier` só tem getter ao ler o perfil de tuning (não corrigido).

## Ações (sem mudança de código)
- Ledger arquivado em `llm-active-brain/ledger/actions.ate-20261207.json` (ignorado pelo git); novo criado sozinho.
- Motor reiniciado 18:25 BRT sob `watchdog.sh`; `caffeinate -i -s` atrelado ao watchdog. Log anterior: `llm-brain.log.antes-watchdog-0712`.

## Estado às 21:54 BRT
Ciclo 12, sem posição aberta. Sessão `ac69525f`: 6 fechadas, 4 com ganho, líquido +US$6,90 (XETUSD -7,37; BTCUSD +2,04; XAUUSD +8,78; BTCUSD +1,48; XAUUSD +8,20; BTCUSD -6,23).
Recusas: regra do dia anterior, alvo sem espaço/R:R, contra-tendência sem confirmação. O modelo desperdiça chamadas tentando fechamento manual (suspenso) e com trade_id inválido.

## Pendências
- Rotação automática do ledger (ou gravar em JSONL) em `src/ledger.ts`.
- Watchdog e caffeinate não sobrevivem a desligamento do Mac: religar à mão.
