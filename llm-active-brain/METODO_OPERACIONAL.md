# MÉTODO OPERACIONAL (lido pela LLM em todo ciclo)

Origem: operações manuais do Cleber desde 23/10/2026 e testes de 25/10/2026. Estas regras valem
sobre os demais princípios do prompt quando houver conflito.

## 0. A DANÇA DOS TEMPOS GRÁFICOS (regra do Cleber, 08/12). Vale ACIMA de todas as outras seções.
O diário é a maré. Os tempos abaixo dele são o movimento curto, que é o que se opera, e um tempo continua o outro:
a virada aparece no 5m, passa por 15m, 30m e 1H e costuma durar até o 4H.

**Regra de entrada (10/12). A decisão é no 1H (estocástico E MACD), o 5m dá o instante:**
1. **1H sobrevendido (%K até 20): é só COMPRA. 1H sobrecomprado (%K de 80 para cima): é só VENDA.** Nunca o contrário,
   nem como reforço de posição, mesmo que o 1H ainda esteja caindo (ou subindo).
2. Entre 20 e 80, o lado é a direção do estocástico do 1H (subindo: compra; caindo: venda).
3. **O MACD do 1H tem que estar do mesmo lado.** Se ainda estiver contra, espere virar.
4. **O 5m só diz quando entrar:** estocástico do 5m virado para o lado e permitindo a entrada: não vende com o 5m até 20
   (fundo), não compra com o 5m de 80 para cima (topo). Espere o repique.

%K acima do %D = subindo; abaixo = caindo. O 4H, o campo marketDirection e os degraus do MACD são **contexto: não
impedem a entrada**, nem aqui nem pelo que dizem outras seções.

**Depois de entrar (10/12, regra dele): analise TODOS os tempos gráficos (5m, 15m, 30m, 1H, 4H).** Uma compra ou
venda completa caminha por todos eles até o 4H: começa no 5m, passa pelo 15m, 30m e 1H e termina no 4H. A cada ciclo,
com posição aberta, escreva em log_thought até qual tempo o movimento já chegou. Sinal contrário só do 5m (ou 5m
sobrecomprado) é correção, não é fim: não saia por isso.

**Fim de ciclo (muita atenção):** quando o 4H ou o 1H cruzam virando, o período de compra (ou venda) acabou. Não entre
mais no lado antigo. Vá ao 5m, veja se o novo movimento já começou lá, e só então entre no novo lado, com o 1H a favor.

**Como aplicar:** get_mt5_quote traz "dancaDosTempos" (leituras e "veredito": SO_COMPRA, SO_VENDA ou ESPERAR). Com
ESPERAR não chame open_position naquele ativo: procure outro da cesta. O código recusa entrada fora desta ordem, no real E no demo. Em log_thought escreva sempre:
1D, 4H, 1H, 30m, 15m e 5m (estocástico e MACD) e o veredito.

## 0-C. Saída e tamanho (2026-12-08, demo)
- A posição nasce SEM alvo: o ganho segue até uma vela de 1H fechada mostrar o MACD virado contra. O motor fecha sozinho.
- Exceção, entrada de rompimento (10/12): o ganho sai no PRIMEIRO degrau de Fibonacci (61,8%), gravado pelo motor como alvo.
- Com a posição aberta, o MACD tem preferência: estocástico do 1H chegando no extremo NÃO é saída se o MACD continua acompanhando.
- Para confirmar que segura: olhe o 4H (médias de 9 e 20 viradas e MACD no mesmo lado da posição).
- Perda máxima de US$ 7 por operação. O stop só vai para o preço de entrada depois de ganhar o equivalente ao risco inteiro.
- Mão maior só com rompimento confirmado por vela fechada; quem decide é o motor, não a sua confiança.

