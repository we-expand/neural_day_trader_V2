# Sessão 2026-12-20 — Conta real sem ordens da IA, permissão da corretora e trades sem ordem

> Registro desta sessão. Nada foi alterado no motor, no `.env`, no banco nem nas ordens manuais de BTC. Não houve commit.

## 1. Pedido

O Cleber pediu que a IA (LLM Brain, conta real Infinox) esquecesse as 2 ordens manuais de BTC que ele abriu e operasse normalmente, com checagem a cada 2 minutos. A IA nunca tinha conseguido emitir uma ordem real.

## 2. O que foi feito

- **Checagens a cada 2 min** (job de cron da sessão, `47a31010`), cada uma só de leitura: `ps` para confirmar um único processo `src/index.ts`, leitura das linhas novas de `llm-brain.log` e busca por ciclos, `open_position`, erros de cotação e rate limit. Rodaram entre 12:18 e 12:34. Cancelado às ~12:36 a pedido do Cleber.
- **Processo do motor:** único (PIDs 86318/86319, desde 12:11). Não foi reiniciado.
- **Investigação do motivo de nenhuma ordem:** leitura de logs, código e banco. Ver seção 4.

## 3. Estado observado

### Motor
- Ciclos 1 a 5 concluídos sem abertura. Lista de posições da IA sempre vazia (`{"positions":[]}`), o que bate com o filtro `MT5_IGNORE_EXTERNAL_BROKER_IDS` (4 IDs).
- Tentativas de abertura de BTCUSD SHORT: ciclo 1 (tamanho "forte") e ciclo 5 (tamanho "normal"). As duas foram recusadas pela corretora com `Trade is disabled (TRADE_RETCODE_TRADE_DISABLED)`. O motor registra `tradeAllowed=false`, mas isso é só aviso no código (`tools.ts`, ~linha 3165); quem bloqueia é a corretora.
- Cotações indisponíveis (stale) com frequência: XETUSD, DOGUSD, ATMUSD, TRXUSD, UNIUSD. XRPUSD, BNBUSD, SOLUSD e BTCUSD cotaram normalmente. XRPUSD com spread de ~2,6%.
- Modelo principal (`nemotron-3.5-super-vl-120b-a12b`) deu 429 várias vezes; houve failover para `nemotron-3.5-lightning-30b-a3b` e volta ao principal às 12:30.
- Coletor de spread: `tick BTCUSD invalido (HTTP 429)` e `fetch failed`.
- Ativos com tick obsoleto de 18/12 (US30, NAS100, UKOUSD, EURUSD, XAUUSD, SPX500): mercado fechado, fora da cesta cripto.

### Conta na corretora (leitura de `live_account_state`, 15:38 UTC = 12:38 local)
- `tradeAllowed: false`
- Saldo US$ 12,83; equity US$ 11,69; margem usada US$ 2,31; margem livre US$ 9,38; nível de margem 506%
- Alavancagem 1:1000; modo de margem `RETAIL_HEDGING` (hedging, então as vendas manuais não se somam às ordens da IA)
- Tipo `ACCOUNT_TRADE_MODE_REAL`, corretora Infinox

### Painel da Infinox (captura de tela, 12:52 local)
- Saldo US$ 9,87; patrimônio US$ 9,63; PL flutuante −US$ 0,24
- Margem US$ 4,64; margem livre US$ 4,99; nível de margem 207,54%
- Tem senha de plataforma e senha de investidor cadastradas. A tela não mostra qual delas o app usa.
- Queda de saldo de ~US$ 3 entre 12:38 e 12:52 (de 12,83 para 9,87). Como saldo só muda com ordem fechada, isso indica fechamento realizado com perda. O Cleber disse "fui eu que fechei"; falta identificar qual posição.

## 4. Investigação do motivo de nenhuma ordem

