# Sessão 2026-12-03 (noite, ~23h52 BRT) — Checagem: a IA está operando corretamente?

Pedido do Cleber: "Confira se a nossa IA está operando corretamente."
Só checagem. Nenhum código foi mudado e o motor não foi reiniciado.

## O que foi conferido

- **Processo**: 1 só processo do motor (`tsx src/index.ts`), reiniciado em 03/12 às 21h20 BRT.
- **Log** (`llm-active-brain/llm-brain.log`): em dia, ciclo #19 em andamento, última linha às 23h52 BRT.
- **Config ativa** (`.env`): `LLM_PROVIDER=nvidia`, `LLM_MODEL=nvidia/nemotron-3-ultra-550b-a55b`,
  `MT5_LIVE_EXECUTION_ENABLED=false` (DEMO), `MT5_MAX_RISK_PCT_PER_TRADE=0.03`, `MT5_HARD_RISK_USD=8`.
  É a configuração de 01/12 (ver [SESSAO_2026-12-03_VOLTA_A_CONFIG_DE_01-12_E_META_70.md](SESSAO_2026-12-03_VOLTA_A_CONFIG_DE_01-12_E_META_70.md)).

## Travas funcionando como foram desenhadas

- Ativo com a 1H sem direção (MACD 1H colado no zero, menor que 0,25 × ATR 1H) não é operado.
- Rompimento só entra depois dos 3 tempos (fecha além do nível, resiste, continua):
  barrou 3 tentativas de BTCUSD SHORT nos ciclos #16 a #18.
- Lado que perdeu 2 vezes seguidas fica fora (UKOUSD SHORT, −US$9,04).
- NVIDIA: timeouts ocasionais, resolvidos na nova tentativa. `spreadCollector` dá timeout de vez em quando
  e segue com o spread já medido; sem efeito nas decisões.

## Resultado desde a volta à config de 01/12 (restart das 12h20 BRT de 03/12)

As 5 perdas da manhã (−US$44,03) vieram antes da troca e não entram na conta.

| Ativo | Lado | Saída | Líquido (US$) |
|---|---|---|---|
| NAS100 | LONG | TIMEOUT | −0,40 |
| UK100 | LONG | SL | +2,01 |
| BTCUSD | SHORT | TP | +11,73 |
| XETUSD | SHORT | SL | −0,37 |
| XETUSD | SHORT | SL | −4,19 |
| SOLUSD | SHORT | SL | −4,10 |
| BTCUSD | SHORT | TP | +11,92 |
| EURUSD | SHORT | SL | +1,66 |
| UK100 | LONG | TIMEOUT | +2,37 |
| SPX500 | LONG | SL | −5,92 |
| BTCUSD | SHORT | SL | −7,97 |
| BTCUSD | SHORT | TP | +11,84 |

- **12 fechadas, 6 acertos (50%), líquido +US$18,58.**
- Abertas no momento: EURUSD SHORT e UK100 LONG.
- O líquido está positivo porque os acertos no alvo (BTCUSD ~+US$11,8 cada) pagam mais que as perdas
  típicas (−US$4 a −US$8).
- Acerto de 50% ainda abaixo da meta de 70%; amostra pequena, sem conclusão.
  A 1ª rodada de 10 fecha com acerto abaixo da meta, mas com líquido positivo.

## Defeito pequeno, sem efeito nas operações

No ciclo #18 a IA escreveu no resumo (`stop`) "Aberto: BTCUSD SHORT", mas a entrada tinha sido bloqueada
pelo código (ROMPIMENTO incompleto). O banco (`ai_trades`) está certo; só o texto do log está errado.
Já tinha acontecido em 02/12. Cuidado ao ler o log: confirmar entradas pelo resultado de `open_position`
ou pelo `ai_trades`, nunca pelo resumo do ciclo.

## Pendências

Nenhuma ação necessária agora. Seguir o protocolo de rodadas de 10 (acerto + líquido).
