# Conversa 2026-12-17 — Relay travado, latência do feed, posição BTCUSD da conta real e ordem pendente

Registro resumido da sessão de 17/12/2026 (Claude Code, branch `dev`). Conta MetaTrader mascarada (login começa com 8702). Nenhuma credencial foi registrada.

## 1. Feed do relay

- **Diagnóstico:** o processo do relay (`streaming-relay`, launchd `com.neuralday.streaming-relay`) estava vivo e mudo desde 08:18 (hora local). Uma amostra da pilha mostrou o processo preso em `process.exit()` esperando uma thread do pool do libuv (`uv_thread_join`). Como o launchd só religa processo que morreu, o feed ficou parado ~7 h.
- **Ação:** processo travado finalizado com `SIGKILL` (autorizado pelo Cleber). O launchd religou (PID 14083 → 65504 → 66615).
- **Correção de código (não commitada):** `hardExit()` em `streaming-relay/src/index.ts` substitui os três `process.exit` (variável obrigatória ausente, 10 min sem tick, backoff de reinício). Usa `SIGKILL`, que o launchd (`KeepAlive`) religa.
- **Estado após reinício:** streaming ativo nos 9 símbolos. Binance→relay p50 ~145 ms. MetaAPI→relay p50 ~500–700 ms.
- **Probe de latência (120 s):** broker→relay p50 626 ms (p90 2,0 s); relay→cliente p50 13 ms; total p50 639 ms. Por ativo: NAS100 286 ms, XAUUSD 374 ms, US2000 613 ms, US30 766 ms, EURUSD 1,2 s, SPX500 1,5 s, SOLUSD 1,9 s (pico de 25 s em SOLUSD).
- **Limite:** o atraso que resta é quase todo no trecho MetaAPI→relay. Não há mudança de código que leve isso a zero. Alternativas: trocar a região primária, ou bridge direto no terminal MT5.
- **Região:** medição HTTPS a partir do Mac: Nova York ~465 ms de primeira resposta; Londres ~690 ms. O Cleber desligou Londres no painel da MetaAPI. Teste direto: Londres (primária, desligada) respondeu 504 em 5,8 s; Nova York respondeu 200 em 0,9 s. O failover em `metaApiFetchWithFailover` cobre o caso, com custo de ~1 requisição a cada expiração do cache de 60 s.

## 2. Comissão e ordens do US2000

- **Comissão confirmada:** US$ 1,00 por lote no ida e volta. Cobrada na abertura (1 lote = −1,00; 5 lotes = −5,00), fechamento com 0. Bate com o modelo da plataforma.
- **Ficha corrigida** (commit `789417e8d`, com push).

## 3. Preço do BTCUSD: plataforma × MetaTrader

- **Causa:** a plataforma usa a Binance para BTCUSD (atalho `BINANCE_DIRECT_SYMBOL_MAP` em `supabase/functions/server/index.ts`). O MetaTrader usa o preço do broker (Infinox via MetaAPI).
- **Medição no mesmo segundo (19:23:47Z):** Binance bid 46127,88; Infinox bid 46100,84 / ask 46113,09. Diferença de ~US$ 27.
- **Decisão do Cleber:** os mesmos dados do MetaTrader têm que aparecer na plataforma.
- **Implementado (não publicado, não commitado):**
  - Servidor: `/mt5-prices` aceita `preferBroker`; com ele, BTCUSD vem de `fetchBrokerBtcPrice` (MetaAPI `current-price`). `change`/`changePercent` ficam zerados (pendência).
  - Relay: `RELAY_BTC_SOURCE=broker` assina o BTCUSD do broker e desliga o WebSocket da Binance. Sem a variável, nada muda.
  - Frontend: `setPreferBrokerPrices` em `RealMarketDataService.ts`; `TradingContext.tsx` liga o modo com `isLiveConnected`.
- **Pendências:** deploy da função (`supabase functions deploy server`), reinício do relay com `RELAY_BTC_SOURCE=broker`, velas e variação de 24 h ainda da Binance, typecheck com um erro em `TradingContext.tsx` linha 615 (provavelmente pré-existente, não confirmado).

## 4. Alvo que não sincronizou (plataforma × broker)