### Descartado
- **Margem insuficiente:** margem livre de US$ 9,38 e nível de margem de 506%. Não é a causa.
- **Gate de risco ou limite de perda diária:** a ordem chega à corretora e é recusada por ela, então esses gates não são a causa. Há uma observação de 20/12 às 9:55 sobre gate de risco com perda diária de 58%; não foi confirmada como causa ativa.
- **Modo netting:** a conta é hedging, então as posições manuais não se misturam com as da IA.
- **Código do motor:** não encontrei nada que gere `TRADE_DISABLED` por conta própria. A mensagem vem da corretora, passando pelo `/broker/execute` (`supabase/functions/server/index.ts`, ~linha 1829), que só aceita códigos de sucesso do MT5.

### Hipótese principal (não confirmada)
- A conta aparece com `tradeAllowed=false` desde o início desta sessão. A conexão de credenciais da corretora foi criada em 20/12 às 00:33 UTC e atualizada às 15:39 UTC.
- Desde 17/12 não há ordem real da IA confirmada pela corretora (última com `broker_position_id` em 17/12 às 23:32 UTC). Antes disso houve várias.
- Se a conexão do app foi feita com a **senha de investidor** (somente leitura), a corretora recusa ordens com exatamente esse código. O motor já prevê isso (`tools.ts`, linha 3171).
- **Não confirmado:** o Cleber precisa checar qual senha está salva na conexão do app.

### Efeito colateral: trades registrados sem ordem na corretora
- Desde 19/12 há **12 trades** em `ai_trades` sem `broker_position_id`, todos de LONG/SHORT em cripto da cesta.
- **7 com PnL registrado**, somando cerca de −US$ 54: BTCUSD (−5,72; −7,70), UNIUSD (−10,29; −6,90), BNBUSD (−6,92; −8,34), XETUSD (−8,14).
- **3 com PnL zero** e saída em stop: BTCUSD (2) e XETUSD (1). Sem resultado real.
- **2 corrigidos pela reconciliação em 20/12 às 14:32 UTC:** ADAUSD SHORT e TRXUSD LONG. Registro diz "autorizado pelo Cleber" e "ordem nunca executada". Fechados sem preço de saída nem PnL.
- O log de auditoria (`ai_trades_audit_log`) mostra as alterações com usuário `postgres` (escritas pelo motor e pela reconciliação). Nenhum registro foi alterado manualmente nesta sessão.
- Esses trades **precisam ser revistos** antes de qualquer conclusão sobre resultado da conta.

### Posições de BTC na corretora
- A reconciliação de 14:32 UTC registrou **4 posições BTCUSD** na corretora, não as 2 que o Cleber mencionou.
- A lista de IDs ignorados pela IA tem 4 entradas. Não confirmei se elas batem com as 4 posições abertas.

## 5. O que não foi feito

- Não alterei `.env`, não reiniciei o motor, não fiz commit, não mexi nas ordens manuais de BTC.
- Não alterei registros em `ai_trades`.
- Não acessei o MT5 nem a senha da conta.
- Scripts de leitura usados: `check_account.mjs`, `check_sessions.mjs` e `check_audit.mjs`, na pasta de scratchpad da sessão. Só fazem `select`.

## 6. Pendências (dependem do Cleber)

1. **Senha da conexão do app:** conferir se foi feita com a senha principal ou com a de investidor. Se for a de investidor, reconectar no app com a senha principal. Quem digita a senha é o Cleber.
2. **Posições abertas no MT5:** quantas BTCUSD estão abertas agora, quais são do Cleber e quais têm ID na lista de ignorados.
3. **Fechamento de ~US$ 3:** dizer quais posições foram fechadas (símbolo, lado, lote, horário, resultado). Ver em "Histórico de negociações" no painel da Infinox.
4. **Trades sem ordem (seção 4):** decidir como tratar os 7 com PnL e os 3 com PnL zero. Correção deve ser por registro novo ou com `correction_reason` preenchido, nunca `UPDATE` silencioso (regra do projeto).
5. **Reativar a IA em ordens reais:** só depois de 1 e 2 resolvidos e de confirmar que a primeira ordem chega à corretora com `broker_position_id`.

## 7. Próxima verificação útil

Com a conexão corrigida, a primeira ordem da IA deve aparecer com `broker_position_id` preenchido e em `list_open_positions`. Se continuar `TRADE_RETCODE_TRADE_DISABLED` com a senha principal, o problema está do lado da corretora (permissão da conta) e não do app.
