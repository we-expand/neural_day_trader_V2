# Sessão 2026-11-30 — Auditoria das travas, simulação do MACD, restauração e instalações

Pergunta do Cleber: por que o motor ganhava desde 12/11 e passou a perder (3º dia seguido: 27, 28 e 30/11).

## 1. Resultado por dia (DEMO, sessão `6dd86e32`, fechadas, por data de entrada)
| Dia | Entradas | Ganhos | Líquido US$ | Ouro |
|---|---|---|---|---|
| 12/11 | 12 | 9 | +44,25 | |
| 13/11 | 9 | 7 | +10,38 | |
| 15/11 | 6 | 6 | +51,37 | |
| 16/11 | 15 | 10 | +0,54 | |
| 17/11 | 12 | 4 | +13,71 | +74,40 |
| 18/11 | 18 | 11 | −19,13 | |
| 26/11 | 11 | 9 | +6,07 | −28,84 |
| 27/11 | 16 | 9 | −4,95 | |
| 28/11 | 19 | 7 | −13,31 | |
| 30/11 (manhã) | 2 | 0 | −51,40 | −43,51 |

- 12–17: 54 ops, 36 ganhos, +120,24 (não foi "só vitória"). Depois devolveu ~US$84 (~70%).
- 18/11: um NAS100 aberto 23:28 só fechou 25/11 (stop não executado na queda da API): −48,74 em vez de ~−8.
- Ouro: posição ~US$11 mil de nocional (outras ~US$2 mil). 26–30: −63,59 total, +8,76 sem ouro. 12–17: +74 dos +120 vieram do ouro.

## 2. Travas: 12–16/11 x 30/11 antes da restauração
Mudaram: modo expansão (ligado 17/11), limite de perda diária e bloqueio por notícia (desligados 17/11), volume livre 04h–23h (16/11 à noite), virada do dia depois = 0, pausa 3 perdas 60→15 min, trava MTF (18/11 à noite → 26/11 14h16), trava "MACD perdendo força" (30/11 08:50).
Iguais nos dois períodos: MACD 5m off, estocástico extremo em todo setup off, Mesa off. Ativas nos dois: reversão sem padrão/confirmação, lateral, R:R/alvo, estocástico rápido, 3 velas, veredito de direção, contradição, cotação/spread.
Desde 26/11 os logs mostram 116 liberações de travas pela expansão (não gravadas por operação, impacto não medido).

## 3. MACD
- Regra do Cleber: vender quando o MACD **começa a inverter** para baixo; comprar quando começa a inverter para cima.
- Código: o lado vem do **sinal** do MACD 1H (acima de zero = compra), não da virada. A trava "perdendo força" só comparava a barra atual (vela em formação) com a anterior em 5m/15m/1H.
- Simulação (velas MT5/Binance, 7 ativos, scripts na pasta temporária da sessão):
  - Filtro nas 120 ops reais: virada no 15m (última barra) aceitaria só 7 (+76,01, US$55 de um ouro); em 26–30 aceitaria 1 (perdeu).
  - Mecânico (stop 2×ATR, alvo 1,5R, premissas minhas), 90 dias: virada 15m −0,03R, 1H +0,04R, sinal do MACD 1H −0,08R, todos sem significância. 12–17: sinal 1H **+0,60R**; 26–30: −0,24R. Ou seja, o mercado também mudou.
  - Conclusão: virada sozinha sem vantagem comprovada.

## 4. Mudanças aplicadas (pedidos do Cleber)
- `.env` restaurado: expansão off, notícia religada (30 min antes e 30 depois), virada do dia antes e depois, volume exigido (`MT5_VOLUME_FREE_START/END_HOUR_BRT=0`), pausa de 3 perdas **desativada** (`MT5_TRIAL_ABORT_CONSECUTIVE_LOSSES=0`).
- **Trava MACD perdendo força desligada** (`MT5_MACD_FORCE_GATE=false`). MACD 5m e MTF seguem off.
- Reversão sem padrão de candle: **mantida**.
- Limite de perda diária: **não existe na DEMO**, vale só com dinheiro real (`src/tools.ts`, `liveExecActive &&`). `DAILY_LOSS_LIMIT_DISABLED` removido do `.env`. Real = 10% (Setup).
- Ouro removido da cesta (voltou depois, ver pendências).
- Continuam: parada do teste por E[R] muito negativo ou perda acumulada de US$60.
- Backups: `.env.bak-20261130-pre-restauracao`, `-pre-pausa-noticia`, `-pre-macd-off`. Último reinício 15:05.

## 5. Instalações
- Skill `watch` (bradautomates/claude-video) em `~/.claude/skills/watch`, sem o hook; `yt-dlp` instalado; verificação ok. Modo (local ou Gemini) a escolher no 1º uso.
- Free Claude Code 6.19.65 (`fcc-server`, `fcc-claude`), sem provedor/chave. Revisão de código só por amostragem. Não rodar com provedor externo dentro deste projeto.

## 6. Estado no fim
4 entradas desde o MACD off: US2000 −3,22, EURUSD −1,78, BTCUSD +7,98, UK100 −2,10 (total +0,88). Amostra pequena. Virada do dia bloqueia 18:30–19:30.

## Pendências
1. Setup regravado às 15:23: cesta voltou com **XAUUSD e UK100** e limite diário **5%** (pediu 10% no real). Origem não confirmada (Cleber ou tela aberta no navegador).
2. Decidir se mantém a regra "MACD 1H define o lado" (recomendado manter).
3. Commit de `llm-active-brain/src/tools.ts` (limite só no real) e do restante já modificado (`atr.ts`, `macdForce.ts`, `METODO_OPERACIONAL.md`).
4. Medidor de risco do AI Trader (tela) pode ainda mostrar o limite na DEMO.
5. `METODO_OPERACIONAL.md` ainda diz que o código bloqueia o MACD perdendo força, o que não vale com a trava off.
