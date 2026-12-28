# Rascunho: head no corredor de Fibonacci

**STATUS: INATIVO, RASCUNHO PARA REVISÃO DO CLEBER.**
Este arquivo não é lido pela LLM. Não está em `METODO_OPERACIONAL.md` nem no prompt. Não virar regra antes de os pontos em aberto (seção 5) serem decididos e a regra ser escrita no método.

## 1. Conceitos

- **Corredor:** a perna que vai do topo anterior até o zero do corredor (o fundo rompido). Degraus de Fibonacci: 61,8%, 100% e 161,8%.
- **Head:** travamento completo da posição. Uma ordem contrária, com o mesmo volume da posição, colocada exatamente na linha do degrau. Com o head executado, a exposição líquida fica zero.
- **Liberação:** fechamento de candle de 15m acima ou abaixo da linha do degrau.

## 2. Regras

1. **Primeiro degrau (61,8%):** ao atingir a linha, colocar o head com volume igual ao da posição.
2. **Head executado:** a posição fica travada. A IA não opera essa posição até haver liberação.
3. **Sem prazo:** o head permanece até um candle de 15m fechar acima ou abaixo da linha do degrau. Não há limite de tempo.
4. **Liberação, lado que fica:** o lado que fica é o da direção do fechamento do candle. Se fecha acima da linha, fica a compra e sai a venda. Se fecha abaixo, fica a venda e sai a compra. *(Leitura minha, a confirmar.)*
5. **Após a liberação:**
   - Se o preço continua na direção liberada, a IA segue atrás dele.
   - No degrau de 100%, colocar novo head na linha e repetir a lógica.
   - Se o preço devolve num degrau, a IA volta junto com o movimento.
   - Se o preço estica até 161,8%, a IA segue até lá.
6. **Confirmação da execução:** o head só vale como travado depois que a corretora confirma a ordem (ticket e posição). Sem confirmação, o sistema não considera o head executado e registra o evento.

## 3. Relação com as regras atuais do motor

Esta regra contradiz regras que existem hoje. Precisa de exceção explícita para o corredor de Fibonacci, senão o motor bloqueia o head:

- **Uma posição por símbolo**, e bloqueio de posição contrária no mesmo ativo (`tools.ts`, guarda de posição oposta).
- **Stop obrigatório** em toda entrada.
- **R:R mínimo de 1:1** e **teto de US$ 7** por operação (`MT5_HARD_RISK_USD`).
- **Operações manuais:** `agent.ts`, linha 142, proíbe hedge contra posições manuais. Isso não se aplica às posições da própria IA, mas o texto precisa deixar isso claro.

## 4. Premissa que precisa de validação

A regra supõe que "a direção já é conhecida" e que o mercado vai devolver ou continuar. Isso é verdade no sentido de que as duas coisas são possíveis, mas não diz qual vai acontecer. A regra só funciona porque a decisão vem da condição objetiva de liberação (candle de 15m fora da linha).

Os testes do projeto não mostraram vantagem direcional. Esta regra **não tem validação estatística**. Não deve ser apresentada como edge.

Riscos ainda não medidos:
- Head sem prazo pode ficar aberto por muito tempo. Custo de swap e margem devem ser medidos.
- Se a margem não cobrir o head, o sistema precisa de um comportamento definido. O Cleber informou que a corretora não vai recusar a ordem, mas os dados de 20/12 mostram margem livre negativa.

## 5. Pontos em aberto (decisão do Cleber)

1. **Mapeamento de lado na liberação** (item 4 da seção 2): confirmar.
2. **Definição de "fora":** fechamento além da linha do degrau (escolhido) ou além do zero do corredor.
3. **Head com mesmo volume** (escolhido: lote completo). Confirmar em todos os degraus.
4. **Conta Hedging** (confirmada pelo sistema: `ACCOUNT_MARGIN_MODE_RETAIL_HEDGING`).
5. **Comportamento se a corretora rejeitar o head:** não definido.
6. **Exceção às regras atuais do motor** (seção 3): como será implementada, e se o motor precisa de código novo.
7. **Limite de tempo, se houver:** hoje, nenhum.

## 6. Próximo passo

Depois das decisões acima, a seção 2 vira texto da seção de corredor em `METODO_OPERACIONAL.md`. Só então entra no prompt da LLM. Mudança de código no motor é um passo separado, com revisão.
