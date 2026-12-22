# Código aberto global de estratégias intraday com evidência de lucro (GitHub/Gitee/HF, EN+ZH)

Método: `gh search repos` (ordenado por estrelas, 22 consultas EN/ZH, executado em 2026-10-20) + leitura de READMEs (WebFetch) + busca web por replicações independentes. Contagens de estrelas e datas de atualização abaixo vêm da saída do `gh` em 2026-10-20. Gitee NÃO foi consultado (sem CLI/API usada) — ver Gaps.

## 1. Quais repositórios implementam estratégias intraday (índices, ouro, petróleo, BTC/ETH) com resultados forward/ao vivo publicados?

### Takeaway
Nenhum repositório encontrado tem registro ao vivo auditável e de vários meses para estratégia intraday de índice/ouro/petróleo. O que existe de mais crível é **papers acadêmicos com código de replicação** (ORB de 5 min e "Noise Area"/intraday momentum, de Zarattini/Aziz/Barbon) — e a replicação independente mais relevante para o Cleber (CFDs de índices, 2015-2026, com spread) mostra **edge bruto reproduzido, líquido ≈ zero ou negativo**.

### Cited Findings
**Ranking de credibilidade (do mais para o menos crível):**

1. **ORB de 5 minutos (Zarattini & Aziz, "Can Day Trading Really Be Profitable?", SSRN 4416622)** — regra: direção do 1º candle de 5 min após a abertura de NY; entra na abertura do 2º candle; stop no extremo oposto do 1º candle; alvo 10R ou fechamento do pregão; sem trade se o 1º candle for doji. Paper relata ~24% de acerto e +0,13R/trade, ~33%/ano em QQQ com alavancagem 4x, cobrando comissão mas **sem spread e sem slippage, sem período fora da amostra** — [CXO Advisory](https://www.cxoadvisory.com/technical-trading/day-trading-with-an-opening-range-breakout-strategy); [MQL5 blog, Krueger](https://www.mql5.com/en/blogs/post/776235)
   - **Replicação independente em CFDs de índices (a mais relevante para Infinox/MT5)**: NQ, SPX, Dow, DAX, FTSE, jan/2015–jun/2026, ~2.900 pregões cada. Bruto: NQ +0,131R (t=2,9), SPX +0,119R (t=2,4), DAX +0,116R (t=2,4), Dow +0,048R, FTSE +0,050R. Custos assumidos (spread+slippage em pontos): NQ 2,5; SPX 0,8; Dow 4,0; DAX 2,5; FTSE 1,5. **Líquido: NQ +0,002R (t=0,0), SPX −0,081R, Dow −0,081R, DAX −0,038R, FTSE −0,079R** — "nenhum mercado distinguível de zero e quatro de cinco negativos". O 1º candle tem ~0,1R de edge direcional (t≥2 vs direção aleatória em NQ/DAX/FTSE), aproximadamente o tamanho do custo de ida-e-volta num stop de 25 pontos. 2015-2017 negativo em todos; fora da amostra 2021-2026, NQ no máximo +0,06R — [MQL5 blog, Krueger, 25/09/2026](https://www.mql5.com/en/blogs/post/776235)
   - Variante "Stocks in Play" (ORB em ações com volume relativo alto nos primeiros 5 min vs média de 14 dias): recriação de terceiros no QuantConnect relata Sharpe 2,4 e beta ≈0 (reimplementação, não resultado ao vivo; é ação à vista, não portável para CFDs de índice) — [QuantConnect forum](https://www.quantconnect.com/forum/discussion/18444/Opening+Range+Breakout+for+Stocks+in+Play/p4/comment-50717)

2. **"Beat the Market" / Noise Area intraday momentum em SPY (Barbon, Aziz, Zarattini, SFI WP 24-97)** — paper: 2007–início de 2024, retorno total 1.985% líquido, 19,6% a.a., Sharpe 1,33 — [SFI](https://www.sfi.ch/de/publications/n-24-97-beat-the-market-an-effective-intraday-momentum-strategy-for-s-p500-etf-spy)
   - Lógica exata (código Python oficial da Concretum, porte do MATLAB do paper): sigma = média, nos 14 dias anteriores, do movimento absoluto desde a abertura para cada minuto do dia (defasado 1 dia); banda superior = max(abertura, fechamento anterior)×(1+sigma), inferior = min(...)×(1−sigma); long se preço > banda superior E > VWAP; short se < banda inferior E < VWAP; avaliação só nas marcas de 30 min; zera no sinal 0 / fim do dia; tamanho = vol alvo 2% / vol diária de 15 dias, teto 4x. Custos: US$0,0035/ação, mín. US$0,35; **sem slippage**. Resultado no exemplo (maio/2022–abr/2024, dados Polygon): 35,8% a.a., Sharpe 2,42, DD 6%. **Sem out-of-sample nem ao vivo** — [Concretum Group](https://concretumgroup.com/python-backtesting-beat-the-market-an-effective-intraday-momentum-strategy-for-the-sp500-etf-spy/)
   - Script comunitário no TradingView ("Out of the Noise" com VWAP): autor relata que os resultados são bons "mas não tão bons quanto o paper" — [TradingView](https://in.tradingview.com/script/gJeM3LZ5-Out-of-the-Noise-Intraday-Strategy-with-VWAP-YuL)
   - Repositório GitHub ligado: `Branly76/Intraday-strategy-Beat-the-market-for-SPY-` (5 estrelas, atualizado 2026-10-10) — sem evidência própria verificada (gh search, 2026-10-20).
   - Nota local: o projeto já testou "momento intradiário (Gao et al. 2018) sem efeito em S&P/Nasdaq/DAX/Nikkei" (CLAUDE.md do projeto, 15/10) — coerente com a replicação acima.

3. **`dws-data/nas-orb-backtester`** (8 estrelas, criado 2026-04-18): NQ E-mini 1-min (Databento), OR 09:30–09:45 ET, rompimento confirmado por fechamento de 1 min além de um limiar, espera retração até nível de Volume Profile (VAH/POC/VAL) dentro do range, stop no extremo do ORB, alvo além do extremo. Relata (versão "filtrada", 2021–2026): 278 trades, long 42,9% acerto +0,417R, short 42,5% +0,558R, +21,2R/ano. **Sem custos mencionados, sem out-of-sample, filtro não definido (provável seleção na mesma amostra), sem ao vivo** — [GitHub](https://github.com/dws-data/nas-orb-backtester)

4. **`jefrnc/strategy-orb15-momentum`** (17 estrelas): ORB 5–15 min só long em large caps (NVDA, TSLA…), stops ATR/%, alvos múltiplos R; descrição promete walk-forward mas a página não mostra números; sem custos declarados; "experimental, sem garantia" — [GitHub](https://github.com/jefrnc/strategy-orb15-momentum)

5. Outros ORB/ day-trade bots por estrelas (nenhum com evidência ao vivo): `omnisis/mt4-ea-obr` (EA MQL4 de ORB, 10★), `arshyasharifian/investbot` (Robinhood, 106★), `efitzkiwi/NT8SupplyDemandDTBot` (NinjaTrader 8, 47★), `mareksagan/eToroBot` (VWAP) — saída do `gh search repos`, 2026-10-20.

### Inferences
- O único fato robusto e reproduzido independentemente é um **edge bruto pequeno (~0,1R) no 1º candle de 5 min da abertura de NY em índices**, consumido integralmente pelo spread de CFD. Para a conta do Cleber (NAS100/SPX500/GER40 na Infinox, janela 10:00–10:30 BRT = abertura de NY), isso é diretamente aplicável: só sobreviveria com stop largo em relação ao spread (filtrar dias em que o risco inicial ≥ vários múltiplos do custo) — e mesmo assim a replicação não achou líquido positivo.
- "Noise Area" é portável para NAS100/SPX500 em MT5 (só precisa de barras de 1 min e VWAP; VWAP de CFD usa tick volume, não volume real — degradação provável). Exige alavancagem e sizing por volatilidade; a US$100 o lote mínimo limita o sizing fino.
- Repos de ORB com backtest próprio sem custo são irrelevantes como evidência.

### Gaps
- Não achei nenhum repo com registro ao vivo multi-mês para ouro/petróleo intraday.
- Não verifiquei o código do repo Branly76 nem rodei qualquer replicação.
- Não há replicação independente do "Noise Area" com custos de CFD que eu tenha encontrado.

## 2. Ecossistemas Freqtrade/Hummingbot/Jesse/NautilusTrader/vn.py/Lean: alguma estratégia com resultados ao vivo/dry-run verificáveis de vários meses?

### Takeaway
Os frameworks são sérios e muito usados; as estratégias comunitárias não têm resultados ao vivo auditáveis. O exemplo "com resultados ao vivo" encontrado mostra +31% num mês e ~−21% nos 6 dias seguintes — ilustração típica de ruído.

### Cited Findings
- Frameworks mais usados (estrelas em 2026-10-20, via `gh`): vnpy/vnpy 45.954★ (CTA/CTP, China); nautechsystems/nautilus_trader 30.367★ (motor Rust orientado a eventos); hummingbot/hummingbot 20.598★ (market making cripto); freqtrade/freqtrade-strategies 5.575★; QuantConnect/Lean (não listado na busca, mas `QuantConnect/LeanReportCreator` gera relatórios de backtest e ao vivo); sphinx-quant (vnpy multi-conta, CTP); ricequant/rqalpha-mod-ctp e rqalpha-mod-vnpy (ponte para execução real de futuros).
- Repositórios de estratégias Freqtrade com estrelas: davidzr/freqtrade-strategies (565), paulcpk/freqtrade-strategies-that-work (330), werkkrew (323), TheoBrigitte "strategies, configurations and dry-runs" (133) — `gh search`, 2026-10-20. Repos comunitários avisam que números de backtest são "apenas guia aproximado" e que o hyperopt pode overfittar (um dev relatou otimização de 150 épocas 4x pior fora da amostra que os defaults) — [resumo de busca, freqtrade-strategies README](https://github.com/pandianmn/freqtrade-strategies/blob/master/README.md); [sharedcontext freqtrade-backtester](https://sharedcontext.ai/skills/external/djc00p/freqtrade-backtester)
- **Mastaaa1987/freqtrade-strategie** (140★, "Real Live Trade Results"): estratégia KamaFama_2 (derivada de E0V1E, saída por fastk, sem stop descrito); jan/2025: 92 trades, +31,32%; 1–6/fev/2025: 19 trades, ≈−21% (um dia −14,69%); exchange e timeframe não informados; win rate declarado conflitante (66% vs 95-98%) — [GitHub](https://github.com/Mastaaa1987/freqtrade-strategie)
- **strat.ninja**: o domínio redireciona para um domínio estacionado (`ww19.strat.ninja`), não consegui confirmar o ranking de dry-run (WebFetch, 2026-10-20) — [strat.ninja](https://strat.ninja/)
- **hftbacktest (nkaz001)**: framework de backtest HFT/market making com latência e posição na fila, bot ao vivo (Rust) para Binance Futures/Bybit; **não publica P&L ao vivo** — [GitHub](https://github.com/nkaz001/hftbacktest)

### Inferences
- Freqtrade/Hummingbot/hftbacktest são só cripto (exchanges), não falam MT5. NautilusTrader/Lean/vn.py são frameworks; nenhum se conecta à Infinox/MetaAPI nativamente — o valor para o Cleber está no método (backtest orientado a eventos, simulação de fila/latência), não em estratégias prontas.

### Gaps
- Não acessei Discord do freqtrade nem relatórios oficiais de dry-run; strat.ninja parece fora do ar.
- Jesse e relatórios de performance do Hummingbot (campanhas de liquidez) não verificados.

## 3. Projetos open-source de order flow / microestrutura com evidência

### Takeaway
Há boas ferramentas (gráfico de footprint, imbalance do book, reconstrução L2/L3), mas nenhuma com evidência de lucro líquido ao vivo. E order flow real não está disponível em CFD do MT5 (sem book, sem volume real).

### Cited Findings
- `alpacahq/example-hftish` (873★): exemplo de algoritmo de imbalance do book; `nkaz001/algotrading-example` (324★): backtests de imbalance do book em BTC; `gbzenobi/CSharp-NT8-OrderFlowKit` (356★, NinjaTrader 8); `murtazayusuf/OrderflowChart` (252★, footprint em plotly); `AndreaFerrante/Orderflow` (143★, tick-a-tick) — `gh search repos`, 2026-10-20. Nenhum README que eu tenha lido traz P&L ao vivo.
- hftbacktest explicitamente não mostra resultado ao vivo; o autor diz que backtest totalmente preciso às vezes não é prático — [GitHub](https://github.com/nkaz001/hftbacktest)

### Inferences
- Order flow/imbalance exige book de profundidade e volume real (futuros/exchange de cripto). Em CFD via MetaAPI só há tick volume e bid/ask do broker → **não portável**. Para BTC/ETH, o book da Binance poderia ser lido como sinal externo, mas o horizonte do edge (segundos) é incompatível com latência de MetaAPI + spread de CFD.

### Gaps
- Nenhum estudo independente de lucro líquido de imbalance do book acessível a varejo encontrado.

## 4. Agentes LLM de trading (TradingAgents, FinGPT, FinRL, AI-Trader, ai-hedge-fund): alguma evidência de que batem os custos ao vivo?

### Takeaway
Não. Os maiores repositórios em estrelas não publicam resultados ao vivo auditados; a avaliação acadêmica mais ampla (FINSABER) mostra que as vantagens somem em amostras longas/largas; a competição ao vivo Alpha Arena (17 dias, US$10k cada) teve 4 de 6 modelos com perda de 42–59%.

### Cited Findings
- Estrelas (2026-10-20): TauricResearch/TradingAgents 112.234★; virattt/ai-hedge-fund 64.108★; hsliuping/TradingAgents-CN 32.362★; HKUDS/AI-Trader 22.875★; AI4Finance FinRL 16.757★ — `gh search repos`.
- **HKUDS/AI-Trader**: anuncia "$100K Paper Trading — capital simulado", Polymarket com "dados reais + execução simulada"; não publica retornos, benchmark, período nem custos — [GitHub](https://github.com/HKUDS/AI-Trader)
- **FINSABER** (Li, Kim, Cucuringu, Ma; arXiv 2505.07078): backtests de duas décadas e >100 ativos; vantagens relatadas antes para LLMs "se deterioram significativamente"; estratégias conservadoras demais na alta e agressivas demais na baixa; recomenda foco em detecção de regime e controle de risco, não em mais complexidade de framework — [arXiv](https://arxiv.org/abs/2505.07078)
- **Alpha Arena Temporada 1 (nof1, 18/10–03/11/2025, perpétuos cripto na Hyperliquid, US$10k cada)**: Qwen3 Max US$12.231 (+22%), DeepSeek US$10.489 (+5%), Claude Sonnet 4.5 US$5.799 (−42%), Gemini 2.5 Pro US$5.445 (−46%), Grok US$4.208 (−58%), GPT-5 US$4.126 (−59%). O fundador disse que LLMs "não lidam bem com séries temporais numéricas", que era todo o contexto dado. Duração curta, sem controle estatístico — [Forklog](https://forklog.com/en/four-out-of-six-ai-models-suffer-losses-in-trading-tournament/); [helloacm](https://helloacm.com/alpha-arena-how-ai-performs-in-the-real-crypto-market/)

### Inferences
- Coerente com o histórico do próprio motor do Cleber (LLM lendo indicadores, −US$374 em 572 entradas desde 01/09, segundo o CLAUDE.md do projeto). Não há base pública para esperar que trocar de framework LLM resolva; o vencedor da Alpha Arena em 17 dias é estatisticamente indistinguível de sorte.

### Gaps
- Não verifiquei se as temporadas 1.5/2 da Alpha Arena (ações/múltiplos prompts) publicaram resultados.
- FinGPT/FinRL não têm registro ao vivo que eu tenha encontrado.

## 5. Templates clássicos chineses de CTA intraday (Dual Thrust, R-Breaker, 菲阿里四价, 空中花园, ATR breakout): código e evidência

### Takeaway
O código existe e é abundante (TqSdk, vn.py, BigQuant, QuantConnect), mas a evidência é só backtest; o teste público mais limpo (Dual Thrust em SPY 2004–2017) deu Sharpe negativo. A fama "sobreviveu 20 anos" do R-Breaker é relato de segunda mão não verificado.

### Cited Findings
- `ringoshinnytech/tqsdk-strategies` (197★): inclui Dual Thrust (bandas a partir da abertura ± range, zera antes do fim do pregão), R-Breaker (6 linhas: rompimento/observação/reversão), ORB de 30 min, rompimento em janela de tempo, reversão à VWAP intradiária; **nenhum resultado de backtest ou ao vivo publicado**; aviso "só para estudo, não é recomendação" — [GitHub](https://github.com/ringoshinnytech/tqsdk-strategies)
- `je-suis-tm/quant-trading` (11.069★) inclui Dual Thrust entre outras (gh search, 2026-10-20).
- Dual Thrust no QuantConnect: em SPY 2004–2017, Sharpe −0,17 e DD máximo 41,1% (K1/K2 fixos); funciona melhor em tendência, gera sinais falsos em mercado volátil — [QuantConnect](https://www.quantconnect.com/tutorials/dual-thrust-trading-algorithm)
- R-Breaker: regras de 6 preços a partir de máx/mín/fech do dia anterior documentadas na BigQuant; a alegação de "top 10 do S&P até 2011 por anos" aparece só como citação em fórum — [BigQuant](https://bigquant.com/wiki/doc/W7L8gBllSH); [Shinny forum](https://forum.shinnytech.com/%e6%88%90%e5%91%98/babaala/qa/reputations)

### Inferences
- Todos são portáveis para MT5 (só usam OHLC do dia anterior/abertura), mas a evidência pública é fraca/negativa e esses templates estão tão difundidos que qualquer edge residual provavelmente foi arbitrado. Para o Cleber, Dual Thrust/R-Breaker são da mesma família do ORB — o ORB pelo menos tem uma replicação independente com custo de CFD (resultado ≈0 líquido).

### Gaps
- Não encontrei estudo chinês (artigo/research de corretora) com OOS e custos em IF/IC 2020+ para R-Breaker/Dual Thrust; 菲阿里四价 e 空中花园 não foram verificados.
- `gh search` com termos em chinês ("日内策略", "股指期货 日内", "CTA 日内", "高频交易", "量化 日内") retornou ruído ou nada — a busca de repositórios do GitHub lida mal com consultas CJK; **Gitee não foi pesquisado**.
- Hugging Face e GitLab não foram pesquisados.

## Notas transversais para o relatório
- Sinais de alerta encontrados: só backtest (dws-data, jefrnc, tqsdk-strategies, Concretum SPY), custos ausentes ou só comissão (paper ORB, Concretum), filtros indefinidos escolhidos na amostra (dws-data), autorrelato ao vivo de curta duração e sem auditoria (Mastaaa1987), "paper trading" vendido como plataforma ao vivo (AI-Trader).
- Portabilidade para Infinox/MT5 a US$100: ORB 5 min e Noise Area são as únicas candidatas com fundamento acadêmico e replicação; o fator decisivo é spread/stop. Order flow, market making e HFT não são portáveis (sem book/volume real, latência MetaAPI).
