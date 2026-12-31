# Conversa de 19/12/2026: régua, Fibonacci, reentrada e pesquisa de pernadas

> Registro da conversa com o Cleber. As falas dele estão como ele escreveu (com ajustes de pontuação).
> As respostas do assistente estão resumidas quando traziam saídas longas de ferramenta; os números e
> conclusões são os que foram apresentados ao Cleber. Nada aqui foi commitado pelo assistente.

---

## 1. Regra do rompimento de topo, Fibonacci e reentrada

**Cleber:** a IA tem que saber que, quando o ativo faz rompimento de topo, ela desenha um Fibonacci e
sabe até onde o mercado vai. Ao chegar em 61,8%, larga e observa. Se romper 61,8%, continua. Conforme o
Setup (poucos, médios ou muitos pontos), ela pega os pontos configurados e encerra. Com poucos pontos, se
ainda tiver condições de pegar a mesma alta do Fibo, ela pode sair e entrar de novo, porque tem certeza
de onde o movimento vai. "Transponha isso para ela."

**Assistente (diagnóstico do que já existia):**
- O sistema já calcula o corredor de Fibonacci (`fibCorridor.ts`, `fibLive.ts`) em 15m e 1H, com degraus
  61,8%, 100% e 161,8%, e expõe o estado em `get_mt5_quote` (EXPANSAO_DE_ALTA/BAIXA, RETRACAO, SEM_ESTRUTURA).
- O modo expansão (`expansionPlan.ts`, `tools.ts`) põe o alvo no próximo degrau, mas só fora de POUCOS
  (`MT5_EXPANSION_IN_POUCOS=false` por padrão).
- Em expansão a favor, o código libera as travas de julgamento (`EXPANSION_RELEASED_GATES`), mas nunca o R:R mínimo.
- Havia texto sobre reentrada no método, sem checagem de código para o espaço até o degrau nem para a média de 20.

**Entregue:** a seção 16 de `llm-active-brain/METODO_OPERACIONAL.md`, "Fibonacci depois do rompimento: até
onde vai, onde sai e quando entra de novo". Resumo:
- a) Rompimento de topo/fundo fechado no 15m ou 1H = expansão; a perna vai do topo anterior ao fundo rompido
  (zero do corredor); degraus 61,8/100/161,8%.
- b) POUCOS: encerra dentro dos poucos pontos do Setup, sem segurar até o degrau. MÉDIOS/MUITOS: segue até o
  próximo degrau.
- c) Em 61,8%: larga e observa.
- d) Se fechar além de 61,8%, o alvo passa para 100%.
- e) Reentrada a favor enquanto o corredor estiver em expansão, com condições: preço além do zero; cabe o alvo
  do Setup até o degrau; estocástico do tempo do corredor validando; média de 20 não tocada; candle fechado
  além do extremo anterior.
- f) Não reentrar nas situações contrárias.
- g) Registro obrigatório em log_thought.

Commit da seção 16: `54ccf253b` (commit de outra origem; conferir se é a versão desejada).

---

## 2. "Se deixar só no método, é eficiente?"

**Cleber:** "Eu busco eficiência, cara. Se ela for realmente cumprir o que eu tô falando, por mim, beleza."

**Assistente:** não é eficiente o bastante para as partes numéricas. O método decide bem o lado e o momento,
mas regra escrita é lida de forma irregular. O CLAUDE.md do projeto já registra que a IA inventava veto e lia
indicador errado, e por isso vetos duros foram para código. Já estava em código: validação do estocástico
para reentrada e reforço, e R:R mínimo. Faltava: espaço até o próximo degrau, média de 20 e candle além do
extremo anterior. Propôs colocar em código essas três condições. Cleber aceitou.

---

## 3. Implementação das checagens em código

- **Módulo novo:** `llm-active-brain/src/expansionReentry.ts`, função pura `checkExpansionEntry`. Três
  checagens: (1) o próximo degrau está a uma distância maior ou igual ao alvo desta operação; (2) a média
  de 20 não foi tocada nas últimas 3 velas; (3) a última vela fechou além do extremo da vela anterior. Com
  menos de 22 velas, recusa (fail-closed).
- **Ligação:** `llm-active-brain/src/tools.ts` (23 linhas), em `open_position`, logo antes do R:R mínimo,
  quando a expansão libera o trade. Recusa com "Posicao NAO aberta". Rollback: `MT5_EXPANSION_REENTRY_RULE=false`.
- **Vale também no DEMO.** É uma exceção à regra "DEMO sem travas" de 18/12, porque é a própria regra
  de expansão pedida pelo Cleber.
- **Testes:** tipos de `src/` compilam limpos (os 20 erros restantes estão em `scripts/` e já existiam).
  Testes sintéticos: o caso correto passa; a média de 20 tocada e o fechamento que não ultrapassa o
  extremo anterior são recusados; a checagem de espaço também recusa quando o alvo não cabe.
- **Não testado ao vivo.** Não houve reinício do motor: o `tools.ts` só vale após reinício, que depende
  de autorização do Cleber.
- **Comando para commit** (apresentado ao Cleber, não executado):
  ```bash
  cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader
  git add llm-active-brain/src/expansionReentry.ts llm-active-brain/src/tools.ts
  git commit -m "llm-brain: entrada na expansao de Fibonacci so com espaco ate o degrau, media de 20 livre e vela fechada alem do extremo (secao 16)"
  ```
  Antes do commit, conferir o diff do `tools.ts`, porque o repositório tem outras mudanças não commitadas.

---

## 4. Pergunta sobre o agente "matemático"

**Cleber:** perguntou se já tinha pedido um agente matemático para calcular o tamanho das pernadas e
prever isso para ajudar a IA.

