# Sessão 19/12/2026 (sábado) — Auditoria do sinal da ADAUSD, feed das altcoins e origem de ordens

**Estado final:** nenhuma alteração de código, banco ou conta. Só leitura. Nada commitado. Posição ADAUSD SHORT mantida aberta a pedido do Cleber ("agora não").

## 1. Pedido

1. Verificar se o sinal da ADAUSD está certo e atualizado.
2. Depois, a pedido do Cleber ("eu quero que você verifique e investigue profundamente todos os ativos, não só o da Ada"), auditar toda a cesta.
3. Explicar por que duas posições aparecem como "manuais", já que ele não abriu nenhuma.

## 2. Método

- Código: `llm-active-brain/src/` (motor, `assetBasket.ts`, `agent.ts`, `mt5Broker.ts`), `src/app/hooks/useApexLogic.ts`, `supabase/functions/server/index.ts`.
- Banco (projeto Supabase "Neural DayTrader"): `ai_trades`, `ai_brain_activity_log` (leituras `get_mt5_quote` com bid/ask/stale), `ai_user_config`, `ai_pending_orders`, logs de API e de auth.
- Referência externa: candles de 1 minuto e ticker da Binance pública para ADAUSDT, BTCUSDT, SOLUSDT, ETHUSDT, DOGEUSDT, XRPUSDT, ATOMUSDT, AVAXUSDT, BNBUSDT, TRXUSDT, UNIUSDT, dia 19/12/2026 (UTC). Dados em `/private/tmp/claude-501/s/628603654251/scratchpad/` (`binance_1m_close.json`, `cmp.py`).
- Limite: o log do motor (`llm-brain.log`) não tem timestamp por linha. Por isso a comparação por ativo usa só as leituras gravadas em `ai_brain_activity_log`, que são poucas nas altcoins (8 a 11 em 24h).

## 3. ADAUSD — sinal não está certo

- **Bid travado em 0,1311:** o motor registrou o mesmo preço por 47 leituras seguidas antes de sinalizar "FEED TRAVADO" (`llm-brain.log`, ~linha 1870). O bloqueio vale só para entradas novas do motor.
- **Mercado (Binance):** ADAUSDT entre 0,1336 e 0,1344 de 22:00 a 23:24 UTC. Último: 0,1343.
- **Feed do motor:** bid entre 0,1308 e 0,1373, ask entre 0,1309 e 0,1374. Desvio de −2,4% a +2,3% em relação ao mercado.
- **Spread:** 4,8% (Binance: 0,07%). Em algumas leituras bid e ask ficaram iguais e fora do mercado (ex.: 22:47, 0,1373 contra 0,1341).
- **Timestamp:** `tickAgeSeconds` entre 0,5 e 24 s. A guarda por idade não pega preço errado com horário recente.
- **Efeito na análise:** o cérebro leu resistência 0,133 "sem rompimento" com preço 0,1311. Com o spot em 0,1343, o nível já foi rompido.

## 4. Demais ativos da cesta

Cesta do Cleber (`ai_user_config`, usuário final): SOLUSD, XETUSD, BTCUSD, ADAUSD, DOGUSD, ATMUSD, AVAUSD, TRXUSD, XRPUSD, BNBUSD, UNIUSD.

| Ativo | Desvio do mid vs Binance | Spread médio | Leitura |
|---|---|---|---|
| BTCUSD | ~0% (faixa horária OK) | ~0% | OK |
| XETUSD (ETH) | ~0% (faixa horária OK) | 0,17% | OK |
| SOLUSD | dentro da faixa, com spread | 0,9% | OK (bid ~0,4% abaixo da mínima por causa do spread) |
| BNBUSD | 0% a +0,15% | 0,15% | OK |
| TRXUSD | −0,3% a +0,2% | 0,5% | OK |
| XRPUSD | −1,3% / +1,2% | 2,6% | Desvio |
| DOGUSD | ~±1,1% | 2,2% | Desvio |
| UNIUSD | −0,9% / +0,7% | 1,6% | Desvio |
| ATMUSD (ATOM) | −3,2% / +3,1% | 6,6% | Grave |
| AVAUSD (AVAX) | −4,4% / +4,3% | 9,0% | Grave |
| ADAUSD | −2,4% / +2,3% | 4,8% | Grave |

Padrão observado nas altcoins com problema: bid e ask oscilam entre dois níveis (ex.: AVAUSD entre 5,88 e 6,41), e há leituras de preço único fora do mercado. A causa do feed não foi confirmada: exige o histórico de ticks do MetaAPI, que não tenho.

**Índices, forex e ouro (NAS100, SPX500, EURUSD, XAUUSD, XAGUSD):** todas as leituras `stale=true` desde sábado ~22:31 UTC. É o fim de semana com o mercado CFD fechado, o comportamento esperado. Exceção: **NAS100 gravou preço 1** às 22:29 UTC (bid e ask = 1). É um dado ruim que o servidor deveria ter rejeitado.

## 5. Posições abertas e origem

