# Conversa 2026-12-19 — um motor ou dois, latência do LLM Brain e teste da pausa

Registro da conversa do dia. Tudo que foi dito pelo Cleber e respondido por mim está aqui; o conteúdo dos resultados de ferramentas foi resumido onde o texto bruto era longo (logs, trechos de código).

---

## 1. Um motor para demo e real, ou dois?

**Pergunta do Cleber (resumo):** faria sentido ter um motor para operar só o demo e outro distinto só para a conta real? Por causa de delay e outras nuances que a IA precisaria saber. Ou dá para fazer um espelho, com a mesma IA operando os dois? O que seria mais eficiente e produtivo: dois motores ou um só?

**Resposta:**

Recomendação: **um motor só, com duas portas de execução (demo e real).** Dois motores separados seriam menos produtivos.

**Por que não dois motores**

- **O demo só valida o real se a decisão for a mesma.** Se o cérebro do real divergir do demo, o demo deixa de prever o real e você não consegue separar erro de decisão de erro de execução.
- **O delay não justifica um cérebro novo.** A latência MetaAPI mediu mediana de ~540 ms e p90 de ~1,9 s. O ciclo de decisão do LLM é bem mais lento que isso. O que muda entre demo e real é a execução: preenchimento no ask/bid e não no meio, slippage, stop na corretora, lote mínimo e saldo real. Isso é camada de execução, não raciocínio.
- **Custo operacional alto.** Dois processos no Mac (já tivemos 13 zumbis), duas cargas no NVIDIA (já houve 429), duas leituras na conta MetaAPI compartilhada, dois conjuntos de método/prompt para manter (METODO_OPERACIONAL), e o aprendizado (`desk_decisions`, contrafactual) se divide.
- **Você já foi nessa direção.** O commit `05556615f` faz o real seguir as regras do demo no treino. Dois motores desfariam isso.

**Como fazer o espelho direito**

- **Uma decisão por ciclo, executada em dois adaptadores:** um broker virtual (demo, com spread e comissão medidos) e um broker MetaAPI (real).
- **Mesmo sinal, dois preenchimentos.** Isso mede exatamente o custo da execução real contra o demo, que é o dado que falta para responder "por que o real perde mais?".
- **Modo como perfil de configuração, não como motor.** Risco por trade, teto de lote, US$ 7 de perda máxima, limites de drawdown e circuit breaker ficam por conta. Diferença de política vai para config, não para o código do cérebro.
- **Estado por conta.** Posições, saldo e equity no contexto do LLM são de cada conta. Se o real já tem posição aberta, a decisão pode legitimamente diferir.
- **Divergência que precisa ser registrada.** O real pode recusar o que o demo aceita, por exemplo quando o lote mínimo não cabe nos US$ 50 ou pelo teto de US$ 7. Essas recusas devem ser logadas como contrafactual no demo, senão o demo fica otimista.
- **Guardas de execução só no real:** cotação fresca no momento do envio (já existe), reconciliação com a corretora (já existe) e re-cotação antes de mandar a ordem.

**Quando reconsiderar:** só faz sentido um segundo motor se o real precisar de método ou modelo deliberadamente diferente, por exemplo mais conservador. Aí é outro experimento, com hipótese e critério próprios.

Sem ação de código nesta etapa.

---

## 2. A análise da IA está lenta

**Mensagem do Cleber (resumo):** a análise dos ativos demora demais no real. Ele já tinha reclamado antes. Quer o delay o mais próximo possível de zero, no demo e no real, sabendo que zero é impossível, mas precisa ser otimizado ao máximo.

**Diagnóstico** (a partir de `llm-active-brain/src/agent.ts`, `tools.ts`, `mt5Broker.ts`, `atr.ts`, `config.ts`, `.env` e `llm-brain.log`):

1. **Cada iteração é uma ida e volta completa ao modelo.** Ciclos vão de ~5 a 30 iterações. O ciclo 2 do log bateu no limite de 30 (`MAX_ITERATIONS=30`). Cada `log_thought` (narração) também consome uma volta inteira.
2. **O prompt é grande e é reenviado a cada volta.** O log mostra ~36 a 43 mil tokens por chamada, e a parte fixa sozinha já estoura o orçamento de 35 mil (`fitMessagesToContextBudget`). Mais tokens de entrada significam mais tempo antes da primeira palavra.
3. **Pausa de 3 s entre iterações, ativa agora.** A pausa é `LLM_ITERATION_SLEEP_MS` (`config.ts:159`), que só zera com Ollama. O provedor atual é NVIDIA e o `.env` não sobrescrevia, então ficou em 3000 ms. Com 30 iterações, são 90 s de espera ociosa por ciclo.
4. **Cotações:** o lote de cotações (`primeQuotes`, commit `7b2698705`, feito em 17/12) já está no código. Mesmo assim, cada símbolo ainda faz ~15 leituras de candle dentro de `get_mt5_quote` (`tools.ts`, ~linhas 866–990), em sequência. O teto de 2 requisições simultâneas de candle (`atr.ts`, `MAX_CONCURRENT_CANDLE_REQUESTS`) é deliberado, por causa do limite de 5 da MetaAPI, que é conta compartilhada.
5. **Modelo:** `nvidia/nemotron-3.5-super-vl-120b-a12b` roda no provedor. Não se resolve no nosso código; só trocando o modelo, com teste A/B. O `enable_thinking: false` já está ativo para Nemotron.
6. **Cadência:** `CYCLE_DELAY_SECONDS=40` deixa 40 s de espera entre ciclos. Decisão de cadência do Cleber, não de performance.