**Assistente:** não tinha esse pedido no contexto da sessão. Nas notas do projeto, achou dois registros
próximos: o item 5a do CLAUDE.md (ML de magnitude de alvo, parado por falta de amostra limpa de `mfe_usd`)
e a SESSAO_2026-08-23 (pedido de agentes nível RenTech, tratado "em espírito"). Nada construído.

**Cleber:** queria um agente com "expertise de Einstein", com poder de cálculo para fazer as contas pesadas
das pernadas de alta e baixa, usando ou não Fibonacci.

**Assistente (opinião):** prever tamanho de pernada tem base melhor do que prever direção, porque a volatilidade
se agrupa no tempo. Mas o "Einstein" não dá poder de cálculo: um agente de linguagem não faz conta pesada de
forma confiável. O cálculo tem que ser código estatístico, e a IA consulta o resultado. Propôs fases: pesquisa
offline, critério de aprovação fixo e fora da amostra, e só depois exposição no `get_mt5_quote`.

---

## 5. Pesquisa de pernadas (fase 1)

**Cleber:** "Começar a pesquisa." Depois: "o que você diz? O que você vai pesquisar? Tem que calcular as
pernadas. É cálculo, é randômico, customizado, dinâmico."

**Assistente:** separou o cálculo, que é determinístico e configurável (K, período do ATR, tempo gráfico),
do que é aleatório, que é a pernada que ainda não aconteceu. O resultado útil é uma distribuição, não um
número. A pergunta de pesquisa: o estado no início da pernada muda a distribuição do tamanho?

**Hipótese registrada antes de rodar:** `research/experiments/2026-12-19-pernadas-magnitude/hypothesis.md`.
- ZigZag causal com reversão de K x ATR14 (K = 2); pivô confirmado só após devolver K x ATR do extremo.
- Tamanho da pernada em ATR14 no instante em que ela começa.
- Modelos walk-forward: B0 (todas as pernadas passadas), M1 (mesmo terço de volatilidade), M2 (M1 + direção).
- Métrica: perda de quantil (pinball) em q50 e q75 fora da amostra; calibração; IC por bootstrap em blocos.
- Critério: melhora de 5% no q75 frente ao B0, IC inteiro abaixo de zero, calibração entre 0,70 e 0,80, nos 4 casos.

**Dados:** candles públicos da Binance (sem chave), BTC e ETH, 1H (~2 anos) e 15m (~1 ano). Ficam em `data/`,
fora do commit.

**Resultado:** rejeitado. Nenhum dos 4 casos passou. A melhora máxima foi de 0,9%. Em unidades de ATR, a
pernada é estável: mediana ~4 ATR, quantil 75 ~5,7 ATR. O B0 já é calibrado (~0,73–0,74). Condicionar pelo
regime de volatilidade não acrescenta previsão.

**Veredito:** `verdict.md` na mesma pasta.

---

## 6. Varredura de K e fase 2 (fim de semana e dia anterior)

**Cleber:** pediu a varredura de K e disse que o "matemático" seria útil no fim de semana, que às vezes fica
parado e às vezes explode. Sugeriu usar a máxima e a mínima do candle do dia anterior como referência.

**Assistente:** registrou a fase 2 antes de rodar (`hypothesis-fase2.md`), com:
- K = 1,5 / 2 / 3, exploratório, sem critério de promoção.
- Feature de fim de semana (sábado e domingo em UTC).
- Feature de dia anterior: amplitude em ATR e lado do pivô em relação à média do dia anterior.
- M3 (mesmo tipo de dia e mesmo terço de volatilidade) e M4 (mesma faixa de amplitude do dia anterior e mesmo lado).
- Critério: os mesmos 5%, com IC a 99,375% (Bonferroni 8 testes).

**Resultado:**
- K: nenhuma combinação atinge 5%. O único sinal, BTC 1H com K = 1,5 (+1,6%), não se repete no ETH.
- Fim de semana: em ATR, a pernada é parecida com a da semana (no 1H um pouco maior, no 15m igual). O ATR
  já se ajusta a fins de semana agitados.
- M3 e M4 reprovados nos 4 casos.
- Limite: BTC e ETH negociam todo fim de semana. A hipótese de fim de semana com mercado fechado só pode
  ser testada em índices e forex, com histórico da MetaAPI.

**Veredito:** `verdict-fase2-e-varredura-K.md`. Saídas em `results_sweepK*.json`.

---

## 7. Decisões e pendências

| Item | Estado |
|---|---|
| Seção 16 do método (Fibonacci e reentrada) | Commitada em `54ccf253b`; conferir a versão |
| Checagens de expansão em código (`expansionReentry.ts` + `tools.ts`) | Pronto e testado em sintético; **não commitado**; **não ativo** (falta reinício, com autorização) |
| Teste ao vivo da regra de reentrada | Pendente (depende do reinício) |
| Pesquisa de pernadas, fase 1 | Rejeitada (`verdict.md`); commit sugerido ao Cleber |
| Varredura de K e fase 2 | Rejeitadas (`verdict-fase2-e-varredura-K.md`); commit sugerido ao Cleber |
| Agente "matemático" de pernadas | Não construído; dependeria de índices e forex para testar a hipótese de fim de semana |
| Hora UTC como feature | Calculada, nunca testada como modelo |
| Estado do corredor de Fibonacci como feature | Não testado como modelo |

**Próxima decisão do Cleber:** seguir para o teste de índices e forex (fim de semana com mercado fechado,
com histórico da MetaAPI), ou encerrar a linha de pernadas.

**Autorizações pendentes:** reiniciar o motor (`llm-active-brain`) para o `tools.ts` valer; commit dos
arquivos listados acima.