- O Cleber colocou um alvo na plataforma que não chegou ao MetaTrader. Ele não conseguia editar nem excluir o alvo pela plataforma.
- **Estado das posições na conta real** (leitura, 19:30Z e 19:39Z):
  - **1258301426** SELL 0,01, entrada 46111,60, aberta 19:03Z. Stop 46122,09 e alvo 45812,47 (o alvo mudou de 45799,3 → 45790,21 → 45812,47 sem ação registrada pelo assistente).
  - **1258305462** SELL 0,01, entrada 45997,70, aberta 19:27Z. Stop 46009,64, sem alvo.
- O Cleber disse que não quer mexer nessas posições e que vai fechar sozinho, se fechar. Nenhuma foi alterada pelo assistente.

## 5. Ordem pendente não identificada

- **Ordem 1258306342:** COMPRA LIMITE 0,04 BTCUSD a 45732,64, criada 19:29:14Z, sem stop e sem alvo. Autoria não confirmada.
- **Tentativa de cancelamento pela API (19:39Z):** HTTP 200 com `TRADE_RETCODE_TRADE_DISABLED` ("Trade is disabled"). A ordem continua pendente. Não tentei de novo.
- **Pendência:** confirmar com o Cleber se a negociação está desativada no lado do broker ou na conta, e cancelar a ordem pelo MetaTrader se possível.

## 6. Ligar a IA

- **Estado do motor:** desligado. Não há processo do `llm-active-brain` rodando (verificado 19:05Z e 19:39Z).
- **Regra do Cleber:** ligar e desligar o motor é só pelo painel. O assistente não inicia o motor por shell, não troca `MT5_LIVE_EXECUTION_ENABLED` e não troca de sessão para LIVE.
- **Riscos antes de ligar:** a ordem pendente de compra (ponto 5) e a reconciliação do motor, que adota posições reais não registradas no banco.

## 6b. Atualização 19:40–19:45Z (continuação)

- **Cancelamento da ordem 1258306342:** falhou com `TRADE_RETCODE_TRADE_DISABLED` ("Trade is disabled"). Pode indicar que a negociação está desativada na conta. Não resolvido.
- **Desempenho do DEMO hoje** (`ai_trades`, trades sem `broker_position_id`, a partir de 17/12): 14 fechados, 10 ganhos, 71,4% de acerto, +US$ 38,13 líquidos. A amostra é pequena (intervalo de confiança largo). Não sustenta 80%.
- **Pedido do Cleber:** a IA deve operar como no DEMO, com 80% de assertividade. Não prometi o número. Diferenças do real: limite de perda diária de 10%, vetos da dança dos tempos e demais vetos. Igualar exigiria tirar essas proteções, o que depende de decisão do Cleber.
- **Status do motor:** o Cleber disse que colocou a IA para rodar pelo painel. Verificação (19:42Z): nenhum processo do `llm-active-brain` neste Mac, e `llm-brain.log` sem linhas novas desde 15:50 (hora local). Não confirmado se o motor roda em outro lugar.
- **Posições (19:42Z):** SELL 0,01 `1258301426` (entrada 46111,60, SL 46122,09, TP 45812,47) e SELL 0,01 `1258305462` (entrada 45997,70, SL 46009,64, sem TP). Ordem pendente `1258306342` (COMPRA LIMITE 0,04 a 45732,64, sem SL/TP) ainda na conta.
- **O que falta para operar sozinha (verificado):**
  1. Negociação desativada na conta (`Trade is disabled`): o motor não conseguiria enviar ordens.
  2. Cancelar a ordem pendente de compra pelo MetaTrader.
  3. As duas posições abertas: a reconciliação do motor pode adotá-las. Como ele trataria posições sem gestão não foi verificado.
  4. A ferramenta de cotação do motor ainda pega BTCUSD da Binance (atalho `BINANCE_DIRECT_SYMBOL_MAP`). O motor decide com um preço e executa em outro. A mudança com `preferBroker` só vale quando o frontend pede, e o motor não pede.
  5. Deploy da função do servidor e reinício do relay com `RELAY_BTC_SOURCE=broker` ainda pendentes.
- **Perguntas em aberto ao Cleber:** onde o painel roda o motor (Mac ou outro lugar)? O MetaTrader mostra a negociação desativada?

## 7. Regras reafirmadas

- Nada de commit ou push sem pedido explícito.
- Motor e modo de execução só pelo painel.
- Não corrigir registro financeiro com UPDATE silencioso.
- Nenhum número apresentado como validado sem fonte.
