# Comunidade quant chinesa: intraday (日内) que dá lucro depois do custo

> Notas de pesquisa (2026-10-20). Fontes em chinês e inglês, coletadas por busca web. **Limitação geral:** a busca devolveu pouco conteúdo de dentro de JoinQuant/RiceQuant/BigQuant/掘金/优矿/fórum vn.py/知乎 (conteúdo fechado ou mal indexado). Os achados mais sólidos vêm de imprensa financeira chinesa (中证网, 第一财经, 格隆汇, 同花顺), de estatísticas do campeonato do 期货日报 e de artigos acadêmicos. Tudo que é 课程/卖策略 ou "经验帖" de fórum está marcado como tal.

## 1. Quais estratégias intraday têm registro real (实盘) ou ranking de simulação (模拟盘) de longo prazo?

### Takeaway
Não encontrei NENHUM registro auditado, público e de longo prazo de estratégia intraday específica (Dual Thrust, R-Breaker, order flow etc.) nas plataformas da comunidade. A única base de dados "auditada" grande é o campeonato do 期货日报 (contas reais monitoradas pela 中国期货保证金监控中心), e ela mostra que **~79% das contas perdem**, que o grupo de varejo pequeno (轻量组) **nunca** ficou positivo no agregado, e que só o grupo quant (量化组) fechou positivo, com lucro líquido pequeno.

