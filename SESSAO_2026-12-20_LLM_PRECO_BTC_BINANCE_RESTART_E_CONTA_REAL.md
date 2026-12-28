# Sessão 2026-12-20 — LLM sem ordem na conta real, preço do BTC, velas e restart

Handoff para a próxima sessão. Este arquivo é um resumo do que foi feito e decidido, não a transcrição literal da conversa. Não contém credenciais nem ids de conta.

## 1. Pedido original

Cleber: "Precisamos fazer a LLM abrir posições de forma autônoma." A IA do motor real (`llm-active-brain`, conta Infinox via MetaAPI) não abria nenhuma posição.

## 2. Diagnóstico

- **Causa principal:** as velas da MetaAPI (`/mt5-candles`) voltavam `SIMULATED` (`TooManyRequestsError`). Isso virava `null` em silêncio, todos os indicadores ficavam vazios (MACD, estocástico, tendência, volume, S/R, padrões, direção do 1H, Fibonacci, régua), e o agente concluía "1H lateral, sem lado" e nunca entrava.
- **Travas adicionais:** a régua do dia anterior no fim de semana vetava `open_position` (sem máxima/mínima de ontem, porque `getDeepCandles` também não tinha fallback). Foi desligada por `MT5_WEEKEND_DAY_RANGE_VETO=false`.
- **Preço desatualizado (reportado por Cleber, "~US$ 3"):** o motor e o gráfico decidiam o BTC com a Binance, enquanto a Infinox executa no preço dela. Na medição de 12:02, a Binance estava em ~46.238 e o broker em bid 46.252,27 / ask 46.264,00 (spread de ~US$ 12 na corretora).

## 3. O que foi feito (código, ainda não commitado — ver seção 8)

1. **Velas de cripto pela Binance** (`llm-active-brain/src/atr.ts`, `requestCandles`): com `MT5_CANDLE_BINANCE_FALLBACK=true`, cripto da cesta vai direto para `api.binance.com/api/v3/klines`. A MetaAPI fica como reserva. Velas de Binance nunca vão para `archiveCandles`. Teste de regressão `scratchpad/test-candle-fallback.ts`: 4/4 PASS.
2. **Preço do BTC do broker no motor** (`llm-active-brain/src/mt5Broker.ts`): o servidor (`supabase/functions/server/index.ts`, rota `/mt5-prices`) só usa o tick do broker para BTCUSD quando recebe `accountId` junto de `preferBroker`. O motor nunca mandava o id, então a mudança de 17/12 ficou inerte. Agora o motor lê o `account_id` de `broker_credentials` (cache de 10 min) e envia. Leitura de teste: bid 46.207,17 / ask 46.219,35.
3. **Preço do BTC do broker no gráfico** (`src/app/services/RealMarketDataService.ts`): mesmo problema no front. Agora, com conta real conectada, lê `account_id` do próprio usuário (RLS) e envia `accountId` nas três chamadas a `/mt5-prices`. **Não testado na tela** (o ambiente local pede login).
4. **Cor da linha de preço** (`src/app/components/ChartView.tsx`, `priceMark.last.downColor`): `#f97316` → `#fb923c` (laranja mais claro, pedido do Cleber). Não aplicado em `StandaloneChartPage.tsx`, que ainda tem `#f97316`.
5. **Desenho do usuário no Fibonacci** (`ChartView.tsx`): a semeadura a partir do `sessionStorage` só acontece se o gráfico não tem desenho vivo. Esse fix já está no `HEAD` (commit `2650d02b9`).

## 4. Registros financeiros

- Três linhas `OPEN` órfãs em `ai_trades` (TRXUSD LONG, ADAUSD SHORT, BTCUSD SHORT de 16/12, sem `broker_position_id`) foram fechadas com correção auditada: `status=CLOSED`, `corrected_at`, `correction_reason`, `original_values` preenchidos e `exit_reason` deixado `NULL` (a constraint `ai_trades_exit_reason_check` não aceita o valor `RECONCILIACAO_FANTASMA`). Autorizado por Cleber ("Autorizo"). Trilha em `ai_trades_audit_log`.

## 5. Estado do motor e da conta (último check, ~12:14)

- **Motor:** um processo só, na sessão `9891addd-7c2e-470d-a954-784b4fa7c198` (RUNNING). Restarts nesta sessão: 10:54 e 11:23 (eu, autorizado), 12:07 (eu, autorizado por "Reiniciar agora"), e outro restart feito pelo Cleber por volta de 12:11 (PID 86319). **Ainda no ciclo 1 ao fim da sessão.**
- **Logs confirmados após restart:** velas de BTCUSD vindo direto da Binance (5m, 15m, 1H).
- **Conta real:** `balance` US$ 2,10, `equity` ~US$ 7,23 (lucro flutuante das vendas de BTC), **`tradeAllowed = false`**. Com isso a corretora não aceita ordem nenhuma, então nenhuma ordem sai enquanto o flag não mudar no MetaTrader.
- **Posições abertas na corretora:** duas vendas de BTCUSD manuais de Cleber, 0,02 a 46.505 e 0,01 a 46.124,71 (somam 0,03, não 0,3, confirmado por Cleber). O motor **não adota nem gerencia** essas posições (decisão de Cleber de 16/12, reafirmada em 20/12: "não adotar"). Elas não estão no banco da IA, então os tetos e as travas dela não as contam.
- **Ordens autônomas na conta real até agora:** nenhuma executada. Tentativas anteriores ao restart (11:33 BNBUSD e 11:40 SOLUSD) foram recusadas pela corretora com `TRADE_DISABLED`. Desde o restart, nenhuma tentativa de `open_position`.
- **Saldo do motor:** `allocatedCapital` = US$ 8,69 no Setup. Crescimento da conta acima disso não aumenta o dimensionamento sem mudança explícita do Cleber.

