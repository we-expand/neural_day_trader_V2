# Day trade intradiário com lucro líquido comprovado: literatura acadêmica/prática (2018-2026) e decaimento de alfa

> Escopo: estratégias intradiárias em futuros/ETFs de índice, ouro, petróleo e BTC/ETH; quanto da evidência é independente, fora da amostra, com custo real e com correção estatística; e decaimento de alfa após publicação.
> Contexto do usuário: CFDs na Infinox (MT5), conta de ~US$100, janela 10h-12h BRT (= abertura de NY). Já testado no projeto SEM edge líquido: indicadores clássicos, ORB de 5 min em CFD, momentum da última meia hora (Gao 2018), Fibonacci, toque na EMA9, fade de order block. "Beat the Market" (noise area) deu levemente positivo, sem significância (1,5 ano de dado horário).
> Regra de leitura: backtest dos próprios autores NÃO é prova. Tudo abaixo separa "o autor diz" de "outra pessoa verificou".

Escala de qualidade de evidência usada (a = replicação independente, b = OOS/walk-forward real, c = custo realista, d = significância/correção por múltiplos testes).

## 1. Quais estratégias intradiárias têm a melhor evidência líquida de custo (índices, ouro, petróleo, BTC/ETH)?

### Takeaway
A única família com evidência forte, multi-mercado e mecanismo estrutural é o **momentum intradiário de mercado** (retorno do dia prevê a última meia hora), ancorado em fluxo forçado de hedge de gama/ETFs alavancados — mas a evidência mais forte é BRUTA de custo, e o único teste líquido citado é em futuro de S&P com custo de 1 tick (não CFD de varejo). Estratégias populares de varejo baseadas só em OHLCV (ORB, gap, volume, VWAP) falham em teste independente com walk-forward e custo realista em MNQ 2021-2025; "Beat the Market" e "Stocks in Play ORB" não têm replicação independente líquida localizada.

### Cited Findings