### Cited Findings
- 20º campeonato nacional (期货日报), parcial até 24/09/2026: 169.529 contas, só 36.223 lucrativas (~21%); prejuízo líquido acumulado de **¥5,978 bilhões**; **taxas acumuladas de ¥2,393 bilhões** (quase 40% do prejuízo total é custo de transação). — [格隆汇](https://m.gelonghui.com/p/6812780)
- No mesmo campeonato, o 轻量组 (conta de ¥1.000 a < ¥1 milhão; 159.288 contas) "nunca mostrou lucro agregado" e perdeu mais de ¥4 bilhões — é a principal fonte de perdas. O 重量组 ainda perdia > ¥1,4 bilhão. — [格隆汇](https://m.gelonghui.com/p/6812780)
- O 量化组 (1.558 contas) foi o único grupo com lucro agregado, mas com lucro líquido acumulado abaixo de ¥100 milhões; o texto diz que "仍有不少策略出现失效亏损" e que a vantagem do quant vem mais de **disciplina de risco (stop automático, sizing dinâmico) do que de taxa de acerto alta**. — [格隆汇](https://m.gelonghui.com/p/6812780)
- Até 28/08/2026: 164,4 mil contas, ¥570,43 bi de capital, 37.546 lucrativas; proporção de lucrativos por grupo: 高净值组 48,26%, 重量组 43,41%, 量化组 41,82% (caindo), 轻量组 21,45%. — [同花顺](https://news.10jqka.com.cn/20260901/c679482552.shtml)
- O campeão do 重量组 2026 (林波) usa "长线估值+中线情绪" — swing/posição, contrário ao sentimento, usando só 1/5 a 1/4 do capital; ou seja, **não é intraday**. — [同花顺](https://news.10jqka.com.cn/20260901/c679482552.shtml)
- Estudo da 华泰期货 (jun/2026) sobre o "十年特别奖": top 100 contas do ranking de 10 anos, 11ª a 20ª edição, 10.052 registros conta–edição–produto, focado em saber se o lucro é concentrado ou diversificado por produto; o resumo NÃO traz estatística de período de holding. — [发现报告 / 华泰期货](https://www.fxbaogao.com/detail/5459868) (página não abriu no fetch; dados vêm do snippet de busca)
- Dado antigo: em 2016, contas do 程序化组 mostradas na 排排网 tinham 47,65% de contas lucrativas. — [中证网 2016](https://cs.com.cn/zzqh2020/201606/t20160627_4998916.html) (via snippet de busca)

### Inferences
- O "lucro comprovado" que existe no campeonato está concentrado em contas grandes, de posição/swing e quant com controle de risco — não em intraday de conta pequena. Uma conta de ~US$100 está estatisticamente no perfil do 轻量组, o grupo que só perde no agregado.
- O fato de taxas somarem ~40% da perda líquida do campeonato é a evidência mais forte (e transferível) de que **custo de giro é o assassino do intraday de varejo**.
- Para o produto do Cleber: nenhuma "receita intraday" chinesa vem com track record verificável que justifique copiar regra.

### Gaps
- Não achei rankings de longo prazo de 模拟盘 em JoinQuant/RiceQuant/BigQuant/掘金 com estratégias intraday nomeadas; as páginas de comunidade não foram indexadas/retornadas.
- Não achei estatística oficial do campeonato separando contas intraday vs. swing.
- Não consegui abrir o relatório da 华泰期货 completo.

## 2. O que os praticantes chineses dizem que funciona intraday hoje (日内CTA 突破, 动量/反转, 订单流, 高频因子, T0, 套利)? O que decaiu?

### Takeaway
O consenso é: (a) breakout clássico (Dual Thrust / R-Breaker) só funciona em mercado com tendência e é muito sensível a parâmetro/custo — vira "teste de livro" sem prova de vida real; (b) o único padrão intraday com evidência acadêmica razoável na China é **momentum de fim de dia (尾盘动量)** no CSI300, mas com amostras antigas e em ETF; (c) alta frequência de verdade (T0, 高频CTA) depende de custo de exchange, velocidade e capacidade minúscula, e é a primeira coisa morta por regulação; (d) order flow aparece quase só em material de curso/plataforma, sem evidência de lucro.

### Cited Findings
- Dual Thrust: "funciona melhor em mercado com tendência, mas dispara sinais falsos em mercado mais volátil"; parâmetros K1/K2 costumam ser tirados do ótimo histórico (risco de overfitting). — [QuantConnect](https://www.quantconnect.com/tutorials/dual-thrust-trading-algorithm); [TradingView script](https://www.tradingview.com/script/7Q7nTaV3-BTCUSD-Dual-Thrust-1H)
- 尾盘动量 no CSI300 (Lu Yang, 2021, dados 2012–2017): o retorno da 6ª/7ª meia hora prevê a meia hora seguinte; estratégia em ETF com excesso anual de ~9,67%. — [CFRI / RePEc](https://ideas.repec.org/a/eme/cfripp/cfri-06-2021-0106.html)
- Estudo comparando S&P500 e CSI300: no S&P500 a primeira meia hora prevê a última; durante o choque da pandemia, o efeito da última meia hora deixou de ser significativo nos dois mercados. — [ZČU dspace](https://dspace5old.zcu.cz/handle/11025/46501?locale=en)
- Futuros do CSI300 (1 min): retorno absoluto intradiário em forma de "LM", volume em "WV"; a taxa de mispricing (期现) tem reversão à média "manhã alta, tarde baixa", e estratégia de arbitragem foi válida dentro e fora da amostra (artigo antigo, 2015). — [管理科学学报](https://jmsc.tju.edu.cn/jmsc/article/abstract/20150107)
- 高频/日内 CTA e custo: depois do 限仓 de 2021, as taxas intraday/overnight subiram muito, e várias estratégias CTA de média/alta frequência ficaram "无法交易" em certos produtos porque o lucro esperado ficou abaixo da taxa; a gestora de alta frequência 泽源 fechou para novos aportes, com capacidade estimada da estratégia intraday em ~¥1 bi. — [cls.cn via resumo de busca](https://www.cls.cn/detail/2201297) (o artigo do 中证网 de 2021 veio com encoding corrompido; o detalhe vem do snippet de busca e não foi verificado no texto completo)
- Fim de 2025: com a expectativa regulatória de "拔网线" (tirar vantagem de colocation/velocidade), o mercado avalia que quem sofre é quem vive de velocidade (T0, 打板), com quase nenhum impacto no médio/baixo giro. — [cls.cn / lanjinger](https://www.lanjinger.com/d/1765970980524963734) (via snippet)
- Order flow / 足迹图: os resultados foram quase só material de plataforma/corretora (NinjaTrader etc.), sem evidência independente de lucro; uma das fontes nota que exige dado em tempo real caro e muito treino. — [NinjaTrader blog](https://ninjatrader.com/futures/blogs/ninjatrader-order-flow)
- Exemplo de fórum/QA (ilustrativo, não auditado): estratégia intraday de alta frequência com ~20% a.a. sem custo vira **−5%** com taxa + ~1 tick de slippage; estratégia de baixa frequência (holding > 6 meses) perde só ~1 p.p. com o mesmo custo. — [理财 cofool QA](https://licai.cofool.com/ask/qa_7433795.html)
- Outro exemplo ilustrativo: 20% a.a. com slippage zero → ~8% com slippage de 2 bps → ~15% filtrando ativos ilíquidos. — [理财 cofool QA](https://licai.cofool.com/ask/qa_7434380.html)
- Motivos citados para backtest ≠ real: preenchimento ideal sem slippage/latência; parâmetros escolhidos com todo o histórico ("开卷考试"), com recomendação de walk-forward. — [V2EX](https://www.v2ex.com/t/1199556); [新浪 / 交易使徒](https://www.sina.cn/news/detail/5293448497201789.html)

### Inferences
- **Transfere para os CFDs do Cleber:** a lição de custo (spread de CFD funciona como o "平今手续费" chinês: um custo fixo por giro que come estratégia de alvo pequeno); o risco de overfitting em breakout de abertura; a ideia de momentum de fim de dia (no S&P500 há literatura análoga — Gao et al. 2018 —, que este projeto já testou sem efeito, segundo o CLAUDE.md de 15/10).
- **NÃO transfere:** arbitragem 期现/跨期 e T0 (dependem de estrutura de mercado chinesa, colocation, cota de hedge); os padrões "compra antes do fechamento, vende na abertura", ligados ao T+1 das ações A, não existem no NAS100/SPX.
- A janela do Cleber (10:00–12:00 BRT = abertura de NY) é o equivalente à "primeira meia hora"; a evidência chinesa/ocidental fala mais de **primeira meia hora → última meia hora** do que de operar dentro da abertura.

### Gaps
- Não achei post de 知乎/vn.py/聚宽 com histórico real de R-Breaker ou Dual Thrust em 2020–2026 (nem a favor, nem contra, com números).
- Não achei evidência chinesa de que "订单流" dê lucro em conta real.
- Não verifiquei, no texto completo, o número de capacidade ¥1 bi do 泽源 nem a data exata.

## 3. Campeonatos de futuros com resultado auditado: que estilos dominam o topo e o que os vencedores descrevem?

### Takeaway
Os relatos dos vencedores convergem em **gestão de capital e corte de perda acima do sinal**: "看大做小" (o timeframe maior define o lado, o menor define a entrada), stop curto, posição pequena em relação ao capital e disciplina. O topo multianual é dominado por swing/posição e quant com controle de risco; os vencedores intraday são casos individuais com relatos não verificáveis.

### Cited Findings
- 丁伟锋 (campeão do 轻量组, 9ª edição; trader intraday/swing curto): método de "周期共振、看大做小" — o período maior dá a direção, a entrada é feita por padrão gráfico no intraday; stop definido na entrada; mesmo padrão = mesma regra de entrada e saída; taxa de acerto **autodeclarada** de ~65%; "资金管理最重要"; diz ter **perdido por 6 a 7 anos** antes de ficar consistente. — [新浪财经 2020 (期货日报)](https://finance.sina.cn/futuremarket/qszx/2020-11-22/detail-iiznezxs3062835.d.html)
- Campeão do 重量组 2026: posição/swing com base em valuation de longo prazo + sentimento contrário de médio prazo; usa só 1/5 a 1/4 do capital e separa o resto como reserva de margem. — [同花顺](https://news.10jqka.com.cn/20260901/c679482552.shtml)
- Lição oficial do texto do campeonato 2026: "敬畏风险、守住本金才是第一要义"; muitas contas pequenas nem tinham acesso a futuros de índice (o produto mais lucrativo do ano: IM/CSI1000, depois cobre, título de 30 anos, farelo de soja, IC, borracha). Ouro, prata, coque e **petróleo** estiveram entre os maiores destruidores de capital em 2026. — [格隆汇](https://m.gelonghui.com/p/6812780)

### Inferences
- "看大做小" é praticamente a regra do Cleber ("1H dá a direção, 5m dá a entrada"); vale notar que o CLAUDE.md registra que essa regra, testada em 2 anos de BTC/ETH, deu 47–50% de acerto, ou seja, sem vantagem. O relato chinês é testemunho de sobrevivente, não evidência.
- O detalhe de que ouro/petróleo foram armadilha em 2026 na China é específico do contrato chinês e do ano; não é regra.

### Gaps
- Não achei uma compilação multianual dos campeões com a classificação de estilo (intraday vs. swing) e o resultado nos anos seguintes (sobrevivência dos campeões).
- Os sites 七禾网 não retornaram nas buscas.

## 4. Lições dos fundos 私募 intraday/alta frequência (restrições de 2015, anos recentes)

### Takeaway
A história do intraday em futuros de índice chineses é dominada por **regulação de custo**: em 2015 a taxa de fechamento no mesmo dia foi multiplicada e a abertura intraday ficou limitada a 10 lotes, o que matou a estratégia; ela só "ressuscitou" parcialmente em 2018–2019 com o corte de taxas. Em 2024–2026, CTA subjetivo/de tendência bateu o quant, e o CTA quantitativo depende de haver tendência — o mesmo de sempre.

### Cited Findings
- Set/2015 (CFFEX): margem não-hedge para 40%, taxa de fechamento intraday (平今) para **0,23% (万分之二十三)**, mais de 10 lotes abertos no dia por produto = "negociação anormal"; depois disso o volume de futuros de índice "despencou". — [第一财经](https://www.yicai.com/news/100071252.html)
- Dez/2018: limite intraday de 20 lotes por produto → 50 por contrato; 平今 de 0,069% → 0,046%. Abr/2019: limite → 500 lotes por contrato (hedge sem limite), 平今 → 0,0345%. Uma gestora disse que o hedge quant "完全复活", mas que para o intraday curto/alta frequência a flexibilização "ainda não atende"; o intraday curto usa 锁仓 (travar a posição) para não pagar o 平今. — [第一财经](https://www.yicai.com/news/100071252.html); [每经 2019](https://www.nbd.com.cn/articles/2019-04-21/1323655.html)
- Em 2018, a taxa de 平今 era ~30x a taxa básica; "成熟机构" fazem abertura bidirecional no fechamento para trocar 平今 por 平昨 (fechar posição de ontem). — [中证网 2018](https://cs.com.cn/zzqh/01/201812/t20181202_5899507.html); [TBQuant 论坛](https://bbs.tbquant.net/thread/post15)
- 2024 (jan–out): média dos CTAs com dados públicos +16,54%, mas o CTA subjetivo bateu claramente o CTA quant, por causa de tendências fortes em algumas commodities. — [中证网 2024-12](https://cs.com.cn/zzqh2020/202412/t20241205_6458882.html) (via snippet)
- Jan/2025: CTAs quant "seguem fracos", ligado à falta de tendência; em 2024, subestratégias de tendência foram melhores que as de cross-section e fundamentais. — [中证网 2025-01](https://www.cs.com.cn/tzjj/smjj/202501/t20250110_6467358.html) (via snippet)
- Até 24/07/2026: o quant privado como um todo rendia < 1% no ano (drawdown médio de 9,52% em julho, só 17,35% com retorno positivo), enquanto o CTA quant rendia ~6% com drawdown médio de 1,8%. — [同花顺 2026-07](https://news.10jqka.com.cn/20260731/c678565330.shtml) (via snippet)

### Inferences
- **Lição central e transferível:** o intraday chinês "liga e desliga" conforme o custo regulatório; isso prova que a margem bruta do intraday é fina — se dobrar o custo, ela some. Com conta de US$100 em CFD, spread + slippage têm o mesmo papel do 平今费.
- Capacidade de alta frequência real (~¥1 bi numa gestora de topo) mostra que o alfa intraday existe só em escala pequena e com infraestrutura (colocation, tick); isso não está ao alcance de MT5 + MetaAPI, com latência de segundos.
- Cripto: a arbitragem de funding rate (o "套利" mais citado no 币圈) foi comprimida por ETFs e Ethena; o funding voltou para ~0,01%/8h em 2024–2025, e a estratégia está "crowded". — [BitMEX Q3 2025](https://www.bitmex.com/blog/2025q3-derivatives-report) (fonte com conflito de interesse: é uma exchange). Isso não se aplica a CFD de BTC na Infinox, que não paga funding de perp, e sim swap.

### Gaps
- Sem série pública de desempenho de fundos 高频CTA específicos (NAV) para 2022–2026.
- Taxa de 平今 de IF/IC/IM em 2025–2026 não confirmada (uma fonte de QA cita 万分之2.3 e 10x a de abertura, mas a autoridade é baixa e conflita com 万分之3.45 de 2019 — [cofool QA](https://licai.cofool.com/ask/qa_8783.html)).
- Não achei material sólido do 量化投资与机器学习 (WeChat) indexado.
