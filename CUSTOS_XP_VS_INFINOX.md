# Custos por operação: XP (WIN e WDO na B3) × Infinox (Bitcoin e S&P 500)

Data: 2026-12-11. Papel de trabalho com estimativas. Cada linha diz se o valor está confirmado, estimado ou faltando. Nada aqui é cotação do dia.

## 1. Premissas

| Item | Valor usado | Situação |
|---|---|---|
| WIN (mini índice) | ~172.500 pontos × R$ 0,20 = nocional ≈ R$ 34.500 por contrato | preço de manchete, não cotação de hoje |
| WDO (mini dólar) | ~5.180 pontos × R$ 10 = nocional ≈ R$ 51.800 por contrato | preço de manchete, não cotação de hoje |
| Operação | ida e volta (compra + venda), 1 contrato | — |
| Tamanho da conta, volume | não informado | faltando |

## 2. Inventário completo: XP (WIN e WDO)

| Linha de custo | Quando incide | Valor usado | Situação |
|---|---|---|---|
| Corretagem | sempre, exceto com RLP | RLP ativo: R$ 0. Sem RLP: R$ 1,00 por contrato por lado | confirmado pela página de custos da XP e pela sua nota (zerada) |
| Emolumentos B3 | todo contrato negociado | WIN: R$ 0,03 a R$ 0,25 por lado, faixa das fontes. WDO: ≈ R$ 1,20 por lado | conflito entre fontes, não confirmado na tabela oficial |
| Taxa de registro B3 | todo contrato registrado | XP afirma que minicontratos são isentos de registro. Uma calculadora põe R$ 0,16 por operação no WIN | conflito, não confirmado; usar 0 a R$ 0,16 por operação |
| Taxa de liquidação B3 | no ajuste/liquidação | não encontrada | faltando |
| Taxa operacional XP | sobre a base da nota | 3,9% ou 5,9%, segundo a fonte. Uma fonte diz que a base é corretagem + emolumentos + liquidação, outra que é só a corretagem | com RLP a corretagem é zero, então a taxa cai para algo perto de centavos (5,9% sobre ≈ R$ 0,25 é ≈ R$ 0,015) |
| Taxa de permanência | só posição que passa do dia | R$ 0,003 por dia (fonte XP) | 0 em day trade |
| ISS sobre corretagem | só se houver corretagem | 0 com RLP | depende do município da corretora |
| IRRF 0,005% | sobre o ajuste positivo do dia | não incluído (é retenção, não custo) | regra conhecida, valor depende do lucro |
| IR day trade 20% | sobre o lucro líquido do mês | não incluído (é imposto) | regra conhecida, pagamento via DARF |

Subtotal estimado, ida e volta, por contrato:

- **WIN com RLP:** entre ≈ R$ 0,06 (se registro for isento e emolumentos baixos) e ≈ R$ 0,50 (com a estimativa mais alta). Taxa operacional adiciona centavos.
- **WIN sem RLP:** soma R$ 2,00 de corretagem à faixa acima, ≈ R$ 2,06 a R$ 2,50.
- **WDO com RLP:** ≈ R$ 2,40 (emolumentos a R$ 1,20 por lado). Registro não é considerado isento para o WDO nas fontes encontradas, mas também não foi confirmado.
- **WDO sem RLP:** ≈ R$ 4,40.

## 3. Inventário completo: Infinox (Bitcoin e S&P 500)