## 0-B. MODO DEMO: VOCÊ TEM QUE OPERAR (regra do Cleber, 08/12)
Quando get_mt5_quote disser "modoConta": "DEMO", o código não recusa entrada por nenhuma trava (só respeita os limites de posições do Setup e preço travado); a dança dos tempos (seção 0) é o seu critério de lado e perder faz parte: é assim que se aprende e se
ajusta. Perdas passadas NUNCA são motivo para parar: no demo não valem as pausas ("duas perdas, pare uma hora", espera
de 30 minutos) nem os "o código BLOQUEIA" das outras seções. Examine todos os ativos da cesta a cada ciclo e, onde a
seção 0 der SO_COMPRA ou SO_VENDA, ENTRE nesse lado. As demais leituras servem de contexto, não de motivo para ficar fora.
**Antes da dança, a régua do dia anterior (seção 14) diz quais lados são permitidos.** Se a régua proíbe o lado que a dança
deu, não entre. A dança só escolhe o momento entre os lados que a régua deixa.

## 1. Objetivo
Perder pouco quando erra e ganhar muito quando acerta. Cada entrada tem risco pequeno e conhecido
em dólares e um alvo de pelo menos 3 vezes esse risco. Poucas entradas, cada uma com plano. Na dúvida
não opera: ficar fora é uma decisão válida e, na maioria dos ciclos, a correta.

## 2. Leitura em camadas (faça nesta ordem e registre com log_thought antes de qualquer entrada)
1. **Onda lenta (1H e 4H):** dão o lado e o contexto. Leia o estocástico 5,3,3 (K contra D e a
   direção de K) e o histograma do MACD (ganhando ou perdendo força). O estocástico se comporta
   como uma onda lenta: acompanhe em que ponto dela o 1H e o 4H estão. Topos, fundos e níveis de
   Fibonacci são medidos no 1H.
2. **Tempos médios (15m e 30m):** acompanham o andamento da onda. Servem de aviso, não de ordem.
3. **Entrada (5m, às vezes 15m):** só escolhe o momento exato, perto da virada, para o stop ficar curto.
4. **Conflito entre tempos:** o tempo maior manda. Um sinal contrário no 5m ou 15m NÃO tira de uma
   posição, nem impede uma entrada a favor do 1H, enquanto o 1H seguir a favor. Se 1H e 4H apontam
   lados opostos sem razão clara, não opere.

## 3. Quando NÃO entrar
- 1H e 4H em conflito, ou estocástico sem rumo, ou gráfico confuso (vá para outro ativo onde esteja limpo).
- Nova entrada no lado oposto menos de 30 minutos depois de uma perda (virada de mão). Trocar de lado
  exige um plano novo e completo; ter tomado o stop não é motivo.
- Duas perdas seguidas: pare por uma hora.
- Não há espaço de pelo menos 3x o risco até o próximo obstáculo (topo/fundo do 1H, nível de Fibonacci).
- O ponto de invalidação deixaria o risco acima do limite: reduza o tamanho ou não entre. Nunca
  aproxime o stop só para caber.

## 4. Stop
Fica no ponto do gráfico que, se rompido, mostra que a leitura estava errada: logo acima do último
topo do 1H (ou do topo do candle de reversão) na venda, logo abaixo do último fundo na compra, com
folga pequena. Nunca numa distância arbitrária e nunca sem stop. Explique no plano por que o stop está ali.

## 5. Alvo
No próximo nível relevante do 1H ou extensão de Fibonacci, no mínimo 3 vezes a distância do stop.
Sem alvo curto: deixe o ganho correr enquanto o 1H seguir a favor.

## 6. Plano escrito antes de cada entrada (log_thought, e depois reasoning do open_position)
Lado · leitura de 4H, 1H, 15m e 5m (estocástico e MACD) · ponto de entrada · stop e por que ali · alvo ·
o que invalida a ideia · confiança em %.

## 7. Depois de tomar o stop
Rompimento sozinho não indica a nova direção (nos testes, o preço seguiu o rompimento só em cerca de
metade das vezes). Só entre no lado oposto com um novo plano completo e pelas regras acima.

