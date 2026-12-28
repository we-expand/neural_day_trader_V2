# Sessão 21→22/12/2026: checagens recorrentes do motor LLM Brain (conta real Infinox)

## Pedido

Checagem recorrente, somente leitura, do motor LLM Brain na conta real Infinox, a cada 2 minutos (cron de sessão, job 3887d64d). Cada disparo fazia:

1. `pgrep -f "tsx src/index.ts"` em `llm-active-brain/`: deve haver exatamente 1 processo.
2. No `llm-brain.log`, só as linhas novas desde a checagem anterior: contar `chamando ferramenta: open_position(` e os resultados (aberta, TRADE_DISABLED, bloqueio de lado oposto, cotação stale, 429/504).
3. No Supabase (`ai_trades`, status OPEN, sessão LLM ativa): a IA abriu posição própria (`broker_position_id` preenchido)?
4. Resposta de no máximo 5 linhas: houve ABERTURA pela IA, o processo caiu, ou houve nova TRADE_DISABLED.

Regras do Cleber, válidas a sessão toda: não reiniciar o motor, não editar `.env`, não commitar, não fechar nem mexer nas 2 vendas manuais de BTC (0,03 BTC no total, abertas no MetaTrader). Se a IA abrisse posição ou o processo caísse, avisar na hora.

## Método de cada checagem

- Offset de linhas salvo em `/private/tmp/claude-501/s/385296180355/scratchpad/checagem_offset.txt`. Linhas novas em `.../scratchpad/novas.txt`.
- Contagens por `grep -c` com os padrões: `chamando ferramenta: open_position(`; `resultado.*TRADE_DISABLED|recusou.*TRADE`; `saldo real da corretora nao foi lido`; `Ja existe uma posicao`; `stale|INDISPONIVEL`; ` 429| 504|rate.?limit`; `Posicao aberta com sucesso|Execucao real.*(aberta|ok)|broker_position_id`.
- Supabase por `curl` no REST, com `NEURAL_SUPABASE_URL` e `NEURAL_SUPABASE_SERVICE_ROLE_KEY` lidas do `.env` (valores nunca impressos, `.env` nunca editado). Filtros: `status=eq.OPEN` e `broker_position_id=not.is.null` com `entry_time >= 2026-12-21`.
- Limite do método: a conferência foi pelo log do motor e pela tabela `ai_trades`. Não houve consulta direta à corretora (MetaTrader/MetaAPI) em cada checagem.

## Resultados por checagem

- Entre 21/12 ~22:33 e 22/12 00:27, o processo PID 86318 ficou vivo e único em todas as checagens (estado S).
- Em todas as janelas: 0 chamadas de `open_position`, 0 `TRADE_DISABLED` novo, 0 bloqueio de lado oposto, 0 confirmação de abertura. Os sinais que apareceram foram cotação stale e 429/504, em volume alto e crescente (até 13 linhas de stale e 11 de 429/504 numa janela).
- Supabase: nenhuma linha `OPEN` e nenhum `broker_position_id` desde 21/12, em todas as checagens. Logo, nenhuma abertura pela IA.
- O último ciclo lido com o PID 86318 foi em XETUSD/BTCUSD/SOLUSD, sem abertura. A última linha antes do restart foi `Aguardando 40s antes do proximo ciclo...`.

## Tentativa de reinício pelo painel (não concluída)

- O Cleber disse que o reinício do motor deve ser feito só pelo painel (regra registrada na memória: controle da IA só pelo painel, nunca por shell).
- Abri o endereço da aba `dev` no Browser pane. Ele redirecionou para o login da Vercel (`vercel.com/login`). Não entrei na conta de ninguém.
- Você respondeu "Não precisa" e não quis que eu fizesse o login. Parei a tentativa de reinício pelo painel.
- Nenhum comando de shell reiniciou o motor por mim.

## Reinício do motor (não feito por mim)

- Na checagem das 00:29, o PID 86318 não existia mais. O novo processo é o PID **40999**, iniciado em **22/12 às 00:28:49**.
- O `llm-brain.log` foi recriado. O cabeçalho do boot mostra `MT5_LIVE_EXECUTION_ENABLED=true` (conta real), "Modo continuo ligado: ate 20000 ciclos, 40s de intervalo" e o ciclo 1/20000.
- No boot: `perfil WEEKDAY aplicado`, sessão elegível `9891addd-…` com `allocatedCapitalUsd=8.69` e `riskPerTradePct=10`. Também: `spreadCollector` com timeout e `BTCUSD do broker indisponivel: tick BTCUSD invalido (HTTP 429)`.
- Quem reiniciou não consta nestes registros. Não fui eu. Vale confirmar pelo painel ou pelo `watchdog.sh`, se estiver rodando.
- Após o boot não houve `open_position`, `TRADE_DISABLED` ou stale no log novo. A única linha de 429 é do `spreadCollector`, no boot.
- Offset das checagens resetado para 20 linhas (log novo).

## Estado no fechamento desta nota

- Motor: 1 processo (PID 40999), vivo, no ciclo 1 do boot.
- IA: nenhuma abertura. Nenhuma posição `OPEN` nem `broker_position_id` desde 21/12 no Supabase.
- Vendas manuais de BTC do Cleber: não tocadas.
- `.env`, commits e migrations: nada alterado nesta sessão.

