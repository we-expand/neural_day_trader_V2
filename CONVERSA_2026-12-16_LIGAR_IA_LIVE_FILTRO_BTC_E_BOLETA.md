# Conversa 2026-12-16 — ligar a IA na conta real, filtro das posições de BTC e boleta recusada

Registro da conversa desta sessão (Claude Code), em ordem cronológica. Complementa
[CONVERSA_2026-12-16_LATENCIA_RELAY_GATE_DRAWDOWN_E_REANCORAGEM.md](CONVERSA_2026-12-16_LATENCIA_RELAY_GATE_DRAWDOWN_E_REANCORAGEM.md),
que cobre a parte de latência, do gate de drawdown e da reancoragem do pico.

Regra do projeto mantida em toda a sessão: nenhum commit, push ou migração feito por
Claude. Reinício do motor só com pedido explícito do Cleber.

## 1. Gravação da tela e posição DEMO no painel LIVE

- Explicado como gravar a tela do Mac para mandar os trades.
- Corrigido: posição DEMO aparecia no painel LIVE depois de conectar a corretora.
  Alterado `src/app/hooks/useApexLogic.ts`. Não commitado.

## 2. Ordens que oscilavam no Dashboard

- Pedido: só aparecem as posições realmente abertas na corretora, de forma estável.
- Feito: com a corretora conectada, o broker é o único escritor das posições.
  Ao conectar, ordens sem `brokerPositionId` são removidas. A reconciliação só escreve
  quando a conexão está desligada.
- Linha fantasma de 42.018,94: não existia no banco nem na corretora, estava no
  `localStorage`. Sumiu após a sincronização. Confirmado via Chrome: só as duas posições
  reais restaram no cache (`mt5-1257595191`, `mt5-1257614131`).

## 3. Multigráfico com toolbar e clique direito

- Pedido: 2 ou 4 gráficos com a mesma toolbar e menu do gráfico simples.
- Feito: modo `paneMode` em `ChartView.tsx` (props `paneInitialSymbol`,
  `paneInitialTimeframe`, `onPaneChange`). `MultiChartGrid.tsx` renderiza o `ChartView`
  completo em cada célula. Não testado na tela.

## 4. Latência e risco da IA

- Pedido: reduzir o delay entre MetaTrader e plataforma, "quase zero".
- Pedido: baixar o risco da IA, com backup do `.env`; depois voltar ao teto "Manter 0.10"
  de `MT5_MAX_RISK_PCT_PER_TRADE`.
- Medição, mediana 540 ms e p90 1,9 s, e a alteração do relay estão na conversa de latência
  acima.

## 5. Vídeo analisado

- Arquivo: `/Users/clebercouto/Downloads/WhatsApp Video 2026-12-16 at 13.12.45.mp4`.
  Mostra o painel LIVE com uma posição de BTC.
- Usado a skill `/watch` para analisar o vídeo.

## 6. Falhas de segurança antes de ligar a IA com dinheiro real

Alterado, sem commit:
- `llm-active-brain/src/liveExecution.ts`:
  - `canManageLivePosition(userId)` retorna `isUserBrokerConnected`. Não depende de
    kill-switch nem de breaker. `executeLiveClose` usa essa checagem.
  - `LivePosition` ganhou `stopLoss` e `takeProfit`.
  - `modifyLiveStopLoss(...)` envia `modifyPosition` à corretora e confere com
    `getLivePositions`. Se não confirmar, aciona o circuit breaker.
- `llm-active-brain/src/neuralBridge.ts`:
  - `closeMt5Position` executa o fechamento na corretora antes de gravar `CLOSED`. Se
    falhar, o trade continua `OPEN`.
  - `updateStopLoss` altera o stop na corretora antes do banco.
- `llm-active-brain/src/tools.ts`: o fechamento discricionário passa só por
  `closeMt5Position` (sem chamada dupla). Mensagem de erro: "Fechamento NAO confirmado na
  corretora... Posicao segue aberta." O import de `executeLiveClose` pode ter ficado sem uso.
  A verificar.