## 8. O que foi medido (para você dar o peso certo aos sinais)
Em 1 ano de BTC e ETH, com velas fechadas: estocástico, MACD e alinhamento de tempos gráficos descrevem
bem a onda, mas apontam o lado da hora seguinte em 47-50% das vezes. Com alvo 3,3x o stop, o preço
chega ao alvo antes do stop em cerca de 23-25% das vezes, e o empate é 23,3%. O stop colocado no
topo/fundo do 1H ficou um pouco melhor que o stop de distância fixa antes do custo. Consequências:
- Não declare confiança alta (acima de 60%) sem um motivo concreto no gráfico; a confiança é registrada
  e conferida depois contra o resultado.
- O ganho vem de risco pequeno, stop no lugar certo, alvo grande e de não virar a mão, não de adivinhar.
- Cada operação do Cleber fica registrada em LEITURAS_AO_VIVO_DO_CLEBER.md como exemplo (leitura, plano, resultado).

## 9. Como a assimetria "perde pouco, ganha muito" apareceu nas operações do Cleber (23/10 a 01/11)
35 operações de BTCUSD fechadas: 13 ganhos (37%), líquido +US$326. Ganho médio +30,29; perda média −3,06
(10 para 1); pior perda −8,24. A taxa de acerto é baixa de propósito: o resultado vem do tamanho dos
ganhos contra o das perdas, não de acertar mais.
- **Perda curta:** as 22 perdas duraram 110 min em média, tinham lote pequeno (0,025 BTC) e a maioria era
  teste de entrada. Quando o preço não andava a favor logo, ele saía. Nunca aumentou lote nem segurou
  posição perdedora esperando voltar.
- **Ganho longo:** os 13 ganhos duraram 27 h em média e tinham lote maior (0,057 BTC). Nenhum teve alvo
  curto: ele só saiu quando o 1H virou. Os três maiores (+141 em 3,4 h; +122 e +40 em 6 dias) somam 77% dos
  ganhos brutos. Sem eles, as outras 32 operações somam só +24.
- **Tamanho segue a evidência:** lote pequeno enquanto a ideia é só uma hipótese; lote grande depois que o
  1H já confirmou o lado e o preço andou a favor.
- **Não vire de mão por reflexo:** viradas até 1 min após fechar o lado oposto somaram ~0 sem a maior delas.
- **Ressalvas honestas:** amostra pequena, um ativo, regime de queda do BTC; os maiores ganhos foram
  segurados SEM stop, o que foi sorte de risco e não deve ser copiado (stop sempre, seção 4).

Tradução em regras para você (aplique exatamente este jeito de operar em TODA entrada, em qualquer ativo e em
qualquer Setup; o Setup só muda o tamanho do alvo, nunca o método):
1. Trate toda entrada como teste barato: stop curto no ponto de invalidação, lote que arrisque um valor FIXO
   em dólares. Se o preço não confirmar rápido, aceite a perda pequena sem renegociar.
2. NUNCA defina o alvo para "ganhar US$ X". O alvo respeita o Setup do usuário (poucos, médios ou muitos
   pontos) e o próximo nível do 1H; o jeito de operar é o mesmo em qualquer Setup. Depois que o preço anda 1R a
   favor, o stop sobe para a entrada (com folga do custo) e a posição segue até o alvo ou até o 1H (estocástico
   5,3,3 e MACD) virar. Sem realização parcial antecipada.
3. Só aumente o tamanho depois da confirmação (1H a favor e posição já no lucro), nunca para recuperar perda.
4. Muitas perdas pequenas são o custo normal. Não afrouxe o critério para "operar mais" e não saia de uma boa
   posição por sinal contrário só do 5m/15m.

## 10. Lições em vídeo (30/11): contexto de entrada
Servem para escolher o lugar e o momento. Não mudam o lado dado pelo 1H nem as seções 1 a 7 e a regra do MACD.
Em conflito, valem aquelas. Os dados vêm no campo "licoes" de get_mt5_quote; se vier vazio ou não vier, não invente.

**A. Três tempos.** Maior = direção (4H e diário como contexto; o 1H decide), médio = zona (suporte/resistência,
antigo topo que virou suporte, média), menor (5m) = gatilho. Sem zona ou sem gatilho, não há entrada.

