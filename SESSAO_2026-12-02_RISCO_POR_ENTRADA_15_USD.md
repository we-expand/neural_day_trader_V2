# Sessão 2026-12-02: risco por entrada da LLM subido para ~US$ 15

Tudo em DEMO.

## Pedido do Cleber
As entradas da LLM estavam saindo com US$ 8 a 10 de risco. Ele já tinha pedido por volta de US$ 15 e pediu para ajustar as ordens para isso.

## Causa
Dois tetos em `llm-active-brain/.env` limitavam a perda no stop a uns US$ 8:
- `MT5_HARD_RISK_USD=8`: teto duro em US$, colocado em 01/12 depois da jogada FOMC.
- `MT5_MAX_RISK_PCT_PER_TRADE=0.03`: `maxRiskUsd = saldo × 0.03 × MT5_LOT_MULTIPLIER (2,7)`, o que dá uns US$ 8,10 com ~US$ 100 de saldo (`tools.ts`, ~linha 3192).

## O que foi alterado (só `.env`, nenhum código)
- `MT5_HARD_RISK_USD`: 8 → **15**
- `MT5_MAX_RISK_PCT_PER_TRADE`: 0.03 → **0.056** (dá ~US$ 15,10 com US$ 100; com isso o teto de 15 é o que limita)
- Backup: `llm-active-brain/.env.bak-20261202-pre-risco15`
- Motor reiniciado com `./restart.sh` (DEMO). Log anterior guardado em `llm-brain.log.antes-risco15-0212`.
- Na partida, o motor avisou que 0.056 é diferente do padrão esperado (0.03). A mudança foi intencional.

## Observações
- O limite em % acompanha o saldo. Se o saldo cair bem abaixo de US$ 100, a entrada fica menor que 15. O teto de US$ 15 não deixa passar disso se a conta crescer.
- O piso de lote (`MIN_LOTS`) continua valendo. Se o lote mínimo de um ativo já arriscar mais de US$ 15 com o stop do momento, a entrada sai no mínimo, acima de 15.

## Rollback
Restaurar `.env.bak-20261202-pre-risco15` e rodar `./restart.sh`.

## Pendente
- Confirmar no log, na primeira entrada nova, que o risco ficou perto de US$ 15.
- Commit: só o `.env` mudou e ele não é versionado, então não há nada para commitar além deste `.md`.