- `llm-active-brain/src/index.ts`: a reconciliação fecha com `brokerAlreadyClosed: true`.
- `streaming-relay/src/index.ts`: `LIVE_STATE_ACCOUNT_MIN_INTERVAL_MS` de 2000 para 500.
  O relay foi buildado e reiniciado. A atualização do `live_account_state` ainda sai a cada
  ~15–20 s, porque o gargalo é a cadência da MetaAPI.

Verificações: `tsc` em `src/` limpo; `npm run validate` na raiz com 37/37 OK.

Comando de commit entregue (não rodado por Claude):

```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add llm-active-brain/src/liveExecution.ts llm-active-brain/src/neuralBridge.ts llm-active-brain/src/tools.ts llm-active-brain/src/index.ts streaming-relay/src/index.ts && git commit -m "fix(live): fechamento mecanico e stop/breakeven chegam a corretora, com confirmacao"
```

Aviso dado: esses arquivos já tinham outras mudanças não relacionadas.

Não testado com posição real: fechamento mecânico, stop e breakeven na corretora.

## 7. Ligar a IA na conta real

- Pedido inicial do Cleber: ligar a execução real, com ressalva de que as falhas fossem
  resolvidas antes. Ele desligou, pediu para resolver primeiro e depois ligar.
- Pedido de reinício do motor: "Quero, tô ligando o motor, quero que você fique de olho."
- Feito: `MT5_LIVE_EXECUTION_ENABLED=true` e motor reiniciado. Backups em
  `llm-active-brain/`: `.env.bak-20261216-pre-risco-baixo` (com a flag em `false`),
  `.env.bak-20261216-pre-live-on` (antes de ligar a flag) e `.env.bak-20261216-pre-ignore`
  (antes do filtro).
- Em uma tentativa, o `.env` voltou a `false` na memória do processo. Resolvido matando o
  PID e deixando o watchdog religar.
- Um `cp` de backup foi feito no diretório errado na primeira tentativa, depois corrigido.

## 8. Filtro das 4 vendas de BTC

Problema: ao ligar a IA, a reconciliação ia adotar as 4 vendas de BTC da corretora, porque
o motor só adota posição real quando há alguma posição real em `ai_trades`
(`expectedLive.length === 0` faz `continue`).

- Decisão do Cleber: essas posições ele administra sozinho. A IA não deve tocá-las, e a
  cesta da IA não deve ter BTC.
- Feito: variável `MT5_IGNORE_EXTERNAL_BROKER_IDS=1257641028,1257644139,1257644142,1257659110`
  no `.env`. Em `src/index.ts`, `unexpectedOnBroker` exclui esses IDs.
- Feito: `ai_user_config` do Cleber (user `aeb3ec15-f660-4775-856b-2a04b20f4592`) com
  `activeAssets = ["SOLUSD","XETUSD","EURUSD","US30","NAS100","SPX500","GER40","XAGUSD"]`.
  BTCUSD removido.
- Motor reiniciado com 1 processo. Ciclo 1 confirmado no log com a cesta nova, sem BTC.

Pendente: confirmar que a IA não adota as 4 posições (checagem por ID).

## 9. Boleta recusada e gate de drawdown

Sintoma: Cleber não conseguia empurrar ordens pela boleta. As ordens precisam entrar e
sincronizar com o MetaTrader automaticamente.

Diagnóstico: o gate de drawdown do servidor (`validateTradeRisk`, em
`/broker/execute`) recusa toda ordem de abertura.
- `peakEquity` guardado: 142,99. Saldo ~50, equity 58–64, drawdown ~62–65%, limite 35%.
- Mensagem exibida: "Ordem recusada pela corretora — Validação de risco: Drawdown
  excedido". O texto "pela corretora" está errado. A recusa é do gate da própria
  plataforma. Correção de texto pendente, não feita.
