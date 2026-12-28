# Sessão 2026-12-22 — gráfico do XAUUSD, 429 da MetaAPI, redução de chamadas e conexão LIVE

> Registro fiel da conversa, em forma de resumo cronológico: pedidos, achados com números, decisões, o que foi alterado e o que ficou pendente. A saída bruta das ferramentas não foi copiada na íntegra.

## Pedidos do Cleber, em ordem

1. **"O gráfico do XAUUSD não está aparecendo!"**
2. **"Reduzir chamadas"** (à MetaAPI).
3. **"Só o passo 1"** (sobre o plano de redução).
4. Print da tela de conexão MT5 com "Erro ao conectar / Erro desconhecido ao conectar" + console colado. Pedido implícito: fazer a conexão LIVE funcionar.
5. **"Pode deixar"** (sobre a correção de conexão ainda não publicada).
6. **"Restart LLM."**
7. **"Salva toda essa conversa no arquivo .md."** (este arquivo)

## 1. Diagnóstico do gráfico do XAUUSD

**Sintoma:** gráfico do XAUUSD vazio.

**Causa imediata:** a conta MetaAPI compartilhada da plataforma estava com limite de requisições (HTTP 429) e com respostas 504. O XAUUSD depende só dela, então sem resposta da MetaAPI não há velas.

**Evidências (consultas ao vivo, somente leitura):**
- `/mt5-candles-history` para XAUUSD, EURUSD, NAS100 e XAGUSD: todos falharam com "MetaAPI falhou após 3 tentativas — não há dado real disponível". Repetido após ~75 s, mesmo resultado.
- `/mt5-prices` para XAUUSD e EURUSD: `HTTP 429` em ambos.
- BTCUSD continuava respondendo, porque é roteado pela Binance.

**Caminho do código:** em [market-service.ts](src/app/services/market-service.ts:80), XAUUSD cai no ramo `forex` (a checagem de `USD` vem antes de `XAU`) e segue para a MetaAPI. Sem resposta, `fetchCandles` retorna `[]`.

**Não é regressão de hoje:** os commits de 20/12 (`26133a231`, `773d9a987`, `2650d02b9`, `aeef1cd4e`) mexem em cor, desenho, Binance de cripto e `atr.ts`. Nenhum toca o caminho de velas de ouro.

**Motor sob pressão:** [llm-brain.log](llm-active-brain/llm-brain.log) tinha 79 linhas com 429 desde o começo do dia. Na última volta do ciclo, BTCUSD, XETUSD e SOLUSD voltaram `stale` após 9–25 s.

**Não confirmado:** não vi o gráfico na tela (o alias `dev` pede login). Também não confirmei se o tick do XAUUSD voltou: o último tick no log era de 18/12 21:56 UTC, e o ouro reabriu no domingo à noite.

**Pergunta feita:** reduzir as chamadas do motor agora, ou esperar o limite liberar?

## 2. Redução de chamadas

### Medição (logs de Edge Functions do Supabase, 01:30–02:55 UTC, ~85 min)

Identificação de origem: `request.headers.user_agent = 'node'` é o motor; o resto é navegador ou outros clientes.

| Rota | Motor | Outros (navegador) |
|---|---|---|
| `/mt5-prices` | 2.452 (~29/min) | 2.947 (~35/min) |
| `/mt5-candles` | 1.248 (~15/min) | — |
| `/mt5-candles-history` | — | 211 |
| `/broker/credentials/status` | — | 1.511 (~18/min) |
| `/broker/execute` | — | 1.255 (~15/min) |

**Conclusão:** o navegador é a maior parte do tráfego sobre a conta MetaAPI, não o motor.

### Mapa de pollers

**Motor** (`llm-active-brain/src`):
- `index.ts`: watchdog de stop a cada 1 s (em posições abertas, com `primeQuotes` em lote); reconciliação de posições a cada 15 s; job de abertura de NY a cada 5 s.
- `watcher.ts`: `primeQuotes` da cesta inteira a cada 20 s.
- `atr.ts`: cache de velas por timeframe (1m 10 s, 5m 45 s, 15m 60 s, 1H 90 s, 4H 120 s); velas profundas 30 s–5 min; SMA200 30 min.
- `spreadCollector.ts`: a cada 5 min.
- `deskStore.ts`: job de desfecho a cada 5 min.

**Navegador** (`src/app/`):
- `MiniCharts.tsx`: `mt5-prices` a cada 10 s.
- `useMT5Prices.ts`: a cada 10 s (uso exato não confirmado).
- `TradingContext.tsx`: checagem de posições a cada 3 s (leitura REST limitada por `nextRestAt`).
- `BrokerLinkBadge.tsx`: a cada 10 s, só montado no ticket quando em LIVE.
- `ChartView.tsx`: a cada 5 s, mas só com o modal de busca de ativos aberto.

**Não atribuído:** os ~35 `mt5-prices` por minuto do navegador não foram todos atribuídos a um componente.

### Passo 1 (proposta inicial) — não aplicado