| Linha de custo | Quando incide | Valor usado | Situação |
|---|---|---|---|
| Spread, S&P 500 (US500) | toda operação | ≈ 0,01% a 0,02% do nocional | estimado a partir de publicação de 2022 da Infinox (≈ 0,4 ponto), antiga |
| Spread, Bitcoin (BTCUSD) | toda operação | ≥ 0,07% do nocional | referência de exchange de cripto medida pelo projeto, não da Infinox |
| Comissão de índice | por lote, ida e volta | US$ 2 (≈ 0,004% de um nocional de US$ 47.000, exemplo) | tabela interna do projeto, não confirmada na Infinox |
| Comissão de cripto | por lote | não definida | fontes conflitam (US$ 0,70, US$ 6 a US$ 7, ou não publicada) |
| Swap overnight | posição que passa da noite | não incluído | faltando |
| Depósito via Pix | depósito | 0 | uma fonte diz sem comissão, não confirmado |
| Conversão BRL → USD | ao depositar e sacar | não incluída | faltando (spread de câmbio) |
| IOF de câmbio | remessa para o exterior | não incluído | faltando, confirmar com o banco |
| Saque | cada saque | US$ 15 em alguns métodos | uma fonte, não confirmado |
| Taxa de inatividade | conta parada | não incluída | faltando |
| IR sobre CFD/Forex | sobre o lucro | não calculado | verificar com contador |

Subtotal estimado, ida e volta, em % do nocional:

- **S&P 500:** spread + comissão ≈ 0,01% a 0,02%.
- **Bitcoin:** spread ≥ 0,07% + comissão não definida ≈ 0,07% ou mais.

## 4. Comparação em porcentagem (só o que foi estimado)

| Operação | % do nocional, ida e volta | Confiança |
|---|---|---|
| XP, WIN, com RLP | ≈ 0,0002% a 0,0015% | média, registro e emolumentos conflitam |
| XP, WDO, com RLP | ≈ 0,0046% | média, emolumentos variam |
| XP, WIN, sem RLP | ≈ 0,006% a 0,007% | média |
| XP, WDO, sem RLP | ≈ 0,0085% | média |
| Infinox, S&P 500 | ≈ 0,01% a 0,02% | baixa, spread de 2022 |
| Infinox, Bitcoin | ≈ 0,07% ou mais | baixa, spread de referência de outra fonte |

**Leitura:** o Bitcoin na Infinox fica entre 15 e 350 vezes acima dos custos da XP com RLP, dependendo de quanto do registro vale. Mesmo com o pior caso da XP, o Bitcoin continua mais caro em porcentagem. O S&P 500 fica acima do WDO com RLP e acima do WIN com RLP, mas a diferença entre S&P e WDO é de algumas vezes, não de ordem de grandeza.

## 5. Ranking (por % do nocional, só custos estimados)

1. XP, WIN, com RLP
2. XP, WDO, com RLP
3. Infinox, S&P 500
4. Infinox, Bitcoin (o mais caro)

XP sem RLP vira o mais caro da XP e fica entre o WDO com RLP e o S&P 500 na Infinox, dependendo do contrato.

## 6. O que ainda não está no papel (precisa da nota e do extrato)

- **Nota de liquidação da XP:** linhas reais de um dia de operação (nome e valor de cada uma). É a forma de resolver o conflito de registro e de confirmar a taxa operacional.
- **Extrato da Infinox:** spread médio real, comissão real, swaps e taxas de depósito, saque e conversão.
- **Volume:** quantos contratos e lotes por mês, porque algumas taxas são fixas e outras variam com o volume.

| Linha da nota ou extrato | Corretora | Valor por contrato ou lote | Taxa, imposto ou variável? |
|---|---|---|---|
| (preencher) | | | |
| (preencher) | | | |
| (preencher) | | | |
| (preencher) | | | |

## 7. Fontes

- Preços e nocional: manchetes de mercado (SpaceMoney e Investidor Invest). Não são cotação do dia.
- Corretagem, RLP e taxa operacional da XP: página de custos operacionais da XP (institucional.xpi.com.br/comece-a-investir/custos-operacionais), material de minicontratos da XP (conteudos.xpi.com.br) e reclamações no Reclame Aqui sobre taxa operacional.
- Emolumentos, registro e liquidação B3: Atom Notícias, AutoProfit, Nelogica, Warren, Traders. Nenhuma trouxe a tabela oficial, então conferir na B3.
- Infinox: fxscouts, corretoraforex, WikiFX, InvestorTrip, Brokermat. Publicações conflitam e a de spread é de 2022.
- Tabela interna do projeto: comissão de índice e cripto da Infinox, da pesquisa de custos anterior.