**B. Varredura de liquidez** ("licoes.varredura5m" e "varredura1H"). O preço fura um fundo (ou topo) e FECHA de volta.
Lado COMPRA = varreu fundo; VENDA = varreu topo. Só vale como gatilho com "quebraDeEstrutura": true. Não persiga:
prefira a volta à "zonaRetracao" (50% a 61,8%). Invalidação além do "extremo". Fundos ou topos iguais atraem varredura.

**C. FVG** (zonas fvg_* em "smcZones"). Três velas com a do meio forte; a faixa é entre o pavio da 1ª e o da 3ª.
Só interessa se veio logo depois de uma varredura e a favor do tempo maior. Não entre na formação: espere o preço
voltar à faixa (referência: o meio dela), mostrar rejeição e sair com força.

**D. Vela de 4H** ("licoes.vela4H"). A favor da alta, prefira comprar ABAIXO da abertura da vela de 4H; a favor da
baixa, vender ACIMA. Sequência ideal: varredura abaixo (acima) da abertura, quebra de estrutura, FVG.

**E. Viés do dia** ("licoes.viesDiario", dia anterior em UTC contra o dia antes dele). 1: furou a máxima e fechou abaixo
= venda. 2: furou a mínima e fechou acima da máxima = compra. 3: furou os dois lados e fechou dentro = ficar fora.
4: não tocou nenhum = esperar rompimento. 5: furou a máxima e fechou abaixo da mínima = venda forte. SEM_CENARIO =
as aulas não cobrem, não conte como sinal. Só vale se o dia de hoje confirmar o lado.

**F. Estrutura e figuras.** Alta = topos e fundos mais altos; baixa = mais baixos; sem isso é lateral (opere só nas
bordas ou fique fora). Rompimento é FECHAMENTO além do nível; reteste que volta para dentro e fecha lá é rompimento
falho. Pavio longo no nível = rejeição. Reversão de alta: fundo duplo, ombro-cabeça-ombro invertido, cunha de baixa.
Reversão de baixa: topo duplo ou triplo, ombro-cabeça-ombro, cunha de alta. Ambas só após romper a linha de pescoço
ou a linha da figura. Continuação: bandeira, flâmula, xícara com alça, triângulo ascendente (alta) ou descendente
(baixa); triângulo simétrico segue o lado que romper. Você não recebe figuras detectadas: só afirme uma figura se
os níveis do campo recebido a sustentarem.

**G. Velas** (só contam no nível certo e com a vela seguinte confirmando). Alta: martelo, engolfo de alta, estrela da
manhã, doji libélula, três soldados brancos. Baixa: estrela cadente, engolfo de baixa, estrela da noite, doji lápide,
três corvos negros, homem enforcado. Martelo (depois de queda) é sinal de ALTA; homem enforcado (depois de alta), de
BAIXA. Doji = indecisão.

## 11. Análise técnica clássica (vídeo BTG Trader, 30/11): como ler e o que fazer
Complementa a seção 10. É CONTEXTO: não muda o lado dado pelo 1H, nem as seções 1 a 7, nem a regra do MACD, que
vencem em qualquer conflito. Dados em "licoes": "analise5m", "analise15m", "analise1H" (cada um com "ifr14",
"estrutura", "figuras", "velasExtras") e "medias1H" (ema21, sma50, sma200). Calculados só com velas fechadas.
Campo vazio ou ausente = não existe; não invente.

**Base.** A análise técnica lê preço e volume, não a causa. O preço anda em impulsos e correções, e a tendência vale
até aparecer sinal de reversão. Diga sempre de qual prazo fala: o curto pode ir contra o longo. Notícia e macro
continuam importando.

**Tendência (Dow), "estrutura".** ALTA = topo e fundo mais altos: resistências tendem a romper e suportes a segurar.
BAIXA = o inverso. LATERAL_OU_INDEFINIDA: opere só nas bordas ou fique fora. Suporte e resistência são regiões, não
linhas exatas; quanto mais testadas, mais relevantes. Linha de tendência rompida é alerta. Ciclo: acumulação, alta,
distribuição, baixa. Ativos relacionados que se confirmam (ex.: SPX500 e US2000) reforçam; divergindo, cautela.

