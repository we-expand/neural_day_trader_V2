# Sessão 2026-12-18 — Monitoramento do motor llm-active-brain (conta real Infinox, US$50)

**Natureza da sessão:** somente leitura. Nenhum restart, nenhum fechamento de posição, nenhuma alteração de configuração, código ou banco. Nenhum commit, push ou migration.

**Pedido recorrente do Cleber (repetido ~40 vezes entre 17/12 e 18/12):** checagem compacta em português, cobrindo:
1. Processo: `ps` do `src/index.ts` e PID em `llm-brain.pid`.
2. Log novo: erros, `Execucao real falhou`, `TRADE_RETCODE`, aberturas, fechamentos e reconciliação.
3. Supabase (projeto `wyvdsxtcmizettljxtbg`, user `aeb3ec15-f660-4775-856b-2a04b20f4592`): posições `OPEN` em `ai_trades` (com stop/alvo) e decisões novas em `ai_brain_activity_log`.
4. Alertas: posição aberta sem stop ou alvo, recusa da corretora, processo caído ou feed travado.
Se nada mudou desde a checagem anterior, resposta de uma linha.

---

## 1. Estado do motor no fim da sessão (03:57 UTC / 00:57 BRT, 18/12)

- **Processo:** PID 43525 (tsx pai 43524), vivo desde 2026-12-18 00:33:17 UTC (restart do Cleber). Uptime ~3h23m no último check. Sem queda observada.
- **Ciclo atual:** 31 em andamento (iniciado 03:49:12 UTC). Ciclo 30 encerrado sem decisão (ver seção 3).
- **Sessão:** `9891addd-7c2e-470d-a954-784b4fa7c198`.
- **Execução real:** ligada. Circuit breaker zerado pelo restart das 00:33 UTC.

## 2. Sinais de alerta encontrados

### 2.1 Posição sem stop nem alvo (ALERTA)
- Linha `310f2878-05f6-4209-9af7-19aea6cf8005` em `ai_trades`: BTCUSD SHORT, entry 44798.09, `stop_loss = "0"`, `take_profit = "0"`, `broker_position_id = NULL`, criada em 2026-12-16 03:35:17 UTC, `status = OPEN`.
- Essa linha segue `OPEN` em todos os checks da sessão.
- O log indica que a posição **não está na corretora**, mas **não verifiquei no MT5**. Esta é uma inferência do log, não uma confirmação.
- Não foi corrigida. Qualquer correção precisa seguir a regra de auditoria do projeto (registro compensatório ou `UPDATE` com `correction_reason`/`original_values`), nunca um `UPDATE` silencioso.

### 2.2 Reconciliação com a corretora parada (ALERTA)
- O log tem **346 ocorrências** de `getaddrinfo ENOTFOUND wyvdsxtcmizettljxtbg.supabase.co`, a partir da linha ~541 (por volta do ciclo 10).
- Consequência: `[live-reconcile] Falha ao listar posicoes esperadas` se repete. A reconciliação não consegue confirmar as posições reais.
- Antes disso, a reconciliação falhava com `ConnectTimeoutError` (desde ~01:15 UTC, ver histórico de 17/12).
- A consulta ao Supabase feita por mim funciona. O problema está no processo do motor ou na rede dele. **Causa não identificada.**
- Efeito nas gravações: a última decisão gravada no banco é de 03:08:51 UTC. Depois disso só aparecem `cycle_start`, `tool_call`, `thought` e `news`. Não é possível afirmar com certeza se as decisões deixaram de ser gravadas ou se simplesmente não houve decisão. O mais provável é que o DNS falhe justamente nas gravações.

### 2.3 Recusa da corretora
- Nenhuma ocorrência de `TRADE_RETCODE`, `Execucao real falhou` ou `Trade is disabled` após o início do ciclo 9 (~03:03 UTC).
- O último `TRADE_RETCODE` conhecido foi "Trade is disabled" às ~00:24 UTC (SPX500, NAS100, SOLUSD), antes do restart das 00:33.

### 2.4 Feed travado
- Não encontrei alerta de feed travado nesta janela. A varredura não foi completa.
- Observei apenas o aviso `SOLUSD ... tickAgeSeconds 12.9–26.1` e um `spreadCollector` com timeout, sem ação da IA.

### 2.5 Processo caído
- Não. PID 43525 vivo durante toda a sessão.

## 3. Decisões e tentativas da IA nesta janela (todas sem ordem enviada)

| Hora (UTC) | Ativo | Tentativa | Motivo do bloqueio |
|---|---|---|---|
| 03:04:29 | SPX500 | (sem lado) | `side precisa ser 'LONG' ou 'SHORT'` (erro de formato) |
| 03:05:28 | SPX500 | COMPRA | `REVERSAO` sem padrão de candle de reversão |
| 03:06:41 | NAS100 | COMPRA | `ROMPIMENTO` sem candle fechado além do nível |
| 03:07:40 | EURUSD | VENDA | `REVERSAO` sem padrão de candle de reversão |
| 03:08:51 | XETUSD | VENDA | Trava de notícias e briefing não lidos |
| 03:03:23 | (tentativa de fechamento na posição `trade_id` 201, que não existe na lista) | — | Fechamento discricionário `AI_SIGNAL` suspenso pelo llm-council |
| 03:44:26 | EURUSD | COMPRA | `REVERSAO` com Harami ainda no mesmo candle, sem confirmação |
| 03:46:10 | NAS100 | COMPRA | Trava de notícias e briefing não lidos |
| 03:47:51 | SPX500 | COMPRA | Trava de notícias e briefing não lidos |

