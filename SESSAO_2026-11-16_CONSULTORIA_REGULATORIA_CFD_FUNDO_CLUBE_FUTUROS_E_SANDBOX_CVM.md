# Sessão de 2026-11-16 — Consultoria regulatória: país, CFD, fundo, clube, futuros e sandbox da CVM

> Conversa de consultoria (sem código). Documento consolidado a partir do
> histórico da sessão. **Não é parecer jurídico.** Tudo que está marcado como
> "não confirmado" precisa de checagem com advogado de mercado de capitais ou
> direto na fonte (CVM, B3, corretora). Nada foi commitado.

## 1. Perguntas feitas (em ordem)

1. Melhor país para estabelecer a empresa (legislação, controle, impostos).
2. Cruzar a análise com o dossiê jurídico (`Dossie_Juridico_Neural_Day_Trader.pdf`, 2026-11-05).
3. Refazer a análise assumindo que o usuário opera dinheiro real.
4. Trabalhar e operar no Brasil, só com ativos internacionais: é possível?
5. Quais corretoras no Brasil oferecem CFD sob a CVM? E quais no exterior seguem regras do BCB/Receita?
6. Como funcionar como fundo depois de validar a vantagem; começar com poucos investidores, cobrando spread e taxa de administração.
7. Como montar um clube de investimento (detalhes, impostos, forma de cobrar) e se pode manter custódia.
8. Qual modelo dá menos dor de cabeça regulatória, assumindo que o modelo funciona.
9. Passo a passo para legalizar a tecnologia no Brasil.
10. Por que não operar ativos do mundo todo (mini índice/mini dólar são piores, na visão do Cleber).
11. O que é CFD.
12. Onde se estabelecer legalmente para oferecer CFD; licença nos Emirados limita aos usuários de lá?
13. E se a tecnologia for usada só para uso próprio no Brasil, "do jeitinho que está".
14. Passo a passo para adequar a operação à tabela CFD → futuros CME/COMEX/NYMEX.
15. Precisa de outra corretora? Qual?
16. Pedido de achar uma "manobra jurídica" para operar CFD fugindo da fiscalização (**recusado**, ver seção 8).
17. Explicar em detalhe o sandbox regulatório da CVM (Res. 29/2021).
18. Salvar tudo num .md (este arquivo).

## 2. Conclusões principais

- **A jurisdição importa menos que o desenho do produto e da remuneração.** A licença segue o cliente: clientes brasileiros ⇒ regime CVM, qualquer que seja a sede da empresa.
- **CFD não pode ser oferecido legalmente a brasileiros.** CFD é contrato de balcão com a corretora como contraparte. A CVM afirma que não há oferta de CFD/Forex autorizada no Brasil. Pessoa física pode operar a própria conta no exterior (regras de BCB e Receita). Empresas estrangeiras não podem captar brasileiros sem autorização (casos da CVM: IQ Option; Trinota/Harindale/Oryx em fev/2026).
- **Operar o próprio dinheiro em CFD é legal** e é o caminho de menor atrito. Também é como se constrói o histórico auditável que qualquer estrutura futura vai exigir.
- **Ativos globais são possíveis via futuros reais** da CME/COMEX/NYMEX (micro contratos), não via CFD.
- **Decisão da CVM de 29/05/2026** (divulgada 01/06/2026): CME, CBOT, NYMEX e COMEX entram no regime de *introducing broker* (corretora estrangeira + instituição brasileira do sistema de distribuição; suitability, PLD, supervisão local). A efetividade depende de verificação pela CVM, sem data. CFD não é coberto. Só relevante para atender terceiros.
- **Menos dor de cabeça regulatória (ordem):** (1) licenciar o modelo para entidade já regulada; (2) parceria com gestora/carteira administrada; (3) gestora/fundo próprio. Clube de investimento **não encaixa** (≥67% em ações, sem investimento direto no exterior, só derivativos de bolsa).
- **Custódia:** a empresa/gestor nunca deve segurar dinheiro ou ativos de clientes, nem fazer pooling. "Spread" não é remuneração legítima de gestão; taxa de administração pertence ao administrador fiduciário, e o gestor recebe taxa de gestão + performance (regras exatas a confirmar).
- **Dossiê:** sem vantagem comprovada (572 entradas demo, −US$374; nenhum sinal mecânico com edge); promessas na página de vendas sem sustentação; conflito de interesse por comissão/rebate por lote; motor rodando no computador pessoal do fundador; dados pessoais com fornecedores no exterior.