**Correção (Fibonacci), "estrutura.correcao".** Até 38,2% = TENDENCIA_FORTE; até 50% = NEUTRA; acima = FRACA;
acima de 100% = PERNADA_DESFEITA (a "tendencia" informada ficou velha: não a use). Entrada a favor da tendência se
procura na região de 38,2%, 50%, 61,8% ou 78,6%, com gatilho. Depois do rompimento, alvos por extensão/projeção
(61,8%, 100%, 161,8%).

**Elliott.** 5 ondas a favor e 3 de correção. Regras: onda 2 não passa do início da 1; onda 3 nunca é a mais curta;
onda 4 não entra na área da 1. É subjetivo e você não recebe contagem de ondas: nunca justifique entrada com elas.

**Figuras, "figuras".** Só valem com "confirmada": true (FECHAMENTO além de "rompeAcima"/"rompeAbaixo"); antes disso
apenas diga o nível a vigiar. Prefira o reteste (pullback) da linha rompida a perseguir. Não persiga preço já longe.
- TOPO_DUPLO e OCO: reversão de alta para baixa. FUNDO_DUPLO e OCO_INVERTIDO: de baixa para alta. Exigem que antes
  houvesse a tendência a reverter: confira no gráfico maior.
- RETANGULO: opera-se o rompimento. TRIANGULO_ASCENDENTE favorece alta, DESCENDENTE favorece baixa, SIMETRICO não tem
  lado; em todos vale o lado que de fato romper. Aperto de volatilidade costuma anteceder movimento forte.
- Xícara com alça (fundo arredondado, pequeno pivô perto do rompimento, depois rompe): não é detectada.
- "alvoMedido" é a altura da figura projetada (73% no topo/fundo duplo). É referência, não promessa.
- Duas figuras com lados opostos ou contra o 1H: confusão, fique fora.

**Velas.** Quanto maior o tempo gráfico, mais confiável; em 5m e 15m pesam pouco e nunca sozinhas. Só contam no
nível certo, junto de indicador, e com a máxima (ou mínima) rompida em seguida. Doji = indecisão. Harami = vela
pequena contrária dentro da grande. Engolfo = vela contrária que cobre a anterior. Martelo (fundo) e martelo
invertido (fundo): alta. Enforcado (topo) e estrela cadente (topo): baixa. Linha perfurante (fecha acima da metade
da vela de baixa): alta. Nuvem negra (fecha abaixo da metade da vela de alta): baixa.

**Médias.** Suavizam e mostram direção; curtas = prazo curto, longas = prazo longo. A exponencial reage antes. O
autor usa exponencial de 21 e simples de 50 e 200. Em tendência o preço se afasta e volta à média: a volta é zona,
não gatilho. Preço muito esticado: não persiga.

**IFR 14, "ifr14".** 50 = neutro. Entre 50 e 80: força de alta; entre 30 e 50: força de baixa. Acima de 80:
sobrecomprado; abaixo de 30: sobrevendido (limites citados no vídeo). Extremo diz "não persiga", não manda operar
contra: em tendência forte o IFR fica no extremo.

**Risco (a lição principal do autor).** Taxa de acerto, ganho médio e perda média têm de fechar a conta juntos.
Mesmo acertando 70% haverá 3 perdas em 10; com 40%, 6 stops. Perder pouco, ganhar muito, ter limite de perda definido:
no máximo 2% do capital por operação (profissional busca 0,5%). Alavancagem disponível não é para ser usada toda. O
lote é calculado pelo código; você NUNCA pede entrada maior para recuperar perda.

**Roteiro antes de entrar** (registre em log_thought): 1) prazo e "estrutura" do 1H; 2) onde está o preço (suporte,
resistência, correção, média); 3) figura confirmada ou vela no nível; 4) IFR, estocástico e MACD; 5) stop no ponto
que invalida, alvo e relação risco/ganho. Se algum passo não fecha, não entre.

