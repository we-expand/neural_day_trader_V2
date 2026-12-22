# Day trade com lucro comprovado: estudos de reguladores e comunidades fora dos EUA/China (Brasil, Índia, Taiwan, Rússia, Coreia, Japão, UE)

Notas de pesquisa (2026-10-20). Toda afirmação tem fonte inline. Separei **evidência auditada** (regulador, dados de bolsa, artigo acadêmico) de **relato e marketing** (entrevistas de competição, páginas de curso). Contexto do leitor: trader discricionário "mediano" construindo motor automático, CFDs na Infinox (MT5) em NAS100/SPX500/US2000/GER40/UK100/FRA40/ouro/petróleo/BTC/ETH, conta de ~US$100, janela 10:00-12:00 BRT.

## 1. O que os grandes conjuntos de dados auditados dizem sobre quantos day traders lucram líquido de custos, e se a habilidade persiste? Que características predizem persistência?

### Takeaway
Em todos os conjuntos grandes (Brasil, Índia, Taiwan, UE, Coreia), a fração que lucra líquido e de forma **persistente** fica entre ~0,4% e ~1%. A habilidade existe e persiste num grupo minúsculo (Taiwan: os ~500 melhores do ano anterior seguem ganhando no ano seguinte). O que mais prediz lucro futuro é **lucro passado**. Depois disso vêm **concentração em poucos ativos**, custo baixo em relação ao lucro e baixa frequência. Ficar mais tempo operando **não** ensina: a fração de perdedores cresce com os anos de experiência.

### Cited Findings

