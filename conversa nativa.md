# Conversa nativa: ADAUSD congelado, conta de feed e preço da corretora (19–20/12/2026)

Registro fiel do que foi discutido e feito. O começo da conversa foi resumido pelo sistema, então esta versão é um resumo organizado, não a transcrição literal de tudo.

## 1. Pedido e sintoma

- Pergunta inicial: o sinal do ADAUSD está real, batendo na API?
- O gráfico do ADAUSD (15m) ficou parado em 0,1305 por cerca de 15 minutos. Último candle às 20:45 BRT, badge DEMO.
- O usuário está posicionado em ADA com dinheiro real e pediu para resolver o problema sem mexer na conta.

## 2. Diagnóstico

- A conta MetaAPI `bb99f865` é dedicada ao usuário (réplica em backup-new-york). Quatro consumidores dividem essa mesma conta:
  - o relay, que assina cerca de 9 símbolos para streaming;
  - o servidor, que em `/mt5-prices` chama a corretora com `keepSubscription=true`, criando uma assinatura persistente por símbolo;
  - o front, com polling de 10 s em vários componentes;
  - o motor, com cotações, candles e amostras de spread.
- Logs do relay: "Market data subscriptions ... downgraded ... removed subscriptions: ticks". Dezenas de milhares de linhas desde 03/12, muitas delas para ADA.
- Quando a assinatura é rebaixada, o servidor devolve o último preço. Antes desta sessão, o campo `timestamp` era preenchido com "agora" quando a corretora não informava a hora. Por isso o gráfico parecia ao vivo.
- Posições reais de ADA na conta da Infinox:
  - SHORT 0,01 lote (ticket 1258880697), aberta às 22:37 UTC;
  - SHORT 1,00 lote (ticket 1258881339), aberta às 23:46 UTC a 0,1305. Quem abriu essa posição de 1 lote não foi identificado.
- Não fechei nenhuma posição e não alterei nada na conta.

## 3. Propostas e decisões

- "Aplicar a opção A" (reduzir os símbolos do relay): não resolve, porque a pressão vem das outras chamadas à mesma conta.
- Plano de 6 passos apresentado:
  1. confirmar que a MetaAPI aceita duas contas no mesmo login;
  2. criar uma conta de feed só para cotações;
  3. dividir o relay em duas conexões (cotações e conta real);
  4. trocar `METAAPI_ACCOUNT_ID` no Supabase por essa conta;
  5. validar preço contra a Binance;
  6. ter um rollback.
- Passo 2 (criar a conta de feed): não fiz. Criar a conta exige o login e a senha do MT5 da corretora, e isso é do usuário. Orientei o formulário: servidor `InfinoxLimited-MT5Live`, senha de investidor se oferecida, detecção automática de configurações ligada, perfil de provisionamento desligado, sem link para usuário final, nome "Feed de cotações - Infinox LIVE", caso de uso "Forex API" apenas.
- O usuário recusou a conta extra por falta de orçamento: "a gente não tem budget para isso". Passamos para soluções sem custo de MetaAPI.

## 4. O que foi feito no código

- **Passo 3 (relay), feito mas não carregado:** `streaming-relay/src/index.ts` aceita `RELAY_FEED_ACCOUNT_ID` opcional. Sem a variável, o comportamento é idêntico ao anterior. O processo não foi reiniciado.
- **Passo 4 (trocar o segredo), bloqueado:** `METAAPI_ACCOUNT_ID` é lido em seis pontos do servidor (`/mt5-prices`, `/mt5-candles`, `/mt5-candles-history`, `/mt5-check` em dois pontos e `/broker-tick`). Todos são de cotação, candle ou diagnóstico. Nenhuma rota de conta, posição ou ordem usa essa variável.
  - O usuário rodou o comando com o placeholder literal `<ID_FEED>`. O zsh não aceitou e o segredo não mudou. O deploy rodou com "No change found". O servidor segue com `bb99f865`.
- **Passo 1 (hora real do tick):**
  - Servidor (`supabase/functions/server/index.ts`, rota `/mt5-prices`): novo campo `tickTime` com a hora real do tick da corretora, ou `null` quando ela não informa. O campo `timestamp` continua igual.
  - Front (`src/app/services/RealMarketDataService.ts`): novo campo `quoteTime` nos preços da MetaAPI, função `quoteAgeSeconds(data)`, nos três pontos que montam preço da MetaAPI. O `timestamp` não mudou.
  - A mudança do servidor entrou no commit `6e80e5145` ("feat(settings): chave MetaAPI salva no servidor…"), já no `origin/dev`, sem commit próprio.
  - Verificação de tipos: o `tsc` do projeto mostra 556 erros, nenhum no arquivo editado. Não comparei com uma linha de base de antes da mudança.

## 5. Checagem ao vivo

- Às 02:19 UTC a MetaAPI respondeu HTTP 429 para ADAUSD e EURUSD. A conta compartilhada ainda estava limitada.
- BTCUSD voltou com `tickTime: null`, o que é esperado: o BTC é cotado pela Binance direta, e esse caminho não devolve o campo. Por isso ele não serve de controle.
- Resultado: inconclusivo. Ainda não sei se `tickTime` envelhece quando o preço congela.

## 6. Publicação (fica com o usuário, pelo CLAUDE.md)

- Commit e deploy não foram feitos por mim. Comandos entregues:
  - deploy do servidor: `supabase functions deploy server`
  - commit e push do front: `git add src/app/services/RealMarketDataService.ts`, commit com a mensagem "feat(preco): quoteTime do tick da corretora e quoteAgeSeconds", depois `git push`.
- Ordem recomendada: deploy do servidor antes do push do front.

## 7. Pendências em aberto

1. Publicar o servidor e o front (usuário).
2. Confirmar que `tickTime` envelhece durante um congelamento, quando o limite da MetaAPI sair (Claude faz a checagem a pedido).
3. Aviso visual de preço parado no gráfico. Precisa considerar mercado fechado (CFD no fim de semana), senão gera falso alarme.
4. Cripto via Binance direta para reduzir a pressão na conta MetaAPI. Depende da decisão do usuário sobre roteamento de cripto. Execução continua na Infinox.
5. Posição de 1 lote em ADA (ticket 1258881339): não foi identificada a origem e não verifiquei se há stop protegendo a posição.
6. Carregar o relay com o passo 3 só se houver conta de feed, o que está descartado por custo por enquanto.
7. Nada foi fechado, nenhuma posição foi alterada e nada foi commitado ou publicado por mim nesta conversa.