A proposta foi desligar `BtcPriceDebug` e `LiveTradingTest` e subir `PriceValidationStatus` e `BrokerConnectionStatus` para 10–15 s. Verificação:
- `BtcPriceDebug`: desligado por `SHOW_BTC_DEBUG = false` ([MarketScoreBoard.tsx:55](src/app/components/dashboard/MarketScoreBoard.tsx:55)). Não roda.
- `LiveTradingTest`: comentado em [App.tsx](src/app/App.tsx:41). Não roda.
- `PriceValidationStatus`: não é importado em lugar nenhum. Não roda.
- `BrokerConnectionStatus`: montado no cabeçalho, mas só faz checagens locais. Não chama a MetaAPI.

Portanto nenhuma mudança de código foi feita neste passo. Erro da proposta: listei componentes que não geram carga.

**Pendente:** decidir se `MiniCharts` e `useMT5Prices` sobem de 10 s para 30 s. Isso afeta a defasagem dos preços exibidos. Não foi aprovado.

**Motor (passo 2, não aprovado):** TTL de velas 1m e 5m e intervalo do watcher. Exige reinício. Watchdog de stop e reconciliação não devem ser afrouxados sem decisão explícita.

## 3. Conexão LIVE falhando ("Erro desconhecido ao conectar")

**Sintoma (print + console):** o botão "Conectar ao MT5" mostrava "Erro desconhecido ao conectar". O console tinha:
- `MT5 Validator não inicializado. Forneça token e accountId.`
- `Falha ao conectar ao Market Data Context`
- `/broker/execute` com 502 e `MetaApi HTTP 504` em `getAccountInfo`.
- Ruído irrelevante: CORS do manifest do Vercel SSO e chamadas Binance bloqueadas.

**Causa:** em [MT5PriceValidator.ts](src/app/services/MT5PriceValidator.ts), `getMT5Validator` só criava o validador se recebesse `token` e `accountId` não vazios. Desde a Fase 1 (commit `3ef04ddd0`, 05/07), o token não sai do servidor e o `connect()` só consulta o status no backend. Mas `MarketDataContext.connect('', '')` ainda exigia strings não vazias. Resultado: lançava, virava `false`, e a boleta mostrava "Erro desconhecido". A reconexão automática usava o mesmo caminho, então também falhava.

**Correção:** `if (!globalValidator && token !== undefined)`. Chamadas sem argumento continuam lançando se nunca criaram o validador, porque [DataSourceHealthDashboard.tsx](src/app/components/system/DataSourceHealthDashboard.tsx) depende disso para detectar "não conectado".

**Verificação:** `tsc --noEmit` sem erros novos nos arquivos tocados. Total de 556 erros, todos anteriores à mudança. Não testei a conexão real no navegador (login do alias `dev` e conta real).

**Estado do commit (importante):** a mudança foi commitada como `7dab78e76` em `dev`, por `we-expand`, às 00:26 BRT, com a mensagem que eu havia sugerido. Eu não executei `git commit` nesta sessão. O `git status -sb` mostra `dev...origin/dev` sem "ahead", então parece já estar no remoto. Não verifiquei o push diretamente.

**Ainda pode falhar:** após conectar, a boleta busca o saldo via `/broker/execute`. Com a MetaAPI retornando 504/429, essa etapa pode mostrar erro mesmo com a conexão corrigida.

## 4. Reinício do motor

Pedido: "Restart LLM."

**Decisão:** não reiniciar por shell. A regra registrada em memória (`feedback_controle_motor_so_pelo_painel`, 17/12) diz que ligar, desligar, trocar modo e reiniciar a IA é feito pelo painel, no modo usuário. Orientação: usar o botão de reinício do painel da IA no alias `dev`.

**Aviso dado:** `llm-active-brain/src/config.ts` e `llm-active-brain/src/tools.ts` estão modificados e sem commit no working tree (vindos de sessões anteriores, não desta). Um reinício carrega esse código na conta real. Não foi confirmado se o Cleber quer que entrem agora.

**Resultado:** o reinício não foi feito por mim. Ele ficou com o Cleber, pelo painel.

## Arquivos alterados nesta sessão

- [src/app/services/MT5PriceValidator.ts](src/app/services/MT5PriceValidator.ts) — correção da guarda de `getMT5Validator`. Já commitada em `7dab78e76`.

Nenhum arquivo de motor (`llm-active-brain/`) foi alterado nesta sessão. Nenhum reinício foi feito. Nenhum commit foi feito por mim.

## Pendências

1. **Redução de chamadas do navegador:** decidir se `MiniCharts` e `useMT5Prices` sobem de 10 s para 30 s. Não aprovado.
2. **Redução de chamadas do motor (passo 2):** TTL de velas 1m/5m e intervalo do watcher. Depende de autorização para reinício pelo painel. Watchdog de stop e reconciliação ficam como estão sem decisão explícita.
3. **Gráfico do XAUUSD:** confirmar na tela quando a MetaAPI voltar a responder (sem 429/504). Se o ouro continuar vazio com a MetaAPI estável, investigar o caminho de velas de ouro.
4. **Conexão LIVE:** testar no alias `dev` com login. Se a etapa de saldo falhar com 504/429, tentar de novo mais tarde.
5. **Motor com código não commitado:** `llm-active-brain/src/config.ts` e `llm-active-brain/src/tools.ts` no working tree. Decidir antes de qualquer reinício.
6. **Reinício do motor:** feito pelo painel, pelo Cleber. Não feito nesta sessão.
7. **Working tree:** `src/app/contexts/TradingContext.tsx` também está modificado e sem commit, de antes desta sessão. Não é desta mudança.