**Brasil (FGV/CVM, minicontratos na B3)**
- "Day Trading for a Living?" (Chague, De-Losso, Giovannetti, FGV EESP TD 525, 2020) seguiu os 19.646 indivíduos que fizeram o primeiro day trade em **mini-Ibovespa** entre 2013 e 2015. Entre os que persistiram por 300 dias ou mais, **97% perderam dinheiro**. Só **0,4% ganharam mais que um caixa de banco (US$54/dia)**, e o melhor indivíduo ganhou só **US$310/dia, com risco grande**. Os autores **não acharam evidência de aprendizado**. — [RePEc/IDEAS](https://ideas.repec.org/p/fgv/eesptd/525.html); [SSRN](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=3423101); [Repositório FGV](https://repositorio.fgv.br/items/e87d04fc-4b4c-4a56-ab5a-1c84c1afde1b/full)
- O desvio-padrão diário do melhor trader era de **US$2.560**, contra uma média de US$310/dia. — [CXO Advisory](https://www.cxoadvisory.com/investing-expertise/day-trading-a-bust/)
- Diferença de redação: o SSRN diz "more than 300 days" e a FGV/RePEc dizem "at least 300 days". Fontes secundárias também divergem sobre o instrumento: o paper diz mini-Ibovespa, e uma reportagem fala em mini-índice e mini-dólar. — [Suno](https://www.suno.com.br/noticias/?p=17441); [Money Times](https://moneytimes.com.br/quer-viver-de-day-trade-a-cada-dez-nove-tem-prejuizo/)
- Versão com derivativos/minicontratos relatada pela imprensa (estudo FGV encomendado pela CVM): 98.696 pessoas; **92,1% desistiram antes de 300 pregões**. Dos 1.558 que passaram de 300 pregões, 1.418 tiveram prejuízo, 127 tiveram lucro médio diário de até R$300 e **só 13 tiveram média acima de R$300/dia**. — [Suno](https://www.suno.com.br/noticias/?p=17441) (fonte secundária; os números diferem um pouco dos do paper, cuja amostra são só os iniciantes de 2013-15)
- Estudo de day trade em **ações** (dados de 2012 a 2017, 19.696 iniciantes): perda acumulada de R$68,4 milhões, média de R$35,90 por investidor por dia, contando só as taxas da B3. — [Suno](https://www.suno.com.br/noticias/?p=17441)
- Atualização com dados da CVM de **2020 a 2023** (Chague e Giovannetti, *Revista Brasileira de Finanças*): **968.512 indivíduos**, perda **bruta** de **R$9,9 bilhões** (antes de corretagem, emolumentos, cursos e plataformas), média de R$10,2 mil por pessoa. O resultado agregado das pessoas físicas foi negativo em **95,8% dos dias** antes da pandemia e em **96,4%** depois de março de 2020. — [Monitor Mercantil, 22/09/2025](https://monitormercantil.com.br/brasileiros-perderam-r-99-bi-com-day-trade-durante-a-covid-19/)
- Paper seguinte, "Why Do Individuals Keep Trading and Losing?" (Chague, Giovannetti, Guimarães, Maciel, nov/2023): todos os day traders brasileiros de 2012 a 2018, ciclo de vida de quem começa e desiste (SSRN 4636623). As conclusões ficaram atrás de paywall e não foram verificadas. — [CXO Advisory](https://www.cxoadvisory.com/individual-investing/what-makes-day-traders-give-up/)

**Índia (SEBI)**
- **Intraday no mercado à vista de ações, FY23** (estudo publicado em jul/2024, ~7 milhões de traders dos 10 maiores brokers): **71% tiveram prejuízo líquido**. Entre quem fez **mais de 500 operações/ano**, os perdedores sobem para **80%**. Os perdedores gastaram em custos o equivalente a mais **57% das suas perdas**; os lucrativos gastaram **19% do lucro** em custos. Abaixo de 30 anos, 76% perderam. — [Business Standard](https://www.business-standard.com/markets/news/7-in-10-intraday-traders-in-equity-cash-suffered-losses-in-fy23-sebi-study-124072400975_1.html); [Taxscan](https://www.taxscan.in/7-out-of-10-individual-intraday-traders-in-equity-cash-segment-make-losses-says-sebi/422657)
- **Derivativos de ações (F&O), FY22 a FY24** (set/2024, mais de 1 crore = 10 milhões de traders): **93% perderam**, com perda média de ~₹2 lakh por trader incluindo custos. **Só ~1% lucrou mais de ₹1 lakh** depois dos custos. Mais de 75% dos perdedores continuaram operando. Comparação com institucionais no FY24: prop traders e FPIs tiveram lucro bruto de ₹33 mil crore e ₹28 mil crore, e **97% do lucro dos FPIs e 96% do lucro dos prop traders vieram de trading algorítmico**. — [Taxmann](https://www.taxmann.com/post/blog/93-of-1-crore-fo-traders-saw-rs-2l-avg-loss-while-top-3-5-faced-rs-28l-avg-loss-incl-costs-sebi/); [Outlook Money](https://www.outlookmoney.com/invest/93-of-individual-traders-suffered-losses-in-fo-in-last-3-years-sebi-study)
- **F&O, FY25** (jul/2025, 13 maiores brokers, ~96 lakh traders): **91% perderam**. A perda líquida dos indivíduos subiu para ₹1,056 lakh crore (eram ₹74.812 crore no FY24). O número de traders caiu 20% depois das medidas de restrição da SEBI. — [Business Standard](https://www.business-standard.com/markets/news/net-losses-of-traders-in-fo-widens-in-fy25-sebi-study-125070701221_1.html)
- **F&O, FY25 e FY26** (estudo de ago/2026), resumo da Zerodha/TradingQnA:
  - **Persistência:** a fração de perdedores **sobe** com os anos consecutivos: ~91% com 1 ano, 94,4% com 2, 96% com 3, 96,5% com 4, e 95,3% de prejuízo acumulado em 5 anos. Entre quem perdeu nos dois anos anteriores e continuou, 90-92% perderam de novo.
  - **Lucro todo ano:** entre os ativos de FY22 a FY26, **só 0,5% lucraram nos 5 anos**, e 65,6% perderam em todos os anos.
  - **Frequência:** quem operou mais de 100 dias/ano era 42% dos traders, mas respondeu por 94% do giro e 87% das perdas.
  - **Assimetria por trimestre:** 15,4% dos trader-trimestres foram lucrativos. Mediana do trimestre bom: ₹4.366. Mediana do trimestre ruim: ₹10.525. **78,7%** de quem teve trimestres bons e ruins perdia mais em média no ruim do que ganhava no bom.
  - **Por estratégia:** ~90% dos compradores puros de opção perderam, contra ~44% dos vendedores predominantes de opção. Mas a perda média do vendedor perdedor foi de ₹51,7 lakh (risco de cauda).
  - **Por capital:** a fração de perdedores cai com o capital (~90% abaixo de ₹1 lakh de margem; 67,6% entre ₹10 lakh e ₹1 crore).
  - — [TradingQnA (Zerodha)](https://tradingqna.com/t/win-rate-capital-experience-what-sebi-found-about-f-o-traders/197266) (resumo de fórum; a SEBI chama os achados de associações, não causalidade; amostra de 5.050 para estratégia e capital)

**Taiwan (dados completos da bolsa)**
- Barber, Lee, Liu, Odean, "The Cross-Section of Speculator Skill: Evidence from Day Trading", *Journal of Financial Markets* 18(1). Ações da TWSE, 1992 a 2006, ~450 mil day traders.
  - **17-20%** dos day traders têm retorno anormal positivo líquido num ano (boa parte por sorte).
  - Os **500 melhores** do ano y ganham no ano y+1 **61,3 bps/dia brutos e 37,9 bps/dia líquidos** (24,1 bps com a comissão estatutária máxima). Os perdedores do ano anterior fazem −11,5 bruto e −28,9 líquido.
  - **Menos de 1% (~4.000 de 450.000)** lucram de forma previsível e confiável depois dos custos.
  - **Maior preditor:** lucro passado, com folga. **Segundo:** concentração das operações em poucos ativos (% nos 5 mais operados).
  - Os vencedores ganham mais em ações **pequenas e voláteis (difíceis de avaliar)** e **perto de divulgação de resultados**.
  - **Não é provisão de liquidez:** mesmo os melhores mandam ~2/3 das ordens agressivas, e traders passivos não lucram líquido.
  - — [eScholarship (PDF do paper)](https://escholarship.org/uc/item/7k75v0qx)
- Barber et al., "Learning, Fast or Slow" (antes "Do Day Traders Rationally Learn About Their Ability?"): quem não lucra tende mais a sair, mas o desempenho agregado é negativo (excesso de confiança). Uma versão aponta que **97% dos day traders provavelmente perderão** no day trade futuro. — [Berkeley PDF](https://faculty.haas.berkeley.edu/odean/papers/day%20traders/day%20trading%20and%20learning%20110217.pdf); [IDEAS](https://ideas.repec.org/a/oup/rasset/v10y2020i1p61-93..html)
- Futuros de Taiwan (TAIFEX), Kuo e Lin, *Journal of Banking and Finance* 37 (2013): 3.470 day traders autodeclarados (de out/2007 a set/2008). Perda média de NT$61.500 depois dos custos e NT$26.700 antes. Os mais experientes operam de forma mais agressiva, sem aprender o próprio tipo nem ganhar habilidade. **Operar demais só prejudica os perdedores excessivamente confiantes, não os vencedores.** — [NCCU](https://commerce.nccu.edu.tw/en/faculty/facultylist/writing_journal/Kuo-Wei-Yu-Tse-Chun-Lin-2013-Overconfident-Individual-Day-Traders-Evidence-from-the-Taiwan-Futures-Market-Journal-of-Banking-and-Finance-Vol-37-pp-3548-3561-SSCI-%E7%82%BA%E9%80%9A%E8%A8%8A%E4%BD%9C%E8%80%85-3601322); [HKU](https://hub.hku.hk/handle/10722/184789)

**Coreia (futuros de KOSPI 200)**
- Com dados classificados por tipo de investidor, pessoas físicas domésticas têm perdas substanciais no day trade, e quem opera com mais frequência e volume tende mais a perder. Day traders resistem a fechar posições perdedoras (efeito disposição), o que prejudica o desempenho. — [SKKU (resumo)](https://pure.skku.edu/en/publications/the-profitability-of-day-trading-an-empirical-study-using-high-qu/)
- *Journal of Futures Markets* 2024 (dados de 2010 a 2023): o desempenho das pessoas físicas não depende da frequência em geral, mas elas **perdem mais em mercado de baixa e em mercado menos volátil**. — [SKKU/XJTLU](https://pure.skku.edu/en/publications/frequent-trading-and-investment-performance-evidence-from-the-kos/)

**União Europeia (CFDs, o produto que o Cleber usa)**
- Análises das autoridades nacionais citadas pela ESMA (2018): **74% a 89%** das contas de varejo em CFD perdem dinheiro, com perda média entre €1.600 e €29.000 por cliente. Daí vieram a alavancagem máxima de 30:1 a 2:1 (2:1 em cripto), o fechamento de margem em 50%, a proteção contra saldo negativo e o aviso obrigatório com a % de perdedores de cada corretora. — [ESMA](https://www.esma.europa.eu/node/84933)

### Inferences
- A escala é consistente entre países e instrumentos: **~70-97% perdem num dado período e ≤1% ganham de forma persistente e relevante**. Uma fração de "~20% positivos num ano" (Taiwan) é compatível com sorte num grupo grande. Um bom resultado de um ano, ou de 3 meses, não distingue habilidade.
- **Predizem persistência:** (a) lucro passado medido com Sharpe, não só retorno; (b) foco em poucos ativos; (c) custo pequeno em relação ao lucro (19% contra 57% na Índia); (d) menos operações (perdedores sobem para 80% acima de 500 trades/ano na Índia; quem opera mais de 100 dias concentra 87% das perdas); (e) mais capital. O item (e) provavelmente reflete seleção e sofisticação, não causalidade.
- **Experiência não ajuda e pode piorar** (Brasil sem aprendizado; Índia com perdedores subindo de 91% para 96,5% com os anos; Taiwan com experientes mais agressivos sem melhora). Para um motor automático, a implicação é decidir por métrica pré-registrada (E[R] líquido por entrada) e não esperar que a experiência resolva.
- O lucro **institucional** em derivativos indianos é quase todo algorítmico (96-97%). Mas isso é infraestrutura de prop/FPI (latência, market making, arbitragem), não um algoritmo de varejo. Não é evidência de que um robô de varejo em CFD tenha edge.
- **Transferível para a conta do Cleber:** CFD é o produto com loss rate publicado entre 74% e 89%, e o custo (spread mais swap) pesa mais em conta pequena. A assimetria "perde mais no trimestre ruim do que ganha no bom" (78,7% na Índia) é exatamente o payoff invertido que o projeto já mediu.

### Gaps
- Não obtive o estudo de jan/2023 da SEBI (FY22, citado em geral como "89% perderam") direto da fonte. Também não li a íntegra dos press releases da SEBI (PR 22/2024; FY25/26); usei resumos de imprensa e fórum.
- Não achei estudo da SEBI que descreva o **perfil** do 0,5-1% persistentemente lucrativo (instrumento, horário, holding). Os resumos só trazem os agregados.
- O Brasil não tem estudo publicado sobre o **perfil dos poucos vencedores** (holding, número de trades, horário). Os papers da FGV focam a fração e a ausência de aprendizado. Os resultados do paper de 2023 (SSRN 4636623) não foram verificados.
- Não achei estudo do KCMI/FSS especificamente sobre day traders. Os dados coreanos vêm de artigos acadêmicos (só resumos).
- Não obtive estudo do FCA com números próprios além da faixa da ESMA.

## 2. Vencedores do ЛЧИ russo (futuros RTS/MOEX, Si): métodos divulgados e consistência entre anos

### Takeaway
O ЛЧИ (Лучший частный инвестор, concurso da Mosbirzha com conta real) mostra retornos de 3 meses de centenas a milhares de por cento. Mas é um concurso de **3 meses ranqueado por retorno, com alavancagem alta e muitos participantes**. Não encontrei evidência de vencedores repetidos em futuros ao longo de vários anos, e o próprio smart-lab relata alta rotatividade no topo. Os métodos divulgados se dividem em dois grupos: robôs de HFT/market making/arbitragem (não transferíveis a CFD de varejo) e trading manual alavancado em RTS (RI) com stop curto e alvo longo.

### Cited Findings
- **ЛЧИ 2014, robô "robot_TestV1.1"** (equipe de 4 técnicos), indicação "Лучший активный трейдер": a conta foi de **50 mil para ~2,377 milhões de rublos (+4.754%) em 3 meses**. Estratégias: cesta de futuros, **arbitragem entre futuro de RTS e futuros de ações** e **market making** com muitas ordens. Usavam **co-location** e gateway CGate (FIX/FAST em desenvolvimento). Os emolumentos chegavam a 100-150 mil rublos em dias ativos. Tiveram perda de ~2,3 milhões de rublos em opções num gap de 03/03/2014. Não divulgaram regra formal de risco nem resultado de outros anos. — [Financial One (fomag.ru), jan/2015](http://fomag.ru/news/v-treydinge-vy-dolzhny-ponimat-na-chem-budete-delat-dengi/)
- **ЛЧИ 2014, participante manual "seventraders"** (smart-lab): **+137% em 3 meses** (de 95.690 para 226.662 rublos), 79º lugar em futuros. Operava ~80% em **RI (futuro de RTS)**, **manual**, contra-tendência com **uma única ferramenta (Fibonacci)**, sem volume nem notícia. Ficava no máximo 1-2 dias em cada trade. **Stop curto (<~200 pts) e alvo de 2.000+ pts**, sem reentrar no mesmo ponto depois de um stop. Usava ~80% do capital como garantia (7 contratos RI por 100 mil rublos). Aumentar o lote no meio do concurso ampliou o drawdown (a conta chegou a cair para +47% antes do fim). Lições dele: o tamanho de lote amplifica erro e acerto, e a pressão do ranking empurra para mais risco. Entrar no Top 100 exigiu ~+106% em 2014, contra ~+40% em 2013. — [smart-lab.ru/blog/227591](https://smart-lab.ru/blog/227591.php)
- Vencedores por ano: 2015, melhor no mercado futuro cge15 com **+870,84%**; 2022, "Лучший частный инвестор" DianaL88 com +139,53%; 2023, RuMS (cliente Finam) com **+658%**, vencendo também em futuros. Desde 2022 a classificação principal pondera **retorno/risco**, mas o smart-lab critica a metodologia e nota que **retorno alto ainda é necessário para vencer**. — [smart-lab.ru (ЛЧИ 2022)](https://smart-lab.ru/blog/853594.php); [smart-lab.ru (crítica)](https://smart-lab.ru/blog/851802.php); [MOEX/smart-lab 2015](https://smart-lab.ru/company/moex/blog/298585.php)
- **Rotatividade:** cobertura do ЛЧИ 2012 notou que não havia líderes claros e que o líder de uma semana podia acabar no meio da tabela. O participante "katan" (só futuros) foi de +41,98% para +80,19% em uma semana. — [dengi.ua](https://dengi.ua/articles/1721056-lchi-2012-dohodnost-na-padayushhem-rynke-realnost-ili-mifhtml); [dengi.ua](https://dengi.ua/articles/1720608-itogi-lchi-2012-udvoit-schet-s-pomoshhyu-fyuchersovhtml)

### Inferences
- O ЛЧИ é auditado na **execução** (conta real na bolsa), mas **não mede habilidade persistente**: janela de 3 meses, ranking por retorno, milhares de participantes e alavancagem alta. Isso é exatamente a configuração em que o vencedor é dominado pela variância. Um +4.754% num trimestre é compatível com sorte e alavancagem.
- O que é **transferível:** stop curto com alvo longo (R múltiplo alto, acerto baixo); um único instrumento e uma única ferramenta (o mesmo foco em poucos ativos de Taiwan); tamanho de lote fixo em vez de crescer com o equity no meio da série; não reentrar no mesmo ponto depois de stop.
- O que **não é transferível:** HFT, market making e arbitragem RTS contra futuros de ações exigem co-location e acesso direto à bolsa, impossíveis via CFD/MT5 numa conta de US$100.

### Gaps
- Não encontrei lista consolidada de vencedores do ЛЧИ por vários anos que permita checar se alguém voltou ao topo em futuros em anos diferentes. Também não achei dados de 2024 e 2025.
- Não achei estudo da Mosbirzha ou do Banco da Rússia sobre a % de pessoas físicas lucrativas em futuros, comparável à CVM ou à SEBI. A pesquisa ficou limitada no número de buscas.
- Não encontrei divulgação de número de trades ou holding time dos vencedores além do participante manual de 2014.

## 3. Day trade em mini-índice (WIN) no Brasil: há evidência auditada de setups lucrativos (fluxo/tape reading, VWAP, abertura), ou é marketing de curso?

### Takeaway
**Não achei nenhuma evidência auditada** (CVM, B3, acadêmica) de que fluxo/tape reading, VWAP ou operar a abertura no WIN gere lucro líquido persistente. A única evidência auditada de amostra grande é **negativa**: 97% dos persistentes perdem e os resultados não melhoram. Alegações de setup vêm de vendedores de curso ou sinal sem histórico verificável.

### Cited Findings
- Mini-Ibovespa é o contrato preferido dos day traders brasileiros. Dos persistentes (300 dias ou mais), 97% perdem e 0,4% superam US$54/dia, sem evidência de aprendizado. — [IDEAS/RePEc](https://ideas.repec.org/p/fgv/eesptd/525.html)
- Com dados de 2020 a 2023, o agregado das pessoas físicas foi negativo em ~96% dos dias, e isso **antes** de custos de corretagem, plataforma e **cursos**. — [Monitor Mercantil](https://monitormercantil.com.br/brasileiros-perderam-r-99-bi-com-day-trade-durante-a-covid-19/)
- A imprensa brasileira compara influenciadores de day trade com a evidência da FGV e não traz histórico auditado de quem vende curso. — [InvestNews](https://investnews.com.br/financas/de-pugliesi-ao-investidor-raiz-e-possivel-viver-de-day-trade); [UFPel/Superávit](https://wp.ufpel.edu.br/superavit/2022/04/04/menos-de-1-de-quem-atua-como-day-trader-tem-ganho-significativo-no-mercado-de-acoes/)
- **Paralelo japonês:** na busca em japonês por estatística de lucro de day traders de Nikkei 225 mini, os resultados foram páginas de curso e comunidade prometendo coisas como "30% ao mês" sem dados. Não achei estatística de bolsa ou regulador. — busca sem fonte primária; exemplo de oferta: [tbladvisory.com](https://tbladvisory.com/nk225daytrade_youtube)

### Inferences
- Para o projeto, "fluxo, VWAP e abertura" deve ser tratado como **hipótese a testar com custo real**, não como edge conhecido. O padrão do Brasil (sem aprendizado, perdas que crescem) contradiz a narrativa de curso de que "com método e disciplina dá".
- Leitura de fluxo (tape/book) no WIN depende de book centralizado da B3. Em CFD de NAS100/GER40 na Infinox não há book real nem time & sales da bolsa, então nem a premissa do setup se transfere.

### Gaps
- Não achei estudo acadêmico ou da B3 que teste setups específicos de WIN (abertura, VWAP, fluxo) com custo e fora da amostra.
- Não achei registro auditado (por exemplo, conta real verificada por terceiro por vários anos) de professor ou trader brasileiro de WIN.

## 4. Índia: achados da SEBI sobre intraday em ações e F&O, e descrição de algum grupo persistentemente lucrativo

### Takeaway
A SEBI não descreve o perfil de um grupo vencedor de varejo. Ela descreve as **correlações**: menos perda com menos frequência, com mais capital, com venda de opção (que tem perda de cauda enorme) e com custo baixo em relação ao lucro. Os grupos com lucro consistente são **institucionais e algorítmicos** (prop e FPI). No varejo, só 0,5% lucraram todos os anos de FY22 a FY26.

### Cited Findings
- Intraday à vista, FY23: 71% perdem; 80% perdem acima de 500 trades/ano; custo de 57% da perda para os perdedores contra 19% do lucro para os vencedores. — [Business Standard](https://www.business-standard.com/markets/news/over-70-intra-day-traders-incur-losses-during-fy23-reveals-sebi-study-124072401110_1.html)
- F&O, FY22 a FY24: 93% perdem; ~1% lucram mais de ₹1 lakh; 96-97% do lucro de prop e FPI é algorítmico. — [Taxmann](https://www.taxmann.com/post/blog/93-of-1-crore-fo-traders-saw-rs-2l-avg-loss-while-top-3-5-faced-rs-28l-avg-loss-incl-costs-sebi/)
- F&O, FY25: 91% perdem. — [Business Standard](https://www.business-standard.com/markets/news/net-losses-of-traders-in-fo-widens-in-fy25-sebi-study-125070701221_1.html)
- F&O, FY25 e FY26: 0,5% lucraram todos os anos; a fração de perdedores sobe com a experiência; a perda no trimestre ruim é maior que o ganho no bom em 78,7% dos casos; quem opera mais de 100 dias/ano gera 87% das perdas. — [TradingQnA](https://tradingqna.com/t/win-rate-capital-experience-what-sebi-found-about-f-o-traders/197266)

### Inferences
- A lição prática que a SEBI documenta coincide com Taiwan: **frequência e custo destroem resultado**. O único grupo grande que lucra (algo institucional) vive de vantagem estrutural (custo, latência, liquidez), não de leitura de padrão por varejo.

### Gaps
- Não encontrei recorte da SEBI de intraday em BANKNIFTY/NIFTY por horário (abertura, por exemplo) nem por holding time. Também não achei dados públicos do Streak/Sensibull sobre lucratividade de estratégias de usuários. Este tópico não foi coberto por falta de buscas.

## 5. Que regras práticas se repetem entre os vencedores persistentes (limite de perda diária, poucos trades, operar só a abertura, múltiplos de R)?

### Takeaway
A evidência **auditada** sustenta poucas regras: **operar pouco, manter o custo pequeno em relação ao ganho, concentrar em poucos ativos e julgar o desempenho por Sharpe ou lucro passado em amostra longa**. "Operar só a abertura" e "limite de perda diária" **não aparecem testados** em nenhum estudo de regulador encontrado. Stop curto com alvo longo (R alto) aparece em relatos de competição, que são anedóticos.

### Cited Findings
- Concentração em poucos ativos é o 2º maior preditor de lucro futuro em Taiwan, depois do lucro passado. Os vencedores ganham mais em ativos voláteis e difíceis de avaliar e perto de eventos (resultados). — [Barber et al., eScholarship](https://escholarship.org/uc/item/7k75v0qx)
- Menos frequência: na Índia, os perdedores sobem a 80% acima de 500 trades/ano, e quem opera mais de 100 dias/ano responde por 87% das perdas. — [Business Standard](https://www.business-standard.com/markets/news/7-in-10-intraday-traders-in-equity-cash-suffered-losses-in-fy23-sebi-study-124072400975_1.html); [TradingQnA](https://tradingqna.com/t/win-rate-capital-experience-what-sebi-found-about-f-o-traders/197266)
- Custo pequeno em relação ao lucro: vencedores gastam 19% do lucro em custos; perdedores gastam o equivalente a mais 57% da perda. — [Taxscan](https://www.taxscan.in/7-out-of-10-individual-intraday-traders-in-equity-cash-segment-make-losses-says-sebi/422657)
- Não segurar perdedores: o efeito disposição em day traders de KOSPI 200 se associa a pior desempenho. — [SKKU](https://pure.skku.edu/en/publications/the-profitability-of-day-trading-an-empirical-study-using-high-qu/)
- Assimetria de payoff: perder mais no período ruim do que ganha no bom é o padrão dominante (78,7%) entre os perdedores indianos. — [TradingQnA](https://tradingqna.com/t/win-rate-capital-experience-what-sebi-found-about-f-o-traders/197266)
- Relato de competição (anedótico): stop curto (<200 pts), alvo de 2.000+ pts, lote fixo, sem reentrada no mesmo ponto, uma ferramenta, um instrumento. — [smart-lab](https://smart-lab.ru/blog/227591.php)
- Alavancagem: a ESMA limita CFD de índice a 20:1 e de cripto a 2:1 para o varejo justamente por causa de loss rates de 74-89%. — [ESMA](https://www.esma.europa.eu/node/84933)

### Inferences
Aplicação ao motor do Cleber (CFDs na Infinox, US$100, 10:00-12:00 BRT):
- **Transferível e sustentado por dado:**
  - poucas entradas por dia;
  - cesta pequena e estável (o oposto de "aceita qualquer ativo");
  - medir o custo de cada entrada contra o alvo e recusar quando o custo for uma fração grande do ganho esperado (a razão 19% contra 57% da SEBI é um bom benchmark);
  - julgar o motor por E[R] líquido ou Sharpe em amostra longa, já que o melhor preditor de lucro futuro é o lucro passado medido com risco.
- **Plausível, mas sem prova auditada:** a janela da abertura de NY (10:00-12:00 BRT), limite de perda diária e stop curto com alvo longo. Nenhum estudo de regulador testou essas regras. A preferência dos vencedores de Taiwan por ativos voláteis e por eventos é consistente com concentrar o motor em janelas de volatilidade (a abertura), mas é inferência, não teste.
- **Alerta de método:** os números de 3 meses do ЛЧИ (+137% a +4.754%) são exatamente o tipo de resultado que, nos dados de Taiwan e do Brasil, não se repete no ano seguinte para quase ninguém. Não devem servir de meta.

### Gaps
- Nenhum estudo grande de regulador encontrado testa "operar só a abertura", "limite de perda diária" ou "R múltiplo" como preditor de persistência. Isso continua sendo hipótese.
- Não achei dados sobre holding time dos vencedores persistentes em Taiwan, no Brasil ou na Índia (Taiwan define day trade como compra e venda no mesmo dia, sem distribuição intradiária).
- Comunidades da Espanha/LatAm e da Coreia (blogs de traders) e registros públicos de day traders japoneses (por exemplo, relatos de lucros fiscais) não foram cobertos de forma substantiva por limite de buscas.