## 3. Quadro regulatório e tributário (resumo)

- **CVM Res. 19** (consultor), **Res. 21** (administrador de carteiras/gestor), **CVM 175** (fundos), **Res. CVM 11/2020** (clubes; possível revogação/substituição não verificada; regulamento novo da B3, OC 020-2026, de out/2026, **não lido**), **Res. CVM 29/2021** (sandbox), **Lei 6.385/76 art. 27-E** (atuar sem registro é crime), contrato de investimento coletivo, suitability, LGPD, CDC (cláusula de foro estrangeiro não vincula consumidor brasileiro).
- **Tributação:** Lei 14.754/2023 (15% ao ano sobre aplicações financeiras no exterior; regras de CFC para empresa estrangeira controlada por residente; come-cotas 15%/20% em maio/novembro; fundo de ações 15% no resgate); DIRPF; CBE ao BCB acima de ~US$1 milhão (confirmar limite atual); IOF na remessa (~0,38% segundo um guia); tributação específica de clube **não confirmada**.
- **Clube de investimento:** 3 a 50 pessoas físicas, máx. 40% por cotista, ≥67% em ações, sem investimento direto no exterior, só derivativos de bolsa, administrador = corretora/DTVM/banco, gestor cotista sem remuneração, vedado AAI; registro via administrador no sistema da B3 + estatuto em cartório + CNPJ.

## 4. CFD → futuros (conceitos da migração)

- Micro contratos CME (MES US$5/ponto, MNQ US$2/ponto, MGC 10 oz, MCL 100 bbl, MBT 0,1 BTC, M6E).
- Rolagem de contratos / contínuo; dimensionamento em lotes inteiros contra teto de risco; custo = comissão + taxas da bolsa + slippage; **sem negociação no fim de semana** (a cesta cripto de fim de semana deixa de existir); ordens bracket (OCO); protocolo de rodadas de 10 entradas; paper trading.
- MetaAPI/MT5 não serve CME ⇒ novo conector de corretora (ex.: IBKR TWS/Gateway API).

## 5. Qual corretora (pergunta 15)

- **Sim, outra corretora é necessária.** A Infinox via MT5 entrega CFD, não futuros da CME.
- **Candidata principal: Interactive Brokers (IBKR).** Brasileiros conseguem abrir conta, com processo trabalhoso; permissão de futuros é configurada à parte; depósito inicial recomendado ~US$10.000; remessa em 2 a 5 dias úteis com IOF e taxas; possui API e conta demo; pode haver comissão mínima para uso de API. Fontes são blogs: confirmar com a corretora.
- **AMP Futures e Tradovate/NinjaTrader:** aceitação de residentes no Brasil **não confirmada**. Fonte de comunidade diz que a AMP passou a usar MT5 para novos clientes (hipótese: poderia reaproveitar a camada MetaAPI/MT5; verificar).
- **Corretoras brasileiras:** a decisão de junho/2026 abre a CME ao modelo com parceiro brasileiro, mas depende de verificação sem data. Não achei corretora que já ofereça.
- **Checklist para confirmar:** aceita residente no Brasil para futuros da CME direto ou só via intermediário? custo real de API e de dados de mercado? comissão por contrato e margem intradiária dos micros? ordens de stop/alvo vinculadas e operação automática? conta demo?
- Sugestão: começar pela IBKR em demo e manter a Infinox em paralelo durante a migração (uso próprio é legal).

## 6. Pedido de "manobra" para fugir da fiscalização (pergunta 16)

Recusado. Motivos:
1. Estruturar para esconder oferta irregular passa a ser burla e agrava a infração (art. 27-E).
2. Não funciona no caso: site em português, marketing para o Brasil, clientes brasileiros e dinheiro por bancos brasileiros são visíveis, e a CVM tem histórico de ação contra plataformas estrangeiras que miram brasileiros. O dossiê já aponta ausência de vantagem comprovada; investidor que perde numa estrutura montada para driblar a regulação gera responsabilidade pessoal.

