# Sessão 2026-12-04 (noite) — Experimento "dia anterior" na LLM + teste Fibonacci 100%/61,8% + martelo (XETUSD)

## 1. Pedido do Cleber
Experimento para o fim de semana: a LLM opera como de costume, mas o **lado** vem da faixa do **dia anterior**
(topo, fundo e meio). Acima do meio = compra; abaixo = venda; no meio = lateral (não entra). Topos e fundos
continuam sendo observados.

## 2. O que foi feito (motor `llm-active-brain`)
- **`src/prevDayRange.ts` (novo):** `getPrevDayRange(symbol)` — último dia completo em horário de Brasília (velas
  reais de 1H, `getDeepCandles`, mínimo 12 velas no dia). Devolve topo, fundo, meio, `faixaLateral`
  (meio ± `MT5_PREV_DAY_MID_BAND` do range, padrão 10%), posição (`ACIMA_DO_TOPO`/`ACIMA_DO_MEIO`/`NO_MEIO`/
  `ABAIXO_DO_MEIO`/`ABAIXO_DO_FUNDO`) e viés (`COMPRA`/`VENDA`/`LATERAL`). `null` sem dado real.
- **`src/tools.ts`:**
  - `get_mt5_quote` passa a devolver o campo `diaAnterior`.
  - `open_position` ganhou o veto **`DIA_ANTERIOR_MEIO`**: LONG só com viés COMPRA, SHORT só com VENDA, nada em LATERAL.
    Sem dado do dia anterior, não bloqueia. Desliga com `MT5_PREV_DAY_MID_GATE=false`.
- **`METODO_OPERACIONAL.md`:** seção 14 (regra do experimento; meio = suporte/resistência, topo/fundo = alvos;
  o resto do método segue igual; registrar a posição em relação ao dia anterior em `log_thought`).
- `tsc` sem erro nos arquivos mexidos. Teste com dado real: BTCUSD e XETUSD abaixo do fundo de 03/12 → VENDA.
- **Motor reiniciado** com aprovação do Cleber (1 processo, PID 20886). Até o fim da sessão nenhum ciclo ainda
  havia citado o dia anterior nem tentado entrada — **confirmar no log** a 1ª leitura/recusa `DIA_ANTERIOR_MEIO`.

Decisões minhas a revisar com o Cleber: dia em horário de Brasília (o D1 do MT5 usa horário do servidor da
corretora); faixa lateral de 10%; acima do topo/abaixo do fundo seguem o lado do meio.

### Commit pendente
```bash
cd llm-active-brain && git add src/prevDayRange.ts src/tools.ts METODO_OPERACIONAL.md && git commit -m "llm-brain: experimento fim de semana - topo/meio/fundo do dia anterior dao o lado (trava DIA_ANTERIOR_MEIO)"
```
(e `git add` deste .md e de `research/experiments/2026-12-04-fib100-618-martelo/` na raiz)

### Alertas do restart
- **Posição EURUSD aberta sem proteção mecânica** (forex fechado, tick de 21:56 UTC de 04/12, sem vela de 1m) —
  stop não checável até a abertura de domingo.
- Circuit breaker de execução real acionado no boot (sem credencial MetaAPI). Sem efeito no DEMO.
- Cesta de fim de semana: deixar só cripto no Setup.

## 3. Leitura do XETUSD (madrugada 05/12, ~02h UTC)
Cleber: XETUSD cumpriu 100% da extensão de Fibonacci, voltou ao degrau de 61,8% e fez padrão de reversão no 1H.
Dados reais puxados:
- Vela 1H das 02:00 (aberta): abertura 1363,18, máxima 1405,75, mínima 1358,44, ~1390,71 — cara de martelo.
- Detector de padrões nas velas fechadas: nenhum padrão.
- MACD 1H: −48,4 / sinal −30,2, BAIXA; histograma −18,66 → −18,23 (parou de aprofundar, sem virar).
- Estocástico 1H: %K 26 / %D 27, NEUTRO, sem cruzamento.
- Dia anterior (03/12): topo 1664,62, meio 1571,24, fundo 1477,86 → preço abaixo do fundo, viés VENDA.
- Gatilhos: fechamento 1H acima de 1405,75 + estocástico cruzando = reversão; perder 1355,80 = queda segue.
- Não foi possível ler a posição aberta do XETUSD (consulta com nome de coluna errado); lado/entrada do Cleber
  ficaram sem confirmação.