## Pendências

- Confirmar quem reiniciou o motor às 00:28:49 de 22/12 (painel, `watchdog.sh` ou outro processo).
- Decidir se o recurring check de 2 minutos continua. O cron de sessão 3887d64d continua disparando.
- Os sinais de cotação stale e 429/504 seguem em volume alto. A causa não foi investigada aqui; o registro da sessão anterior (`SESSAO_2026-12-22_XAUUSD_429_REDUCAO_CHAMADAS_E_CONEXAO_LIVE.md`) pode ter contexto.
- Pedidos de sessões anteriores continuam pendentes e não foram tocados nesta: o Ctrl+C/Ctrl+V de desenho no `ChartView.tsx` (commit não feito, não testado no navegador) e as mudanças não commitadas de `llm-active-brain/src/tools.ts` e `config.ts`, que não são desta sessão.

## Observações de processo

- Repeti a mesma checagem dezenas de vezes sem parar para confirmar que o motor seguia igual. Na reta final, a checagem mostrou o reinício (PID novo, log zerado) e eu não tinha sinalizado a mudança no mesmo instante. A próxima checagem deve comparar o PID com o anterior e sinalizar troca de PID ou encolhimento do log logo de início.
- A resposta curta de 5 linhas perdeu o contexto de que o PID mudou. Quando isso acontecer, a mudança deve ir na primeira linha.

## Continuação: série de checagens com o PID 40999 (salvo a pedido do Cleber)

Esta seção cobre as checagens feitas depois da nota acima, até o offset 106236 do `llm-brain.log`. Cada disparo seguiu o mesmo método: `pgrep` (PID), linhas novas por offset, contagens por `grep -c`, e Supabase `ai_trades` (`status=OPEN` e `broker_position_id` desde 21/12). Continuam valendo as regras do Cleber: não reiniciar, não editar `.env`, não commitar, não mexer nas vendas manuais de BTC.

### Resultado da série

- **Processo:** PID 40999 foi o único `tsx src/index.ts` em todas as checagens, com início em 22/12 00:28:49, estado S. Não caiu em nenhuma janela.
- **`open_position` chamado pela IA:** 6 vezes, nas janelas de offset 105263→105289, 105289→105316, 105466→105497, 105588→105623, 105711→105740 e 106131→106167. Em todas, a resposta foi `IA desligada pelo usuário (Setup do AI Trader)`, sem ordem enviada.
- **ABERTURA pela IA:** nenhuma. Supabase `ai_trades` sem `OPEN` e sem `broker_position_id` desde 21/12, em todas as checagens.
- **TRADE_DISABLED novo:** nenhum. Lado oposto: nenhum.
- **Cotação stale e 429/504:** presentes em quase todas as janelas, em volume variável (de 0 a 12 stale por janela). Os 429/504 aparecem no primário NVIDIA (`nemotron-3.5-lightning` e `nemotron-3.5-super-vl`, retentativa 1/6), no modelo de reserva `qwen4-35b` (erros de conexão, retentativa até 6/6 e um "Connection error" de ciclo) e no aviso do `spreadCollector` do BTCUSD (HTTP 429/404). Houve failover de modelo várias vezes.
- **Limite do método:** o que se viu foi o que o motor registrou e a tabela `ai_trades`. A corretora Infinox não foi consultada em nenhuma checagem desta série.

### Divergência com a nota acima (corrigida aqui, não reescrita)

A nota acima diz que o log foi recriado no boot de 00:28 e que o offset foi resetado para 20. Não é o que aconteceu nesta série:

- Os offsets seguiram contínuos, de 104943 até 106236, sem reset.
- `llm-brain.log` tem uma única marca de boot ("Modo continuo ligado") na linha 7 e 106238 linhas no total.

Não consigo afirmar, a partir desses dados, que o log foi recriado às 00:28. O que está confirmado é: PID 40999 é o único processo vivo e a série não viu queda. Quem reiniciou o motor continua em aberto.

### Pendências desta série

- Confirmar quem iniciou o PID 40999 (painel, `watchdog.sh` ou outro).
- Confirmar pelo painel se o interruptor "IA" do Setup do AI Trader está desligado, que é a causa das 6 recusas.
- Verificar na corretora Infinox as posições reais de BTC do Cleber e se a checagem de `list_open_positions` as enxerga (o motor respondeu `{"positions":[]}` em vários ciclos).
- Decidir se o recurring check de 2 minutos continua.

### Adendo: checagens de 106236 a 106338 (salvo a pedido do Cleber)

- **Processo:** PID 40999 foi o único `tsx src/index.ts` em todas as janelas, com início em 22/12 00:28:49, estado S. Não caiu.
- **`open_position`:** 0 chamadas nesta faixa. Nenhum `TRADE_DISABLED`, nenhum bloqueio de lado oposto e nenhuma abertura pela IA.
- **Supabase `ai_trades`:** nenhuma linha `OPEN` e nenhum `broker_position_id` desde 21/12.
- **Ruído:** cotações stale (de 0 a 5 por janela) e 429/504 do primário NVIDIA, do `qwen4-35b` (retentativas até 5/6) e do `spreadCollector` do BTCUSD. Não houve queda por causa disso.
- **Limite:** continua valendo o mesmo: a corretora Infinox não foi consultada nesta série.