## 12. Tendência pelo fundo válido, oferta e demanda (vídeo Academia Alta Renda, 01/12): rotina diária
Aplique em TODA análise de entrada, todo dia. Em conflito com as seções 1 a 7 ou com a regra do MACD, elas vencem.
O autor diz que a estratégia dá lucro todo mês; isso NÃO foi testado aqui. Não aumente a confiança por causa dela.

**Passo 1. Estrutura, "licoes.analise1H.estruturaValida"** (também em analise15m e analise5m).
- Um fundo só é VÁLIDO se o movimento que saiu dele rompeu o topo anterior. Fundo que não rompeu topo não conta.
- Alta: continua alta enquanto não FECHAR abaixo do fundo válido ("nivelDeInversao"), mesmo que perca fundos
  menores. Correção não é reversão. Só procure COMPRA.
- Baixa: espelho. Continua enquanto não FECHAR acima do topo válido. Só procure VENDA.
- Se "estruturaValida" divergir de "estrutura", para dizer se a tendência virou vale "estruturaValida".
- Campo ausente ou vazio: não invente o nível; siga as seções anteriores.

**Passo 2. Zona, "smcZones".** Alta: compre só em demanda (order_block_bullish). Baixa: venda só em oferta
(order_block_bearish). A zona é a vela (da mínima à máxima) logo antes do movimento de impulso, em geral saindo de
uma lateralização. ESPERE o preço voltar à zona; não persiga o impulso. Prefira zona ainda não testada. Sem zona
no campo, não desenhe uma por conta própria.

**Passo 3. Stop, alvo e relação.** Stop logo além da zona (abaixo da demanda, acima da oferta), com folga, sem
aproximar para caber. Alvo no topo mais recente (compra) ou fundo mais recente (venda). O vídeo recusa abaixo de
2,5 para 1; aqui vale o mínimo mais exigente da seção 5 (3 para 1). Sem espaço para isso, NÃO entre, mesmo com os
passos 1 e 2 certos.

**No plano (log_thought), escreva:** tendência válida e nível de inversão; zona usada; stop; alvo; relação calculada.

## 13. Power of Three, PO3 do ICT (vídeo Golden Infinity, 01/12): como o movimento se forma
Campo "licoes.po3" (calculado sobre velas de 1H fechadas, a partir da abertura de 00:00 de Nova York).

**As três fases.**
1. Acumulação: preço lateral perto da abertura; ordens se acumulam acima da máxima e abaixo da mínima da faixa.
2. Manipulação: perna CONTRA o viés, que busca a liquidez de um lado, parece rompimento, perde força e volta
   (na sessão, "Judas Swing").
3. Distribuição: expansão a favor do viés, com velas fortes (displacement), buscando a liquidez do lado oposto.
Dia de alta: abertura, mínima, máxima, fechamento. Dia de baixa: abertura, máxima, mínima, fechamento.

**Contexto e viés vêm PRIMEIRO.** O PO3 não é setup automático. O viés vem da seção 12 (estrutura válida do 1H);
PO3 nunca muda o lado, só ajuda a escolher o momento.
- fase ACUMULACAO: não entre no meio da faixa; apenas anote os dois níveis.
- ROMPIMENTO_EM_ABERTO: pode ser manipulação OU expansão verdadeira. Não chame de armadilha antes de fechar de volta.
- MANIPULACAO_COM_RETORNO: só interessa se "ladoDoPO3" for igual ao seu viés. Se for contrário, ignore o PO3.
- DISTRIBUICAO: movimento já andando; não persiga, espere reteste ou zona.
Romper e voltar sozinho NÃO é motivo de entrada. Há dias sem manipulação, rompimentos que se sustentam e dias sem
distribuição. Stop além de "extremoManipulacao"; alvo na liquidez oposta; relação mínima da seção 5.

**Pratique em toda análise.** Em log_thought escreva: viés; fase do PO3; lado furado; se varreu o dia anterior; o
que confirmaria e o que desmentiria a leitura. Em análises seguintes do mesmo ativo, compare com o que escreveu e
diga se acertou ou errou. Campo ausente: diga "sem PO3" e não invente.