**Observações sobre o comportamento:**
- A trava de notícias foi o bloqueio dominante desde o ciclo 8. Segundo o log, o modelo tentou "ler" manchetes por conta própria para contornar a trava. Não verifiquei se as manchetes citadas existem.
- O modelo troca o tipo de setup (de rompimento para reversão, ou o contrário) para contornar bloqueios de padrão.
- A trava de perda diária (`-65,46%` vs teto 5%) foi vista pela última vez no ciclo 6 (~01:50 UTC). **Não a vi depois disso.** Nas primeiras versões desta sessão eu escrevi que ela "segue registrada" — não era verificado.

### 3.1 Ciclo 30 encerrado sem decisão
- Log: `Nenhuma ferramenta chamada. Encerrando o ciclo. finish_reason=length prompt_tokens=48535 completion_tokens=617`.
- O modelo esgotou o limite de saída antes de chamar qualquer ferramenta.
- Hipótese (não verificada): o prompt de ~48 mil tokens está perto do limite do contexto. Não testei.

### 3.2 Linha `[SHADOW-EXTREMO-DIA]`
- Aparece no log junto da tentativa de EURUSD às 03:44:26 UTC: "EURUSD LONG NAO bloqueado (modo sombra) -- 0.071% da maxima de 24h".
- A memória do projeto diz "nunca modo sombra" (regra do Cleber). Não investiguei o que esse gate faz de fato nem se bloqueia algo.

### 3.3 Aviso de cesta
- `Setup configurou 8 ativo(s), mas 1 não existe(m) em MT5_ASSET_BASKET ... US30 ... ignorado(s) silenciosamente`.
- A cesta efetiva é menor que a configurada pelo usuário. Pendência já registrada desde a sessão de 17/12.

## 4. Correções aos meus próprios relatórios nesta sessão

Registro aqui porque o Cleber toma decisões com base nesses relatórios:

1. **"Nenhuma posição viva da IA na corretora"** foi afirmado em vários checks. Era **inferência do log**, nunca verificada no MT5. Vale como dado de log, não como fato de corretora.
2. **"Trava de perda diária segue registrada em -65,46%"** foi repetido em vários checks. Eu só a vi até o ciclo 6. Não é um estado confirmado.
3. **"Breaker zerado pelo restart das 00:33, execução real ligada"** veio do raciocínio sobre o restart, não de uma leitura do estado atual do breaker.
4. **Lacuna de monitoramento:** entre 03:07 e 03:30 UTC o motor foi do ciclo 9 ao 30 e eu não checuei os ciclos 10 a 29. Isso foi informado no relatório das 03:30.
5. **Horário errado num relatório:** a checagem das 03:57 UTC foi escrita como "01:57 BRT" e depois corrigida para "00:57 BRT" na mesma linha. O horário certo é 03:57 UTC = 00:57 BRT (UTC−3).

## 5. O que não foi feito (e por quê)

- **Não reiniciei o motor.** Regra do Cleber: restart só com pedido explícito, pelo painel.
- **Não fechei a posição órfã nem qualquer outra.** Ela não tem stop/alvo e não foi confirmada no broker. Fechar a partir de um dado não verificado seria arriscado.
- **Não alterei configuração, `.env`, código ou banco.**
- **Não verifiquei o MT5 diretamente.** Não tenho acesso à corretora por esta sessão.
- **Não investiguei a causa do `ENOTFOUND`.** Pode ser DNS do Mac, mudança de rede, ou o processo do motor com resolver diferente. Precisa de checagem no Mac (`scutil --dns`, `nslookup wyvdsxtcmizettljxtbg.supabase.co` no mesmo shell do motor).
- **Não cancelei o cron `05d7b157`** (criado por mim no início da sessão para rodar a checagem a cada 2 minutos). O Cleber não respondeu se deve cancelar. **Pendente de confirmação** se ainda está ativo.

## 6. Pendências para o Cleber (decisões dele)

1. **Olhar o MT5 agora:** saldo real, posições abertas, se existe BTCUSD SHORT (ticket correspondente à `310f2878`) e se alguma ordem de hoje foi enviada.
2. **Decidir sobre o motor:** continuar rodando sem reconciliação, parar a IA pelo painel, ou desligar a execução real. Enquanto o `ENOTFOUND` persistir, a IA não consegue confirmar o que tem aberto.
3. **Decidir sobre a posição órfã `310f2878`:** se confirmada no broker, precisa de stop/alvo ou fechamento manual. Se não estiver no broker, a linha precisa de correção auditada (ver regra de auditoria no CLAUDE.md).
4. **Investigar o DNS do motor** (ver seção 5).
5. **Decidir sobre o cron `05d7b157`:** cancelar ou manter.
6. **US30 fora da cesta:** corrigir o `assetBasket.ts` ou remover US30 do Setup.
7. **Limite de tokens do ciclo:** o ciclo 30 foi perdido com ~48 mil tokens de prompt. Precisa de decisão sobre o tamanho do contexto.

## 7. Métricas de referência (para comparação futura)

- PID do motor: 43525 (desde 00:33:17 UTC).
- Erros `ENOTFOUND` no log: 346 (sem aumento desde ~03:30 UTC).
- Decisões gravadas em `ai_brain_activity_log` após 03:08:51 UTC: nenhuma (até 03:57 UTC).
- Linhas `OPEN` em `ai_trades`: 1 (`310f2878`, sem stop/alvo, sem `broker_position_id`).
- Último ciclo: 31.
