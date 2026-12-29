# Sessão 2026-12-29: por que a IA não abre no real

## Causa provada
A Infinox recusa ordem automática na conta: `TRADE_RETCODE_SERVER_DISABLES_AT` (10026, "Autotrading disabled by server").
- 29/12 12:44 BRT: compra de US30 enviada pela LLM, recusada (log do motor e function_logs).
- 28/12: 38 recusas, 14:21 a 22:37 UTC, em BTCUSD, NAS100, UKOUSD, SOLUSD, SPX500, US2000. 17 a 20/12: TRADE_DISABLED (10017).
- Já houve ordem automática aceita: 11/09 (3, da LLM) e 03-04/11 (3, boleta). `tradeAllowed=true` não prova robô liberado.
- Nenhuma trava de julgamento separa REAL de DEMO (`MT5_LIVE_SAME_AS_DEMO` padrão true).

## Infinox
- Site: aceita EA e scalping. Contrato INFINOX Global Limited (Anguilla, 27102026V2), Anexo 4: automação só com autorização
  por escrito. Não sabemos qual entidade é a contratante da conta. Pedir liberação E autorização por escrito.
- Rascunho de e-mail no Gmail do Cleber (não enviado por mim). Chat ao vivo no site.

## Mudanças
- `symbolTradeCooldown.ts` / `tools.ts`: 10026 pausa a conta inteira e testa de novo sozinho (60 min, `MT5_AUTOTRADING_BLOCKED_COOLDOWN_MS`).
- `.env`: NVIDIA `nemotron-3.5-super-vl` no lugar do Ollama; risco segue o de 12/11. Backup `.env.bak-20261229-pre-nvidia-real`.
- `METODO_OPERACIONAL.md`: 29 KB para 6 KB. Backup `METODO_OPERACIONAL.bak-20261229-pre-resumo.md`.
- Motor reiniciado 12:50 no real. Ciclo 1: menos de 5 min, 2 a 20 s por passo, sem entrada.

## Pendências
1. Infinox liberar a conta.
2. Prompt (`agent.ts`) manda recusar confiança < 75%, mas o gate do `.env` é 0. A IA citou isso para não entrar.
3. Segurança no real: timeout no envio pode deixar posição real fora do banco; stop/alvo são recalculados pelo preço de
   preenchimento só no banco (a corretora fica com os originais).
4. 12/11 não prova vantagem: 14 operações, BTCUSD = 89% do lucro. DEMO: -35,83 (28/12) e -43,28 (29/12).
