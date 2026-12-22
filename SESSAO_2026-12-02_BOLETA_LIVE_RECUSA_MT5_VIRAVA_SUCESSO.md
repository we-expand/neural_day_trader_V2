# Sessão 2026-12-02 (noite) — Boleta LIVE: recusa do MT5 virava "sucesso" falso

## Pedido do Cleber
> "Estou operando dinheiro de verdade. Montei uma posição agora e fui lançar ordens através da
> boleta no gráfico e não consegui. Na realidade, as ordens foram lançadas, mas não são
> sincronizadas com o MetaTrader. O MetaTrader não sabe que essas ordens existem. Isso precisa
> ser corrigido."

## Investigação (dado real, não suposição)
- `ai_trades` (últimas 3h): 2 vendas reais BTCUSD abertas às 20:29 UTC, 0,01 lote cada,
  tickets `1250823398` e `1250823400` (abertas direto no MT5, adotadas pela reconciliação).
- `ai_trades_audit_log` do ticket `1250823400`: stop 59.871 gravado e o alvo alterado várias
  vezes entre 20:44 e 20:45 UTC (56176 → 56366 → 58247,41) — arraste/edição pela plataforma.
- `live_account_state` (20:46 UTC): as 2 posições na corretora **sem stopLoss/takeProfit**.
  Conta: saldo US$3,70, equity US$4,57, margem livre −US$1,40, nível de margem 76%,
  **`tradeAllowed: false`**.
- O cliente (`useApexLogic.ts`, `modifyLivePositionLevels`) só grava stop/alvo no banco quando
  `modifyPosition` devolve sucesso → logo o servidor estava dizendo "sucesso".

## Causa raiz
`/broker/execute` (`supabase/functions/server/index.ts`) tratava qualquer HTTP 200 da MetaAPI
como sucesso. A MetaAPI devolve 200 mesmo quando o MT5 **recusa** a operação — a recusa vem no
corpo (`numericCode`/`stringCode`, ex.: `TRADE_RETCODE_TRADE_DISABLED`, `INVALID_STOPS`,
`NO_MONEY`). Resultado: boleta/arraste diziam "alterado na corretora", banco gravava, MT5 nada.
Suspeita mais provável da recusa: `tradeAllowed:false` (negociação via API bloqueada na conta).
**Não confirmado** — o código de retorno não era registrado.

## Correção (não deployada, não commitada)
`supabase/functions/server/index.ts`, logo após o `if (!tradeRes.ok)`: só aceita como sucesso
os códigos MT5 `0, 10008 (PLACED), 10009 (DONE), 10010 (DONE_PARTIAL)`. Qualquer outro devolve
HTTP 422 com `success:false`, mensagem "MetaTrader recusou: …", `stringCode`/`numericCode`, e loga
`[BROKER] ❌ MT5 recusou`. Vale para ordem a mercado, limit/stop, stop-limit, modificar stop/alvo,
fechar e cancelar. No cliente o erro já chega ao toast (`invokeBroker` lê `context.json()`), a
linha volta ao valor real e nada é gravado no banco.
`deno check`: nenhum erro novo (contagem abaixo dos pré-existentes). **Não testado em ordem real.**

## Ação urgente passada ao Cleber
Colocar stop direto no MT5 nas 2 vendas (estavam sem stop real); conta com margem livre negativa.

## Pendências
1. `supabase functions deploy server` (sem isso nada muda).
2. Commit + push (comando abaixo).
3. Testar movendo um stop: ou aparece no MT5, ou aparece o erro com o motivo.
4. Se vier `TRADE_DISABLED`: bloqueio é da conta Infinox (API desligada), falar com a corretora.
5. Registros já gravados no banco com stop/alvo que nunca foram à corretora (ticket 1250823400)
   continuam lá — não corrigidos (regra: nunca `UPDATE` silencioso em dado financeiro).

## Comandos
```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && supabase functions deploy server
```
```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add supabase/functions/server/index.ts SESSAO_2026-12-02_BOLETA_LIVE_RECUSA_MT5_VIRAVA_SUCESSO.md && git commit -m "fix(live): recusa do MT5 (retcode) nao vira mais sucesso falso na boleta/stop/alvo" -m "Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>" && git push origin dev
```
