# Conversa 2026-12-16 — latência MetaAPI→plataforma, gate de drawdown e reancoragem

Registro da conversa desta sessão (Claude Code), em ordem cronológica, com o que foi
medido, o que foi alterado, o que foi confirmado e o que ficou pendente.

## 1. Pedido inicial

> "Você consegue otimizar mais ainda o delay entre o MetaTrader, baixar mais ainda,
> o máximo que você conseguir."

Interpretação: reduzir o atraso entre o tick da corretora (MetaAPI/MT5) e a tela da
plataforma, medindo antes e depois.

## 2. Medição do estado atual (leitura apenas, sem alterar o relay)

Probe read-only (`latency-probe`) assinando o canal `turbo-main-channel` com a chave
anon do app, por 120 s, antes de qualquer mudança:

| Trecho | Mediana | p90 | p99 | Observação |
|---|---|---|---|---|
| Broker → relay (MetaAPI) | 540–550 ms | ~1,9 s | ~5,4 s | gargalo |
| Relay → navegador | 15–16 ms | 19 ms | 23–64 ms | ok |
| Total broker → navegador | ~560 ms | ~1,9 s | ~5,5 s | |
| BTC relay → navegador | 13 ms | 15 ms | — | BTC vinha pela Binance a 1 msg/s |

Rede (ping daqui): Supabase 6,5 ms; MetaAPI Londres 227 ms de ida e volta.

Causa identificada: o SDK `metaapi.cloud-sdk` 29.3.3 documenta que a conta tem
`quoteStreamingIntervalInSeconds` com padrão de **2,5 s**; o terminal manda só a última
cotação a cada 2,5 s. `intervalInMilliseconds: 0` na assinatura pede cada tick.

Achado adicional: a MetaAPI só aceita **uma** `MetaApiConnection` por conta por vez
(changelog 7.1.0). Por isso não foi feito teste paralelo com outra conexão.

## 3. Alterações feitas (código, sem commit)

Arquivos:
- `streaming-relay/src/index.ts`
  - `subscribeQuotes()`: assina cada símbolo com `intervalInMilliseconds: QUOTE_INTERVAL_MS`
    (env `RELAY_QUOTE_INTERVAL_MS`, padrão 0). Se a assinatura com intervalo falhar, tenta
    sem intervalo; só marca "recusado" se a versão sem intervalo der certo. `-1` desliga.
  - BTC: stream combinado `btcusdt@trade` (preço) + `btcusdt@bookTicker` (bid/ask) +
    `btcusdt@ticker` (variação 24h). Teto de ~25 msg/s com trailing de no máximo 40 ms.
    Payload ganhou `tick_time` (hora do trade), usado pela telemetria.
  - Telemetria: `recordLatency` + log a cada 60 s com p50/p90/p99/max para MetaAPI→relay e
    Binance→relay.
- `streaming-relay/scripts/latency-probe.cjs` (novo, sem commit): probe de medição.
- `CLAUDE.md`: entrada no topo "COMECE AQUI" descrevendo a mudança.

Verificação de build: `npm run typecheck` (tsc) limpo; `npm run build` gerou
`dist/index.js` (290,9 kb).

## 4. Restart 1 do relay (com intervalo zero)

Autorização explícita do Cleber ("Sim, reinicia"). Comando:
`launchctl kickstart -k gui/$(id -u)/com.neuralday.streaming-relay`.

Log pós-restart: 4 sockets MetaAPI conectados; assinatura "lote 1/1 (9 símbolos)";
"Streaming ativo pra 9 símbolos"; sem aviso de recusa do intervalo.

Ocorrência de rede no Mac: `getaddrinfo ENOTFOUND stream.binance.com` e reconexões
repetidas da Binance (watchdog de 15 s derrubando o socket). Havia muitas reconexões no
log antigo também.

## 5. Medição depois da mudança (120 s, mesmo probe)

| Trecho | Antes | Depois |
|---|---|---|
| MetaAPI → relay (mediana / p90) | 542 ms / 1,96 s | **933 ms / 2,1 s** |
| Relay → navegador (mediana) | 15 ms | 17 ms |
| BTC Binance → relay (mediana) | ~1 s (só ticker) | **156 ms** |
| BTC relay → navegador (mediana) | 13 ms | 15 ms |

Amostras por 2 min: 355 antes, 368 depois (a taxa quase não mudou → o intervalo zero
provavelmente não foi aplicado pelo terminal, ou a conta não aceita). Não foi possível
separar o efeito da mudança do efeito da rede instável do Mac.