Caminhos legítimos listados: operar o próprio dinheiro em CFD; licenciar a tecnologia a entidade regulada; parceria com broker estrangeiro regulado atendendo apenas clientes das jurisdições cobertas pela licença dele; sandbox da CVM (Res. 29/2021); futuros CME/COMEX com gestora registrada.

## 7. Sandbox regulatório da CVM — Res. CVM 29/2021 (texto integral lido)

Fonte: [resol029.pdf (CVM)](https://conteudo.cvm.gov.br/cvm_institucional/export/sites/cvm/legislacao/resolucoes/anexos/001/resol029.pdf).

**O que é (arts. 1º e 2º).** Autorização temporária para testar modelo de negócio inovador em atividade regulada pela CVM, com dispensa de requisitos regulatórios e condições, limites e salvaguardas fixados antes. Modelo inovador = tecnologia inovadora/uso inovador de tecnologia ou produto/serviço/arranjo ainda não oferecido, com potencial de ganho de eficiência, redução de custo ou ampliação de acesso.

**Limitações estruturais.** Dispensa requisitos *regulatórios*, não a lei. A atividade precisa estar no mercado de valores mobiliários regulado pela CVM.

**Porta de entrada (art. 3º).** Só abre por *comunicado ao mercado* aprovado pelo Colegiado, com cronograma, critérios de elegibilidade, conteúdo da proposta, critérios de seleção e número máximo de selecionados. Não gera direito nem expectativa de direito e pode ser suspenso antes das autorizações (§ 3º). Não confirmei se há janela aberta hoje; decisão da CVM de 03/12/2025 cita "NEXUS – Núcleo de experimentação: LEAP e Sandbox" (conteúdo não lido).

**Elegibilidade (art. 5º).** Atividade inovadora; capacidade técnica e financeira; administradores e controladores sem impedimentos (inabilitação, crimes listados, indisponibilidade de bens); sem proibição de contratar com instituições financeiras oficiais ou de licitar; mecanismos mínimos de segurança cibernética, guarda de registros para auditoria e PLD/FT; modelo validado por prova de conceito/protótipo (não pode ser puramente conceitual). Pessoa jurídica estrangeira pode participar.

**Proposta (art. 6º).** Descrição e nicho; benefícios; métricas de desempenho; validação preliminar; dispensas pretendidas e motivos; sugestão de condições/limites/salvaguardas (nº de clientes, volume máximo, canal de reclamações, transparência extra, restrição de valores mobiliários); análise de riscos (cibernético, dados pessoais, PLD/FT); cronograma de entrada em operação; plano de contingência para descontinuação ordenada; medidas reparadoras e seguros; indicação do que é sigiloso.

**Análise e seleção (arts. 7 a 11).** Comitê de Sandbox (servidores da CVM) analisa, pode pedir esclarecimentos; propostas inaptas são recusadas com justificativa; aptas vão em relatório ao Colegiado. Critérios de priorização se houver mais aptas que vagas: relevância da inovação tecnológica; estágio de desenvolvimento (favorece quem já opera ou está pronto); magnitude do benefício a clientes; contribuição ao mercado; inclusão financeira; condução primariamente no mercado brasileiro.

**Autorização (art. 12).** Por Deliberação (empresa, atividade, dispensas, condições, data de início). **Prazo: até 1 ano, prorrogável por até mais 1** (máximo 2 anos). Pedido de prorrogação ≥90 dias antes do fim; Colegiado decide ≥30 dias antes; se não decidir, considera-se deferida.

**Monitoramento (art. 13).** Reuniões periódicas com gestores, acesso a documentos e resultados, comunicação de riscos materializados, aviso prévio de mudanças relevantes, demonstração periódica do cumprimento dos limites, informe de reclamações. Pode pedir ampliação/alteração das dispensas (§ 3º).

**Comunicação (arts. 14 e 15).** Todo material e site devem explicar o sandbox, datas da autorização e trazer o aviso obrigatório de atividade experimental. Se a atividade capta ou administra recursos, cada cliente assina **Termo de Ciência de Risco** (Anexo A); investidor profissional é dispensado.

**Encerramento (arts. 16 e 17).** Termina por fim do prazo, pedido, cancelamento ou obtenção de registro definitivo. Nos três primeiros casos executa-se o plano de contingência. Rumo ao registro: o Comitê orienta o pedido; a Superintendência considera a experiência do teste; a autorização continua válida enquanto o pedido tramita (se apresentado até o último dia). Suspensão/cancelamento a qualquer tempo por descumprimento de deveres, falha grave, risco excessivo, informação inverídica, mudança substancial do modelo sem aprovação ou indício de irregularidade; defesa em 10 dias úteis; multa e processo administrativo permanecem possíveis. **Art. 19:** operar com declaração ou documento falso é infração grave.

**Avaliação para o caso do Neural Day Trader (leitura minha, não texto da norma).**
- A favor: tecnologia própria, motor em demo, norma aceita estrangeira e prevê testes pequenos com salvaguardas.
- Contra: (a) **CFD é o ponto mais incerto**, pois a CVM diz que não há oferta de CFD autorizada e não achei base para o sandbox cobri-lo; gestão automatizada de carteira/consultoria em ativos regulados encaixa melhor; (b) **validação do modelo**: o dossiê aponta ausência de vantagem comprovada, e o texto de vendas promete mais do que os dados sustentam (art. 5º, VI; art. 17, IV, b; art. 19); (c) **governança**: motor no computador pessoal e dados em fornecedores no exterior conflitam com os requisitos do art. 5º, V; (d) depende de haver comunicado aberto, com vagas limitadas.

**Passos práticos.**
1. Verificar em gov.br/cvm se há comunicado aberto e os critérios atuais.
2. Contratar advogado de mercado de capitais para enquadrar a atividade a testar e confirmar se CFD cabe.
3. Montar histórico auditável que sustente a validação preliminar e corrigir os textos de venda.
4. Migrar infraestrutura e dados para ambiente com controle, logs e plano de segurança.
5. Redigir a proposta do art. 6º com limite de clientes, teto de capital e plano de contingência.

## 8. Itens não verificados / pendências

- Se há comunicado de sandbox aberto em 2026 e o que é o "NEXUS – LEAP e Sandbox".
- Se o sandbox pode cobrir qualquer modelo com CFD (dúvida alta).
- Elegibilidade de residentes no Brasil para futuros CME em IBKR, AMP e Tradovate; custos de API e dados.
- Tributação de clube de investimento; vigência atual da Res. CVM 11/2020 e novo regulamento B3 (OC 020-2026, não lido); regras de taxa de performance e prazos mínimos de publicidade; limite atual do CBE.
- Documentos que vieram ilegíveis nesta sessão: Mayer Brown e B3 OC 020-2026 (PDFs binários); PDF de critérios de seleção do sandbox (73 KB, texto não extraído).
- Próximos passos oferecidos e ainda não aceitos: mapa das mudanças de código para a migração a futuros (conector de corretora, `assetDatabase`/contract specs, `ExecutionCost`, lot sizing), plano de teste com comissão e slippage reais, roteiro de perguntas ao advogado e esqueleto da proposta do art. 6º.

## 9. Fontes consultadas

- [Resolução CVM 29/2021 (CVM)](https://conteudo.cvm.gov.br/cvm_institucional/export/sites/cvm/legislacao/resolucoes/anexos/001/resol029.pdf)
- [Decisão da CVM de 03/12/2025](https://conteudo.cvm.gov.br/decisoes/2025/20251203_R1.html)
- [Interactive Brokers no Brasil 2026 (Awake Trader)](https://www.awaketrader.com/pt/educacao/interactive-brokers-brasil-2026-como-abrir-conta)
- [Requisitos mínimos de conta (Interactive Brokers)](https://www.interactivebrokers.com/pt/accounts/required-minimums.php)
- [Tradovate versus AMP Futures (QuantVPS)](https://www.quantvps.com/blog/tradovate-versus-amp-futures)
- [CVM abre bolsas de derivativos dos EUA ao introducing broker (Capital Aberto)](https://capitalaberto.com.br/regulacao/2026/06/cvm-abre-bolsas-de-derivativos-dos-eua-ao-introducing-broker)