Na conversa: recusei apostar ("100 reais") — não sou consultor; mostrei o que o método dele diz (na dúvida, fora).
Expliquei que o padrão é indício, não confirmação, e que no projeto reversão com padrão de vela teve 30% (set/26)
e sinais isolados ficaram em 47–50%.

## 4. Teste: 100% da extensão + volta aos 61,8% + martelo no 1H
Scripts: `research/experiments/2026-12-04-fib100-618-martelo/` (`dl.mjs` baixa Binance 1H; `test.mjs` testa).
Base: BTCUSDT e ETHUSDT, 1H, dez/2022 a 04/12/2026 (~35 mil velas cada). Pivôs com 3 velas de cada lado
(confirmados sem look-ahead). Perna A(topo)→B(fundo)→C(topo menor); extensão a partir de C; bateu 100% →
martelo tocando o 61,8% (±10% do degrau). Espelho para alta + estrela cadente. Comparação: qualquer martelo.

Dois bugs meus corrigidos antes do resultado final: custo com sinal invertido no espelho; medida "virou" assimétrica.

**Virou primeiro (+0,382×perna antes de −0,382×perna, a partir do fechamento do martelo):**

| Caso | Virou | n |
|---|---|---|
| BTC, martelo após queda | 59% | 345 |
| ETH, martelo após queda | 55% | 359 |
| BTC, espelho | 46% | 314 |
| ETH, espelho | 51% | 338 |

**Como trade** (entrada no fechamento, stop na mínima do martelo, alvo 2R, custo 0,1%):

| Caso | Acerto | E[R] (IC 95%) |
|---|---|---|
| BTC setup | 35% | −0,35 ± 0,16 |
| ETH setup | 37% | −0,20 ± 0,15 |
| Qualquer martelo | 31–33% | −0,27 a −0,42 |

**Conclusão:** leve inclinação a favor da virada no BTC (provável), no ETH no limite do ruído (±5 pp); o espelho
não repete o efeito. Operado com stop colado no pavio, perde (custo/ruído). Se entrar: stop com folga abaixo de
1355 e tamanho menor. Limites: detecção automática de pivôs/Fibonacci pode não bater com os níveis do Cleber;
várias variações testadas (risco de falso positivo).

## 5. Commits e push (madrugada 05/12)
- `33d503d19` — código do experimento do dia anterior (`prevDayRange.ts`, `tools.ts`, seção 14 do método).
- `71cccae86` — este .md, aviso no CLAUDE.md e scripts do teste em `research/experiments/2026-12-04-fib100-618-martelo/`.
- Ambos enviados com `git push` para `dev`.

## 6. Tamanho 1,75x no fim de semana (05/12)
Pedido do Cleber: no modo fim de semana, operar 75% a mais de contratos (1 BTC -> 1,75 BTC).
- **`src/config.ts`:** `mt5LotMultiplier` virou getter. Base `MT5_LOT_MULTIPLIER` (2,7 no `.env`) vezes
  `MT5_LOT_MULTIPLIER_WEEKEND_FACTOR` (padrão 1,75) quando `isWeekendMode()` (sexta 22h UTC a domingo 23h UTC).
  No fim de semana = **4,725**; em dia útil volta sozinho para 2,7. Conferido ao vivo: `isWeekendMode() = true`,
  multiplicador 4,725.
- Os tetos de risco por trade, lote e exposição já escalam por esse multiplicador, então sobem 75% juntos
  (senão cortariam o lote de volta). **Perda por stop também fica ~75% maior.**
- Rollback: `MT5_LOT_MULTIPLIER_WEEKEND_FACTOR=1` no `.env` + restart.
- `tsc` sem erro em `config.ts`/`tools.ts`. Motor reiniciado com aprovação do Cleber (1 processo, PID 35538).
- Pendente: ver a 1ª entrada com o lote novo no log.

Commit pendente:
```bash
cd llm-active-brain && git add src/config.ts && git commit -m "llm-brain: fim de semana opera 1,75x o tamanho (MT5_LOT_MULTIPLIER_WEEKEND_FACTOR)"
```