Conclusão registrada: a parte da MetaAPI piorou ou não melhorou; a parte da Binance
melhorou muito. Recomendação: voltar a assinatura da MetaAPI ao padrão e manter a Binance.

## 6. Pedido do Cleber: ordem recusada (print da boleta)

Cleber disse que a plataforma recusou uma ordem de 0,02 dizendo que a corretora não teria
liberado, e que isso não condizia com a realidade. Print mostrou:

> "Ordem recusada pela corretora — Validação de risco: Drawdown excedido: 61.97%
> (limite 35%)"

Diagnóstico: **não foi a corretora**. A mensagem vem do gate de risco do próprio
servidor (`/broker/execute`, função `validateTradeRisk`), que compara o patrimônio com o
pico guardado. O texto "pela corretora" está errado e precisa ser corrigido no código
(pendente, ainda não feito).

Dados (tabela `kv_store_1dbacac6`, chave `risk-config:aeb3ec15-…`, usuário da conta real):
- `peakEquity` = 142,99 (defasado)
- `maxDrawdownPercent` = 35
- `dailyStartBalance` = 51,99
- Patrimônio atual (`live_account_state`, 18:53 UTC): equity 64,48, saldo 50,53.
- Drawdown calculado: 61,97% contra limite de 35%.

Esse gate também bloqueia as ordens da IA (mesmo caminho de execução). A IA não abriu
posição desde a retomada; esta é a causa mais forte, mas não foi confirmada nos logs do
motor (há vetos normais de qualidade também, não analisados completamente). A busca no
código por "liberou" falhou porque um hook de privacidade recusou o comando de shell.

## 7. Reancoragem do pico (autorizada)

Cleber autorizou ("Sim, reancorar"). Alteração feita via SQL:

```sql
update kv_store_1dbacac6
set value = jsonb_set(value, '{peakEquity}', '64.48'::jsonb)
where key = 'risk-config:aeb3ec15-f660-4775-856b-2a04b20f4592';
```

Confirmado: `peakEquity` = 64,48; demais campos iguais. Não confirmado ainda com ordem
real: não se sabe se o servidor guarda essa config em cache.

Regra registrada na memória (`feedback_reancorar_pico_no_aporte.md`): sempre que o Cleber
confirmar um aporte novo, pode reancorar `peakEquity` para o patrimônio atual. "Zerar o
processo" ainda não está definido — perguntado: pode significar pico, saldo inicial do dia
(`dailyStartBalance`), reinício do motor (exige pedido explícito), ou outra coisa.

## 8. Restart 2 do relay (volta ao padrão) — em andamento

Cleber autorizou ("Sim, voltar e reiniciar"). Ação:
- `streaming-relay/.env`: adicionada/ajustada `RELAY_QUOTE_INTERVAL_MS=-1` (desliga o
  intervalo zero; relay volta a assinar no padrão da conta). Sem exibir valores secretos.
- `launchctl kickstart -k gui/$(id -u)/com.neuralday.streaming-relay`.
Resultado do restart e medição pós-restart: ver seção 9 (pendente de confirmação no log).

## 9. Pendências em aberto

1. Confirmar no `relay.log` que o relay subiu com o padrão e assinou os 9 símbolos.
2. Corrigir o texto "Ordem recusada pela corretora" para dizer que é o gate de risco
   da plataforma (mudança de código, pendente de pedido).
3. Confirmar com uma ordem real se o reancoramento liberou a boleta e a IA.
4. Definir o que "zerar o processo" significa nas próximas vezes de aporte.
5. Instabilidade de rede no Mac (DNS da Binance, reconexões) — pode afetar preço e
   medição; avaliar cabo/rede e `pmset` (não alterado).
6. Medição de latência da MetaAPI: só fazer nova tentativa depois de confirmar com o
   terminal se `intervalInMilliseconds` é aceito pela conta (provavelmente G1 ou sem
   suporte); a mudança do BTC (Binance) é a parte que comprovadamente melhorou.
7. Commit (não feito por Claude; entregar comando ao Cleber):
   `git add streaming-relay/src/index.ts streaming-relay/scripts/latency-probe.cjs CLAUDE.md`
   com mensagem sobre quotes e BTC (ver mensagem de commit no histórico da conversa).

## 10. Regras do projeto respeitadas nesta sessão

- Nenhum commit/push feito por Claude.
- Nenhum reinício do motor LLM; o relay foi reiniciado só com autorização explícita.
- Mudança de estado em produção (reancoragem) só após confirmação explícita.
- Sem exibir segredos (tokens/chaves) nas respostas.