**A) Momentum intradiário de mercado — Gao, Han, Li, Zhou (2018) e seguimentos**
- Original: o retorno da primeira meia hora (medido desde o fechamento anterior) do SPY prevê o retorno da última meia hora, 1993-2013; efeito mais forte em dias voláteis, de alto volume, recessão e notícia macro — [resumo das replicações/original](https://c.mql5.com/forextsd/forum/173/intraday_momentum_-_the_first_half-hour_return_predicts_the_last_half-hour_return.pdf); [Hull/Wen et al. citando Gao 2018 em SPY e outros 10 ETFs](https://hull-repository.worktribe.com/OutputFile/3303156).
- Replicação multi-país (16 mercados desenvolvidos): previsibilidade significativa em 12 de 16 mercados, dentro e fora da amostra, seguindo o desenho de regressão original — [Nottingham repository](https://nottingham-repository.worktribe.com/OutputFile/5273196). Qualidade: (a) sim, (b) sim, (c) não verificado, (d) parcial.
- Ásia-Pacífico: efeito "não tão difundido" quanto nos EUA; presente principalmente em China e Japão, fraco na Coreia, ausente em Hong Kong e Singapura — [Monash repository](https://researchmgt.monash.edu/ws/files/519509174/494419119_oa.pdf). Resultado negativo relevante: não é universal.
- Petróleo: Wen, Indriawan, Lien, Xu (Energy Journal 2023) — em dias de estoque EIA o 3º meio-período prevê a última meia hora; em dias sem EIA só a 1ª meia hora prevê, e essa previsão vem principalmente do componente overnight — [IAEE resumo executivo](https://www.iaee.org/ej/ejexec/ej44-5-Xu-exsum.pdf); [IDEAS](https://ideas.repec.org/a/aen/journl/ej44-5-xu.html). Outro estudo: 1ª meia hora do ETF de petróleo prevê a última — [IDEAS JFM 2020](https://ideas.repec.org/a/wly/jfutmk/v40y2020i4p632-650.html).
- Commodities chinesas (cobre, aço, soja, farelo): 1ª meia hora prevê última meia hora nos 4 contratos, mais forte em metais com alto volume/volatilidade — [Hull repository / Jin, Kearney, Li, Yang JFM](https://hull-repository.worktribe.com/OutputFile/3303156).
- Bitcoin: Shen, Urquhart, Wang (Financial Review, 2022) — 1ª meia hora (definida por volume, já que BTC é 24h) prevê última meia hora; "ganhos econômicos substanciais" em timing, principalmente em quedas; mecanismo atribuído a provisão de liquidez — [Birmingham](https://research.birmingham.ac.uk/en/publications/bitcoin-intraday-time-series-momentum/); [Reading eprints](https://reading-9.eprints-hosting.org/100181/3/21Sep2021Bitcoin%20Intraday%20Time-Series%20Momentum.R2.pdf). Custo: não verificado no snippet — tratar como bruto.
- Ouro: NÃO encontrei estudo acadêmico de momentum intradiário em futuro de ouro — [busca sem resultado; ver Hull/IAEE acima].

**B) Hedging demand / gama — Baltussen, Da, Lammers, Martens (JFE 2021, vol. 142, 377-403)**
- 60+ futuros (ações, títulos, commodities, moedas), 1974-2020: o retorno dos últimos 30 min é previsto pelo retorno do resto do dia (do fechamento anterior até 30 min antes do fechamento); "momentum intradiário de mercado forte em toda parte", que REVERTE nos dias seguintes; ligado ao hedge de gama curta de market makers de opções e ETFs alavancados — [PDF do autor, abstract](https://www3.nd.edu/~zda/intramom.pdf); [EUR pure](https://pure.eur.nl/en/publications/hedging-demand-and-market-intraday-momentum/).
- Sharpe das estratégias de timing: 0,87 a 1,73 (conclusão do paper) — [PDF do autor](https://www3.nd.edu/~zda/intramom.pdf).
- **Custo**: os autores declaram textualmente que NÃO consideram custos de transação e que a estratégia "pode não ser explorável para muitos investidores" após custo; único teste líquido mencionado: futuro de S&P 500 com custo igual a 1 tick ainda dá Sharpe líquido positivo — [PDF do autor, p. 386](https://www3.nd.edu/~zda/intramom.pdf). Qualidade: (a) o efeito em si é replicação ampliada de Gao; (b) subamostras 1974-1999 e 2000-2020 ambas presentes; (c) NÃO, salvo o teste de 1 tick; (d) t-stats fortes, sem correção explícita por múltiplos testes observada.
- Barbon, Beckmeyer, Buraschi, Moerke (SFI 22-40): efeitos de gama de opções persistem em toda a amostra, mas os de ETFs alavancados DIMINUEM significativamente ao longo do tempo; fluxo de LETF é "perfeitamente previsível" e por isso atrai mais provisão de liquidez e tem efeito mais curto; efeitos revertem na abertura do dia seguinte — [SFI](https://www.sfi.ch/en/publications/n-22-40-liquidity-provision-to-leveraged-etfs-and-equity-options-rebalancing-flows-evidence-from-end-of-day-stock-prices); [SSRN](https://papers.ssrn.com/abstract=3925725); [página do autor](https://abarbon.com/papers/liquidity-provision-to-leveraged-etfs-and-equity-options-rebalancing-flows).
- Contraponto jornalístico (não peer-reviewed): JPMorgan estimou ~US$15 bi de venda de fundos alavancados/inversos em 3/set/2024, maior onda desde a pandemia; universo de LETF cresceu (recorde US$117 bi) — [Bloomberg via Tiger](https://www.itiger.com/news/2466019752).

**C) "Beat the Market" / noise area — Zarattini, Aziz, Barbon (2024, SFI 24-97)**
- Autores: SPY 2007-início 2024, retorno total 1.985% LÍQUIDO de custos, 19,6% a.a., Sharpe 1,33; entra quando o preço sai da "noise area" e usa trailing stop dinâmico — [SFI](https://www.sfi.ch/de/publications/n-24-97-beat-the-market-an-effective-intraday-momentum-strategy-for-s-p500-etf-spy); [Concretum (empresa do autor)](https://concretumgroup.com/beat-the-market-an-effective-intraday-momentum-strategy-for-sp500-etf-spy/).
- Regras da banda: abertura do dia ± média do movimento absoluto desde a abertura até o minuto HH:MM nos últimos 14 dias, multiplicador 1, ajuste pelo gap overnight — [TradingView "Concretum Bands" open-source](https://ar.tradingview.com/script/CUpWCZhe-Concretum-Bands).
- Conflito de interesse: Zarattini dirige a Concretum, que comercializa a abordagem — [Concretum](https://concretumgroup.com/beat-the-market-an-effective-intraday-momentum-strategy-for-sp500-etf-spy/).
- Replicação independente líquida: NÃO localizada (só reimplementações do indicador) — [busca; TradingView](https://ar.tradingview.com/script/CUpWCZhe-Concretum-Bands). Qualidade: (a) não; (b) não declarado; (c) dos autores; (d) não.

**D) ORB "Stocks in Play" — Zarattini, Barbon, Aziz (2024)**
- Regras (recriação QuantConnect): range dos primeiros 5 min; universo das 1.000 ações americanas mais líquidas, preço > US$5, ATR > US$0,50; opera as 20 mais "in play" (volume dos 5 primeiros min vs média de 14 dias); entra no rompimento — [QuantConnect](https://www.quantconnect.com/research/18444/opening-range-breakout-for-stocks-in-play/).
- Sharpe reportado: 2,4 com beta ~0 na recriação QuantConnect; resumo secundário cita 2,81 — divergência não resolvida; não confirmei se é líquido — [QuantConnect](https://www.quantconnect.com/research/18444/opening-range-breakout-for-stocks-in-play/); [letsdatascience](https://www.letsdatascience.com/news/traders-adopt-orb-strategy-for-stocks-in-play-19394da2).
- QuantConnect testou ranges de 5-25 min e universos de 500-1500; 5 min foi o melhor — ou seja, a escolha do parâmetro é in-sample — [QuantConnect](https://www.quantconnect.com/research/18444/opening-range-breakout-for-stocks-in-play/).
- **Não se aplica a CFD de índice**: o edge depende de SELEÇÃO cross-sectional de ações individuais "em jogo" (volume anormal, catalisador), não de índice — [QuantConnect](https://www.quantconnect.com/research/18444/opening-range-breakout-for-stocks-in-play/).

**E) Teste independente de falsificação — Mesfin (arXiv 2605.04004, maio 2026)**
- MNQ (Micro Nasdaq), 72.604 barras de 5 min RTH, dez/2021-ago/2025 (947 dias), walk-forward com janela expansiva, entrada na abertura da barra seguinte; custo round-trip 2,0 pontos (US$4/micro) incluindo spread, taxas e slippage conservador; 5 critérios simultâneos (t ≥ 2 OOS líquido, ≥30 trades/fold, líquido > 0, direção estável em 2023/24/25, permutação p<0,05) — [arXiv PDF](https://arxiv.org/pdf/2605.04004).
- Resultado: 14 famílias, NENHUMA passa. 11 falham porque o retorno BRUTO máximo é 0,07-1,50 ponto/trade, abaixo do piso de 2,0 pontos — [arXiv PDF](https://arxiv.org/pdf/2605.04004).
- ORB: long saindo em 1 barra −0,82 pt líquido; long em 15 barras +2,82 pt líquido, t=0,88 (447 trades OOS), instável por ano; short em 1 barra −3,45; short em 15 barras −2,16; entrada em pullback −4,44 — [arXiv PDF, Tabela 4](https://arxiv.org/pdf/2605.04004).
- Gap continuation short: bruto +16,53, líquido +14,52 pt, t=1,46 — falha estabilidade anual e trades por fold; classificador VVG +13,49 pt, t=1,26 em 35 trades — [arXiv PDF](https://arxiv.org/pdf/2605.04004). (Digest NEP cita t=3,23, N=22 para o gap — versão diferente; conflito) — [NEP](https://nep.repec.org/nep-mst/2026-05-18).
- Ouro (MGC, 1.091 dias, custo 0,50 pt): reversão à média Ornstein-Uhlenbeck negativa em TODAS as configurações — [arXiv PDF, Tabela 9](https://arxiv.org/pdf/2605.04004).
- Ressalva: os 2 "controles positivos" (RTH Confluence t=3,11; London Signal B t=4,30) são do próprio autor, com 53+ combinações de parâmetro testadas e um GMM ajustado só em 2022; o próprio autor diz que o t=3,11 deve ser lido com essas limitações; e o London Signal B INVERTE de sinal com 1 barra de atraso — [arXiv PDF, Tabelas 10-12 e §7](https://arxiv.org/pdf/2605.04004). Não é evidência de edge, é evidência de fragilidade.
- Autor é pesquisador independente, paper não revisado por pares — [arXiv PDF](https://arxiv.org/pdf/2605.04004).

**F) ORB em futuros (literatura mais antiga)**
- Não localizei o paper de Holmberg/Lönnbark/Lundström (ORB em petróleo) para confirmar — busca só trouxe tese de mestrado com dado diário e scripts de TradingView com números autorreportados (PF 1,178) — [VSE thesis](https://vskp.vse.cz/english/53835); [TradingView](https://tr.tradingview.com/script/ckyhNuTg-ORB/).

**G) Anúncio do FOMC (pre-FOMC drift)**
- Kurov, Wolfe, Gilbert (Finance Research Letters 2021): estendendo Lucca-Moench (1994-2011) até dez/2019, o drift pré-FOMC praticamente sumiu depois de 2015, com e sem coletiva — [IDEAS](https://ideas.repec.org/a/eee/finlet/v40y2021ics1544612320315956.html); [PDF Skidmore](https://www.skidmore.edu/economics/documents/KurovWolfeGilbert-TheDisappearingPre-FOMC-Announce-Drift-200914.pdf).
- Contraponto: drift grande quando a volatilidade implícita está alta e ~zero quando baixa (variação temporal, não morte) — [Quantpedia](https://quantpedia.com/fomc-equity-drift-occurs-in-periods-of-high-uncertainty/); Ignatieva & Ohashi (2025) acham drift mas efeito de coletiva de curta duração — [IDEAS](https://ideas.repec.org/a/taf/applec/v57y2025i17p2021-2037.html).

**H) Overnight vs intraday**
- Lou, Polk, Skouras ("A tug of war"): lucros de momentum (ações individuais, EUA 1993-2013) são ganhos inteiramente OVERNIGHT; outras estratégias, intraday, com sinais opostos — [LSE PDF](https://personal.lse.ac.uk/polk/research/TugOfWar.pdf); [CXO](https://www.cxoadvisory.com/calendar-effects/momentum-happens-at-night/). É cross-section de ações e sem custos — não é estratégia de day trade em índice.

**I) Cripto: sazonalidade horária**
- Baur, Cahill, Godfrey, Liu: >15 milhões de observações, 7 exchanges — efeitos variáveis no tempo, sem padrão consistente; conclusão de eficiência — [UWA](https://research-repository.uwa.edu.au/en/publications/bitcoin-time-of-day-day-of-week-and-month-of-year-effects-in-retu/).
- Quantpedia (Gemini, 2015-2022): nenhuma hora estatisticamente negativa; regra "compra 21:00 UTC, vende 23:00 UTC" ~33% a.a. reportado, sem confirmação de ser líquido — [Quantpedia](https://quantpedia.com/are-there-any-simple-calendar-effects-in-bitcoin-market/).
- Funding rate / fim de semana / sessões Ásia-EUA: nenhum estudo com custo líquido localizado nesta rodada.

**J) Regras técnicas em futuros com correção de data snooping**
- Park & Irwin (reality check, futuros EUA 1985-2004): melhores regras com lucro significativo em só 2 de 17 contratos; em geral não lucrativas após corrigir data snooping; outro estudo: lucros de 1978-84 em 12 futuros não estavam mais disponíveis em 1985-2003 — [AgEcon](https://ageconsearch.umn.edu/record/19039); [farmdoc](https://farmdoc.illinois.edu/?p=24283).
- Hsu & Kuan (2005): 39.832 regras em 4 índices de ações dos EUA, 1990-2003, dado diário, com teste de data snooping — [dailyspeculations](https://dailyspeculations.com/castaldo/hsu.html). Hsu, Taylor, Wang (2016) acham excesso de lucratividade em 30 moedas mesmo após correção — [HKU](https://hub.hku.hk/handle/10722/229640). Resultados mistos por mercado.

### Inferences
- Ranking de evidência (do mais forte ao mais fraco, para o caso do usuário):
  1. **Momentum intradiário de mercado (Gao/Baltussen)** — melhor nota em (a),(b),(d); fraca em (c). Mecanismo estrutural (hedge de gama). MAS: o projeto JÁ testou a versão Gao em CFD sem edge líquido, o que é consistente com Baltussen dizer que o efeito é bruto e só citar líquido com custo de 1 tick em futuro de S&P. Custo de CFD de varejo (spread de índice na Infinox, que o projeto mediu 8-10x mais caro 17h-21h BRT — justamente a janela da última meia hora americana, 16h30-17h BRT) provavelmente mata o efeito.
  2. **Pre-FOMC drift** — replicado e depois FALSIFICADO pós-2015; não usar como regra fixa.
  3. **Noise area / Beat the Market** — só evidência dos autores (com conflito de interesse); resultado do projeto (levemente positivo, não significativo) é exatamente o esperado de um efeito pequeno ou inexistente após custo.
  4. **Stocks in Play ORB** — não aplicável a CFD de índice (depende de seleção cross-sectional de ações).
  5. **ORB/gap/VWAP/volume em índice com OHLCV** — falsificado independentemente em MNQ com custo realista (Mesfin 2026), o que bate com o teste próprio de ORB de 5 min em CFD.
- Aplicabilidade a CFD com conta de US$100: em MNQ o piso de custo é ~2 pontos (~0,8-1,8 bp); um CFD de NAS100 de varejo tem spread tipicamente maior que o futuro micro, portanto o piso é pior que o do teste em que 11 de 14 famílias já morreram no custo bruto. Nenhuma estratégia listada tem evidência líquida a custo de varejo de CFD.
- Efeitos que dependem da ÚLTIMA meia hora americana caem fora da janela 10h-12h BRT do usuário; nada com evidência sólida aponta edge específico na janela de abertura de NY para índice.

### Gaps
- Números exatos de Gao 2018 (R², Sharpe da estratégia de timing, custo) não foram verificados nesta rodada — não reportar de memória.
- Nenhuma replicação independente líquida de "Beat the Market" ou de "Stocks in Play" localizada; seções de sensibilidade a custo dos papers originais não lidas.
- Ouro intradiário: nenhum estudo acadêmico de momentum intradiário em futuro de ouro achado; só o teste negativo de reversão em MGC (Mesfin).
- ETH intradiário, funding rate e efeito fim de semana em cripto: sem estudo com custo líquido localizado.
- Paper de ORB em petróleo (Holmberg et al.) não verificado.
- Efeitos de opções 0DTE/gama de dealer em intraday pós-2022 (literatura recente) não cobertos nesta rodada.

## 2. Decaimento de alfa após publicação

### Takeaway
McLean & Pontiff (JF 2016): retornos de 97 preditores cross-sectionais caem 26% fora da amostra e 58% após a publicação (≈32 pp atribuídos a investidores aprendendo com o paper). Para regras técnicas em futuros há evidência de que os lucros sumiram já nos anos 1980-2000; para o momentum intradiário ligado a ETFs alavancados há evidência de enfraquecimento ao longo do tempo, enquanto o canal de gama de opções persiste.

### Cited Findings
- McLean & Pontiff (2016): 97 variáveis; retorno de portfólio 26% menor fora da amostra e 58% menor após publicação; o declínio fora da amostra é teto do efeito de data mining; a diferença (~32%) é atribuída a trading informado pela publicação — [Gwern PDF](https://Www.Gwern.net/doc/economics/2016-mclean.pdf); [Ivey PDF](https://ivey.uwo.ca/media/3775549/pontiff.pdf). Versão de 2013 (82 características) dava ~35% pós-publicação — usar a versão publicada — [Bocconi draft](https://finance.unibocconi.eu/sites/default/files/files/media/attachments/The%2520Observation%2520Effect%2520%282%2920130502142550.pdf).
- Contraponto sobre replicabilidade: Chen & Zimmermann acham que quase todos os achados cross-sectionais replicam; Jensen, Kelly, Pedersen também acham a maioria significativa — [arXiv 2209.13623](https://arxiv.org/pdf/2209.13623). Fonte secundária (fórum) cita Hou-Xue-Zhang: só 36% sobrevivem a replicação robusta — [AcadiFi](https://www.acadifi.com/community/publication-bias-in-anomalies) (secundário, não verificado no original).
- Técnico em futuros: lucros substanciais de 1978-84 em 12 futuros não estavam mais disponíveis em 1985-2003; após data snooping, regras não lucrativas em geral — [AgEcon / Park & Irwin](https://ageconsearch.umn.edu/record/19039).
- Intradiário estrutural: efeito de LETF decai significativamente no tempo; gama de opções persiste — [SFI 22-40](https://www.sfi.ch/en/publications/n-22-40-liquidity-provision-to-leveraged-etfs-and-equity-options-rebalancing-flows-evidence-from-end-of-day-stock-prices).
- Evento: pre-FOMC drift (publicado por Lucca-Moench 2015) desaparece após 2015 — [IDEAS](https://ideas.repec.org/a/eee/finlet/v40y2021ics1544612320315956.html).
- Baltussen: momentum intradiário presente nas duas subamostras 1974-1999 e 2000-2020 (não decaiu até 2020) — [PDF do autor](https://www3.nd.edu/~zda/intramom.pdf).

### Inferences
- Regra prática: descontar ≥50% do retorno publicado de qualquer anomalia antes de custo; para estratégias de varejo intradiárias amplamente divulgadas (ORB, noise area em 2024), o decaimento pós-publicação se soma a custos de CFD que já são maiores que os dos papers.
- Coincidência temporal suspeita no exemplo FOMC: o efeito sumiu logo após a publicação de 2015 — consistente com McLean-Pontiff, embora os autores atribuam à menor incerteza.

### Gaps
- Não encontrei estudo de decaimento pós-publicação ESPECÍFICO para estratégias intradiárias/técnicas no estilo McLean-Pontiff (2018-2026).
- Jacobs & Müller (replicação internacional de decaimento) não localizado nesta rodada.
- Não há medição do decaimento do "Beat the Market" ou do "Stocks in Play" após 2024 (amostra pós-publicação ainda curta).

## 3. Efeitos estruturais (fluxo forçado) vs mineração de padrão

### Takeaway
Os efeitos com mecanismo de fluxo forçado (hedge de gama de opções, rebalanceamento de ETF alavancado, fluxo de fim de dia) são os que replicam em dezenas de mercados e décadas — mas são concentrados no fim do pregão, pequenos por trade e revertem no dia seguinte; padrões só de OHLCV (ORB, gap, volume, Fibonacci, reversão) não têm mecanismo e falham em teste independente com custo.

### Cited Findings
- Mecanismo: hedge de gama curta obriga a operar na direção do preço, criando momentum; liga-se a market makers de opções e ETFs alavancados — [Baltussen et al., JFE 2021](https://www3.nd.edu/~zda/intramom.pdf).
- Hedge ocorre principalmente na última meia hora (~15:30 ET) — [EFMA 2021](https://www.efmaefm.org/0EFMAMEETINGS/EFMA%20ANNUAL%20MEETINGS/2021-Leeds/papers/EFMA%202021_stage-2049_question-Full%20Paper_id-237.pdf).
- Fluxo de LETF é perfeitamente previsível, atrai liquidez e por isso tem efeito curto e decrescente; gama de opções, com timing flexível, persiste — [SFI 22-40](https://www.sfi.ch/en/publications/n-22-40-liquidity-provision-to-leveraged-etfs-and-equity-options-rebalancing-flows-evidence-from-end-of-day-stock-prices).
- Efeito é pressão de preço temporária: reverte na abertura seguinte / nos dias seguintes — [SFI 22-40](https://www.sfi.ch/en/publications/n-22-40-liquidity-provision-to-leveraged-etfs-and-equity-options-rebalancing-flows-evidence-from-end-of-day-stock-prices); [Baltussen](https://www3.nd.edu/~zda/intramom.pdf).
- Petróleo: previsibilidade ligada a evento estrutural (relatório EIA) e a traders informados/menor liquidez — [IAEE](https://www.iaee.org/ej/ejexec/ej44-5-Xu-exsum.pdf).
- BTC: momentum intradiário atribuído a provisão de liquidez, não a informação tardia — [Reading eprints](https://reading-9.eprints-hosting.org/100181/3/21Sep2021Bitcoin%20Intraday%20Time-Series%20Momentum.R2.pdf).
- OHLCV puro: o retorno bruto máximo (0,07-1,50 pt) fica abaixo do custo em 11 de 14 famílias em MNQ; o autor interpreta como equilíbrio esperado em mercado competitivo — [arXiv 2605.04004](https://arxiv.org/pdf/2605.04004).

### Inferences
- Classificação para o usuário:
  - Estrutural (maior chance de sobreviver, mas difícil de capturar em CFD): momentum de fim de dia por gama/LETF (índices dos EUA; também commodities/moedas em Baltussen), previsibilidade em dia de EIA (petróleo).
  - Estrutural mas morto/condicional: pre-FOMC drift (só em alta incerteza, se tanto).
  - Mineração/padrão (já falsificados ou sem replicação): ORB em índice, gap, VWAP, volume, Fibonacci, EMA9, order block, sazonalidade horária de BTC.
  - Sem replicação independente (julgar como não comprovado): noise area (Beat the Market), Stocks in Play.
- Para conta de US$100 em CFD: o efeito estrutural mais robusto ocorre às 16h30-17h BRT (última meia hora de NY), fora da janela 10-12h, e coincide com spreads caros já medidos no projeto. A inferência honesta é que a literatura NÃO oferece estratégia intradiária com lucro líquido comprovado a custo de CFD de varejo nesses ativos.

### Gaps
- Não medi (nem achei medição) do tamanho médio por trade do momentum da última meia hora em pontos de NAS100/SPX500 versus spread típico de CFD Infinox — seria o teste decisivo.
- Literatura 2023-2026 sobre gama de dealers com opções 0DTE e seu efeito intradiário (direção do efeito pode ter mudado) não coberta.
- Rebalanceamento de fim de dia de LETF de cripto/ETF spot de BTC (2024+) sem estudo localizado.