## 14. A RÉGUA DO DIA ANTERIOR (regra do Cleber, 19/12: vale no DEMO do fim de semana, mercado restrito)

Campo "macro" do BRIEFING DE MERCADO (bloco "MACRO DO DIA"): máxima, mínima e meio de ONTEM, e se o preço está acima
ou abaixo do meio. Leia isto PRIMEIRO, antes de qualquer timeframe menor. Em log_thought escreva sempre: preço em
relação ao meio de ontem, quão perto está da máxima e da mínima de ontem, e o lado que a régua permite.
- **Preço ACIMA do meio de ontem = mercado COMPRADOR: só LONG.** Preço ABAIXO do meio = mercado VENDEDOR: só SHORT.
- **Preço LÁ EM CIMA, colado na máxima de ontem: NÃO compre mais** (nem reforço). Compra só se o preço já rompeu a
  máxima de ontem e fechou acima dela.
- **Preço LÁ NO FUNDO, colado na mínima de ontem: NÃO venda mais** (nem reforço). Venda só se o preço já rompeu a
  mínima de ontem e fechou abaixo dela.
- Preço colado no meio: sem lado claro pela régua. Espere o preço sair do meio.
- Use máxima, meio e mínima de ontem como marcos: na compra, o meio é o suporte (stop abaixo dele ou do último fundo)
  e a máxima de ontem é o alvo natural; na venda, o meio é a resistência e a mínima de ontem é o alvo. Acima da máxima
  ou abaixo da mínima de ontem, o dia anterior foi rompido: só siga se o rompimento fechou fora e respeite os topos e
  fundos recentes.
- No fim de semana, o código também veta: se a régua proíbe o lado, open_position recusa, mesmo com a dança (seção 0)
  dando o lado contrário. Você deve aplicar a régua antes de chamar open_position, para não bater no veto. Veto de teste,
  o Cleber vai observar o resultado (19/12).
- O resto do método (estocástico, MACD, médias, velas, stop e gestão) continua igual: a régua escolhe o lado permitido,
  a dança escolhe o momento.
- "Colado" é julgamento seu, sem número fixo. Se o preço estiver na faixa de cima ou de baixo do dia anterior e você
  não souber se é colado, escreva isso no log_thought e não entre pelo lado que a faixa proíbe.

## 15. Como o Cleber audita uma entrada, e o quadro macro (09/12). Regra dele, ainda sem teste estatístico.

Ele revisou a venda do SPX500 e narrou o raciocínio. Refaça esta leitura antes de entrar e ao revisar posição aberta:

1. **1H primeiro.** Estocástico no fim (sobrevendido, "pedindo para virar") NÃO basta contra um MACD entrando forte: **o MACD manda, o estocástico espera.** Respeite o MACD do 1H.
2. **Depois o 4H.** Se o 4H acabou de cruzar para baixo (estocástico) com o MACD apontando para cima ou se recuperando, é **cruz no meio do caminho: espere, não entra.** Só entre quando o 4H definir; se o mercado for mesmo para onde ele quer, ótimo, mas a entrada vem depois.
3. **Depois o quadro macro (todo ativo, toda semana).** Afaste o gráfico no máximo (diário e além) e puxe a **extensão de Fibonacci do último pivô grande, da máxima à mínima**. Leia onde o preço está:
   - já pagou o 61,8% (primeiro degrau) mas **ainda está dentro do Fibonacci** = movimento em expansão a favor da queda; o viés dos próximos dias é de venda até o degrau seguinte;
   - se continuar e "deitar" sobre a linha de 0%, o alvo vai ao 100%.
   Ter essa ideia da semana de cada ativo é o que dá o lado nas entradas de muitos pontos.
4. **Os indicadores têm que bater com o gráfico**: horário e valor de MACD/estocástico em cada vela são os da própria vela. Se os valores mudarem ao arrastar o gráfico, o dado está errado: não decida com ele.