## 6. Medição de latência da cotação (somente leitura, `scratchpad/measure-quote.mts`)

- **BTCUSD: ~9,9 s por cotação.** Seis chamadas a `mt5-candles` somaram ~9,3 s (~1,5 s cada), depois a Binance (três chamadas, 0,84 s), `mt5-prices` (0,6 s), Supabase (0,35 s).
- **BNBUSD: ~9,7 s.** Três chamadas a `mt5-prices` (~2,7 s cada); a cotação falhou depois do retry e voltou sem preço.
- **Correção do que foi dito antes:** o "preço ao vivo" (stream) não era o gargalo. Ele tiraria ~0,6 s. O gargalo são as velas da MetaAPI, que falhavam antes de cair na Binance. A troca para Binance direta (item 3.1) é a alavanca que resolve isso.

Amostra de uma rodada por ativo, com o motor disputando a mesma conta MetaAPI compartilhada.

## 7. Decisões do Cleber nesta sessão

- Restart do motor "Reiniciar agora" (autorizado).
- Cor da linha de preço mais clara (laranja).
- "Sim, mudar" para buscar cripto direto na Binance.
- Preço do motor/gráfico deve bater com o MetaTrader ("tem que ser quase nulo").
- Não adotar as vendas manuais de BTC. "Pede para esquecer as ordens" e "eu toco as ordens": o motor mantém a regra atual.
- "Deixa ele operando" — sem limite de perda definido ainda.

## 8. Pendências

1. **Commit e push** (não feito pelo Claude, regra do projeto). Arquivos: `llm-active-brain/src/atr.ts`, `llm-active-brain/src/mt5Broker.ts`, `src/app/services/RealMarketDataService.ts`, `src/app/components/ChartView.tsx`. Comando entregue na conversa; o usuário decide.
2. **Confirmar na tela (gráfico):** que o BTC no front bate com o MetaTrader com conta real conectada (o front não foi testado; depende do deploy do Vercel após o push).
3. **Confirmar no motor:** após o restart, que a cotação de BTCUSD no log vem como broker (bid/ask do broker) e que as velas seguem da Binance sem erro.
4. **Conta em Netting ou Hedging:** se Netting, uma ordem da IA em BTCUSD vai se somar às vendas manuais e pode reduzir ou fechar parte delas. Cleber vai conferir no MetaTrader. Se Netting, a IA deve ficar sem operar BTCUSD enquanto as vendas estiverem abertas (não implementado).
5. **`tradeAllowed = false`:** a conta precisa ser liberada para negociar no MetaTrader. Causa não identificada por código (pode ser corretora ou MetaAPI). Pode explicar também os `TRADE_DISABLED` de BNB/SOL.
6. **Limite de perda** para a conta de US$ 2,10 ainda não definido. Oferecido por mim, não aceito por enquanto.
7. **Lotes mínimos e margens** dos nove ativos da cesta: não lidos ainda. Oferecido, aguardando decisão.
8. **Cotação de BNBUSD falha** (retorna sem preço depois do retry): não investigado.
9. `StandaloneChartPage.tsx` ainda com a cor antiga (`#f97316`).
10. **Lado do preço:** o campo `price` do motor e do gráfico é o **bid**; o ask fica ~US$ 12 acima. Cleber precisa dizer qual lado compara com o MetaTrader.

## 9. Pontos de cautela

- Afirmações sobre desempenho: o registro do projeto não mostra vantagem comprovada. Dados citados (15/10): 572 entradas desde 01/09, -US$ 374, todas as semanas negativas. Não se deve prometer que a IA "ganha se operar como no demo" (Cleber afirmou; não foi aceito como fato).
- Operações manuais de Cleber em BTC (vendas) são de Cleber; o motor não deve referenciá-las nem agir sobre elas.
- A diferença de "~US$ 3" que Cleber reportou não foi reproduzida no instante exato da comparação dele. Na medição das 12:02, a diferença entre a Binance e o bid da corretora foi de ~US$ 14. O instante da comparação de Cleber não é conhecido.

## 10. Comandos úteis

```bash
# Estado do motor
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader/llm-active-brain && ps aux | grep -E 'tsx src/index' | grep -v grep && cat llm-brain.pid && grep -n "CICLO" llm-brain.log | tail -1

# Conta e posições (somente leitura)
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader/llm-active-brain && npx tsx <script-de-leitura>.mts
```

Logs de referência:
- `llm-active-brain/llm-brain.pre-restart-20261220_120751.log` (antes do restart das 12:07)
- `llm-active-brain/llm-brain.log` (log atual)