**Limite do diagnóstico:** o log não tinha timestamps nem tempo por chamada. Não dava para dizer qual etapa pesa mais. Por isso a primeira ação foi medir, e não otimizar no escuro.

**Histórico relevante:** a sessão de 17/12 (`SESSAO_2026-12-17_VELOCIDADE_DO_MOTOR_LOTE_DE_COTACOES_E_RESTART.md`) já tinha feito o lote de cotações, tirado a pausa de 3 s com Ollama e levantado o thinking do Qwen como maior custo. Hoje o motor roda no NVIDIA, então aquele diagnóstico mudou de provedor.

**Ação feita (só medição, sem mudar decisão):** em `llm-active-brain/src/agent.ts`:
- `tLlmStart` antes da chamada ao modelo, e uma linha por iteração: `[latencia] ciclo N iter M: modelo X s | prompt P tok | saida Q tok | ferramentas: ...`.
- `tToolStart` antes de cada ferramenta, e `resultado (Y ms)` no log da ferramenta.

`tsc --noEmit` do motor: 0 erros em `src/`. Não rodei `validate` (não toquei em lógica). Não reiniciei o motor. Não commitei.

**Commit pendente (rodar pelo Cleber):**

```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader
git add llm-active-brain/src/agent.ts
git commit -m "perf(motor): medição de latência por iteração do LLM e por ferramenta (só log)" -m "Co-Authored-By: Claude Haiku 5.5 <noreply@anthropic.com>"
```

**Próximos passos propostos, em ordem de ganho esperado:**

- **Pausa de 3 s:** maior ganho certo e mais barato. Testar 0 ou 1000 ms (ver seção 3).
- **Narração como ida e volta:** trocar `log_thought` por texto da própria resposta do modelo tiraria uma volta por pensamento. Muda o prompt, precisa de OK do Cleber.
- **Triagem com modelo mais rápido:** usar o Lightning 30B para varrer os ativos e o 120B só para a decisão final. Precisa de teste A/B.
- **Cadência de 40 s:** decisão do Cleber.

---

## 3. Teste da pausa entre iterações

**Mensagem do Cleber:** "Sim, testar" (aceitando o teste da pausa).

**Ações:**

- Baseline de 429 no log atual. As 17 ocorrências de "429" eram falso positivo (partes de números de preço, ex.: `87415.1`). Erro HTTP 429 real: **0**. Retries por timeout de conexão: **2**. Erros 502/503/504: **0**.
- Em `llm-active-brain/.env`, após `LLM_CALL_TIMEOUT_MS=60000` (linha ~219), foi acrescentado:

  ```
  # 2026-12-19 (teste de latência, pedido do Cleber): pausa entre iterações de 3000 para 1000 ms.
  # Critério: 0 erros 429 reais em ~10 ciclos. Se aparecer 429 em rajada, voltar para 3000 (ou remover a linha).
  LLM_ITERATION_SLEEP_MS=1000
  ```

  Confirmado: o `.env` está no `.gitignore` do `llm-active-brain` (não entra em commit).

**Expectativa:** a pausa sai do tempo total de cada ciclo. Com N iterações, a economia é de (N−1) × 2 s:
- Ciclo de 5 iterações: ~8 s a menos.
- Ciclo de 30 iterações: ~58 s a menos.

A economia pode ser conferida no log: as linhas `[latencia]` mostram tempo do modelo e das ferramentas, e a contagem de iterações de cada ciclo mostra quanto de pausa foi removida.

**Critério de decisão:**
- Depois de ~10 ciclos sem 429 real, o 1000 ms fica.
- Se aparecer 429 em rajada, volta para 3000 ms ou remove a linha.
- 0 ms é o próximo passo se o 1000 ms passar sem 429.

**Reinício:** o motor não foi reiniciado por mim. Pelo painel, o motor precisa reiniciar para pegar o novo valor. Esse reinício também carrega a medição de latência, então serve aos dois testes. Regra do projeto: restart só com pedido explícito do Cleber, e controle do motor pelo painel.

**Pendências:**
- Cleber reiniciar o motor pelo painel.
- Commit da medição (comando na seção 2).
- Depois de ~10 ciclos: me avisar, e eu acompanho as linhas `[latencia]` e calculo a economia por ciclo.
- Decidir entre manter 1000 ms, ir para 0 ms ou voltar para 3000 ms.

---

## Referências

- Motor: `llm-active-brain/src/agent.ts`, `tools.ts`, `mt5Broker.ts`, `atr.ts`, `config.ts`
- Configuração: `llm-active-brain/.env` (linhas de `LLM_ITERATION_SLEEP_MS`, `CYCLE_DELAY_SECONDS`, `MAX_ITERATIONS`)
- Sessões relacionadas: `SESSAO_2026-12-17_VELOCIDADE_DO_MOTOR_LOTE_DE_COTACOES_E_RESTART.md`, `SESSAO_2026-12-19_CONTA_REAL_NY_ORDEM_TESTE_E_SINCRONIA.md`
- Commit de lote de cotações: `7b2698705` (17/12)