- Esse gate também bloqueia a IA (mesmo caminho). A causa mais forte para a IA não abrir
  posição, mas não confirmada nos logs do motor. Há vetos de qualidade normais também.

Opção recomendada e decisão:
- Cleber disse "Agora não" para reancorar o pico numa primeira vez.
- Depois autorizou: "Sim, reancorar". Feito via SQL em `kv_store_1dbacac6`
  (`risk-config:aeb3ec15-…`): `peakEquity` 142,99 → 64,48. Demais campos iguais.
- Regra registrada na memória (`feedback_reancorar_pico_no_aporte.md`): após cada aporte
  confirmado pelo Cleber, `peakEquity` pode ser reancorado no patrimônio atual. "Zerar o
  processo" ainda não está definido (pico, `dailyStartBalance` ou reinício do motor).

Não confirmado ainda: se a boleta e a IA voltaram a operar com ordem real. Também não se
sabe se o servidor mantém essa config em cache.

## 10. Posições de BTC na corretora

Última leitura (~15:16 BRT):
- Saldo US$50,04, equity US$58,14.
- 4 vendas BTCUSD, 0,01 lote cada, sem stop e sem alvo. Entradas 42.937,21 / 42.840,91 /
  42.845,12 / 42.606,97. Lucro flutuante somado ~+8,05.
- Não estão em `ai_trades`. Administradas pelo Cleber, a IA não as toca.
- Posições anteriores (venda 42.910,94, compra 42.808,89) saíram. Sem registro de quem fechou.

## 11. Estado do motor ao fim da conversa

- 1 processo. `MT5_LIVE_EXECUTION_ENABLED=true`.
- Sessão `3d863649-4092-4abc-8d5a-2f7a1e204fb5` RUNNING.
- Posição DEMO simulada: XETUSD SHORT (1312,38, sem id de corretora).
- Ativos com feed travado ou fechado: XETUSD (mesmo preço repetido), GER40, SPX500, NAS100
  e SOLUSD.
- Tentativas de abertura recentes (BTCUSD e XAGUSD) foram bloqueadas por filtros técnicos
  (padrão de candle, estocástico, R:R, suporte próximo).
- Nenhuma abertura real na corretora desde o último reinício. Sem
  `createMarketBuyOrder`/`createMarketSellOrder` em `broker_order_executions` desde
  04/11/2026.

## 12. Pendências

1. Confirmar, com ordem real pequena, que a boleta e a IA abrem e sincronizam com o MT5.
2. Testar fechamento mecânico, stop e breakeven na corretora com posição real.
3. Confirmar que a IA não adota as 4 posições de BTC (filtro por ID).
4. Corrigir o texto "Ordem recusada pela corretora" para dizer que é o gate de risco da
   plataforma (código, não feito).
5. Definir o que "zerar o processo" significa no próximo aporte.
6. Verificar se o `executeLiveClose` ficou sem uso em `tools.ts`.
7. Investigar feed travado de XETUSD, GER40, SPX500 e NAS100.
8. Latência: medição ponta a ponta com o MetaTrader lado a lado ainda não feita (ver
   conversa de latência).
9. Commit das mudanças (comando na seção 6), a critério do Cleber.
10. `CLAUDE.md` está desatualizado: não menciona o motor com live ligado nem o filtro de
    IDs. Atualizar só se o Cleber pedir.

## 13. Regras respeitadas nesta conversa

- Nenhum commit, push ou migração feito por Claude.
- Reinício do motor e do relay só com autorização explícita.
- Ligar/desligar `MT5_LIVE_EXECUTION_ENABLED` só com confirmação.
- Reancoragem do pico só com autorização explícita ("Agora não" e depois "Sim, reancorar").
- Posições de BTC da corretora não foram mexidas.
- Nenhum segredo exibido nas respostas.