| Símbolo | Lado | Entrada | Origem | Situação |
|---|---|---|---|---|
| ADAUSD | SHORT | 0,1311 às 22:37:55 UTC | **Chrome no macOS** (ver §6) | DEMO, stop 0, alvo 0, ~2,4% contra o spot |
| BTCUSD | SHORT | 44.798,09 em 16/12 03:35 UTC | texto "Ordem manual do usuário", mas origem **não verificada** | DEMO, stop 0, alvo 0, ~4,9% contra o spot; sessão `ad99397a` COMPLETED |
| TRXUSD | LONG | 0,28395 às 23:11 UTC | motor (LLM_ACTIVE_BRAIN_MT5) | DEMO, com stop e alvo, entrada a 0,19% do spot |
| BTCUSD | LONG | 23:25 UTC | motor (LLM_ACTIVE_BRAIN_MT5) | DEMO, dado de teste |

Preços spot de referência às 23:24–23:25 UTC: ADA 0,1343; BTC 47.093,96; TRX 0,2834.

## 6. Origem das ordens "manuais"

- O texto "Ordem manual do usuário" é gravado no app em `useApexLogic.ts` (linha 3155). Ele vem de `openManualPosition`, chamado pela boleta (`OrderTicket.tsx`, linha ~609) e também pelo caminho de pirâmide (linha ~3366) e pelo disparo de ordem pendente (linha ~3701). **Eu classifiquei como manual só pelo texto, sem verificar a origem. Isso foi um erro meu.**
- **Ordem pendente:** a tabela `ai_pending_orders` não tem nenhuma linha desde 21/10/2026, então o disparo automático por gatilho é improvável.
- **Logs de API (Supabase), 19/12:**
  - 22:37:19 UTC: POST em `ai_trades`, user-agent `node` (motor).
  - **22:37:55.305 UTC: POST em `ai_trades` com Chrome/macOS**, mesmo IP do motor (rede doméstica, São Paulo), com o token da conta do Cleber.
  - Esse POST gravou a linha ADAUSD SHORT (`entry_time` 22:37:55.267).
- **Logins da conta em 19/12 (auth):** Chrome/macOS no mesmo IP o dia todo; iPhone às 12:50 UTC (IP diferente) e às 18:27 UTC (IP diferente).
- **Não confirmado:** quem ou o quê disparou o POST da ADAUSD. Pode ser um clique na boleta, uma ação em aba aberta ou outra pessoa com acesso. O Cleber disse que não abriu posição e depois que "talvez sim, talvez não", com a máquina ligada.
- **Histórico:** existem 144 linhas com esse texto no banco, 125 delas do usuário com `is_test_data=false`. Ou seja, a boleta manual já foi usada antes.
- **BTCUSD SHORT de 16/12:** os logs não cobrem esse dia, então a origem continua não verificada.

**Defesas que não funcionaram:** a boleta manual não consulta o bloqueio de feed travado nem o teto de spread. A ADAUSD entrou com 4,8% de spread.

## 7. Correções metodológicas feitas durante a sessão

- A primeira leitura por hora de BTC, SOL e ETH misturou o dia 18/12 (janela de 24h). O desvio de −2,4% a −3,8% na hora 23 sumiu quando refiz só com dados de 19/12. **Retirado.**
- Eu tinha chamado as duas posições de "manuais" e dito que a ADAUSD estava "aberta por você". Ambos sem verificação. Corrigido aqui.

## 8. Pendências (nenhuma executada)

1. **Decisão do Cleber:** ADAUSD SHORT — fechar a mercado, colocar stop, ou manter. Ele respondeu "agora não".
2. **Segurança:** se a origem da ADAUSD não for conhecida, trocar a senha e encerrar as sessões ativas. Decisão e ação do Cleber, não minhas.
3. **Origem do BTCUSD SHORT de 16/12:** não verificável com os logs atuais.
4. **Causa do feed das altcoins:** precisa do histórico de ticks do MetaAPI (ADA, ATM, AVA, DOGE, XRP, UNI). Não investigada a fundo.
5. **Candles de suporte e resistência:** não validados contra o spot. Podem herdar o mesmo desvio.
6. **Correções sugeridas (não implementadas):**
   - Comparar o preço de cripto com a Binance e bloquear quando o desvio passar de um limite.
   - Aplicar o bloqueio de feed travado e o teto de spread também na boleta manual.
   - Rejeitar preço ≤ 0 ou igual a 1 no servidor.
   - Exigir stop nas ordens manuais, ou pelo menos avisar quando não houver.
   - Dar um campo próprio para a origem da ordem (boleta, pirâmide, pendente) em vez de texto livre.
7. **BTCUSD SHORT de 16/12** e a rota dos logs: verificar se o Supabase mantém logs além de um dia.

## 9. Limitações

- Comparação com Binance é com spot. O CFD da corretora pode ter base diferente, mas BNB e TRX ficam dentro de 0,3% do spot, então a base não explica o desvio das outras altcoins.
- Amostra de altcoins pequena (8 a 11 leituras por ativo em 24h).
- Não acessei o MetaAPI diretamente nem o histórico de ticks.
- Arquivos temporários da Binance ficaram só no scratchpad, fora do repositório.