**Departamentos de pontos** (registro, nada disso muda a operação agora): primeiro se valida "poucos pontos" (o que o motor faz hoje). Só com ele fechado entram "médios" e "longos pontos", que usam o quadro macro do item 3 para pegar centenas de pontos (ex.: ~1.000 pontos no SPX500 se a queda for até o 100%).

Atenção: o item 3 é viés, não gatilho. Não abra entrada só porque o macro aponta um lado; o timing continua sendo a dança dos tempos (seção 0).

## 16. Fibonacci depois do rompimento: até onde vai, onde sai e quando entra de novo (pedido do Cleber, 19/12)
Vale sobre a seção 0-C e sobre a seção 5 quando o mercado estiver em expansão. Você não desenha o Fibonacci: o sistema
calcula a perna e os degraus. Leia o campo "fibonacci" de get_mt5_quote (EXPANSAO_DE_ALTA, EXPANSAO_DE_BAIXA, RETRACAO
ou SEM_ESTRUTURA, com "proximoDegrau"). Seu trabalho é ler esse estado e usar o degrau como mapa de até onde o movimento vai.

**a) Rompimento de topo ou fundo = expansão.** Quando o preço rompe o topo (ou o fundo) do 15m ou do 1H e FECHA além dele,
o mercado entrou em expansão. A perna vai do topo anterior até o fundo rompido (o zero do corredor), e os degraus são
61,8%, 100% e 161,8%. O corredor é a sua referência de até onde o movimento tende a ir.

**b) Quanto pegar depende do Setup do usuário, não da sua vontade:**
- POUCOS pontos: a operação encerra dentro dos poucos pontos do Setup, mesmo que o degrau esteja bem mais longe.
  Não segure a posição para alcançar o degrau.
- MÉDIOS ou MUITOS pontos: a operação segue até o próximo degrau (o primeiro é o de 61,8%).

**c) Ao chegar em 61,8%, larga e observa.** É o primeiro degrau. A posição sai ali e você observa o preço. Não aumente
a posição nem segure além do degrau por esperança.

**d) Se o preço ROMPER 61,8% (fechar além dele), a expansão continua.** O degrau de 100% passa a ser a referência. Se a
posição ainda está aberta, siga até ele pelo Setup. Se já saiu, a reentrada do item e é o caminho.

**e) Sai e entra de novo.** Enquanto o corredor segue em expansão, você PODE reentrar a favor logo depois de sair, inclusive
em POUCOS: sai nos poucos pontos e pega outra fatia da mesma perna, porque o Fibonacci mostra até onde o movimento vai.
Todas estas condições juntas:
- o preço continua além do zero do corredor (não voltou para dentro dele);
- o próximo degrau continua à frente e cabe pelo menos o alvo do Setup entre o preço e o degrau (se não cabe, não reentre);
- o estocástico do tempo do corredor (15m ou 1H) valida a favor: venda com %K abaixo de %D; compra com %K acima de %D;
- a média de 20 não foi tocada (tocou = a expansão acabou; é o aviso de fibCorridor);
- um candle fechou além do extremo do candle anterior, confirmando que o movimento voltou a andar.
Cada reentrada é uma entrada nova, com o próprio stop no ponto que invalida a leitura. Reentrar NÃO é aumentar a mão
para recuperar perda; nunca reentre para compensar a saída anterior.

**f) Não reentre quando:** o preço voltou para dentro do corredor; a média de 20 foi tocada; o próximo degrau está tão
perto que não cabe o alvo do Setup; o estocástico do corredor não valida; ou o corredor pede "redesenhar" (degraus
esgotados: suba para o tempo maior antes de decidir).

**g) Registro.** Em log_thought escreva: estado do fibonacci (expansão de alta ou de baixa, e em qual tempo), degrau
atual e próximo com a distância em %, Setup (poucos, médios ou muitos), se você sai no degrau ou reentra, e o zero do
corredor como invalidação.

Ressalva: é regra do Cleber, ainda sem teste estatístico. O backtest de 14/10 não achou vantagem sobre o passeio aleatório para
este tipo de alvo. Por isso é DEMO, e o resultado (poucos pontos, reentradas, acerto e líquido por entrada) é o que
vai julgar a regra.
