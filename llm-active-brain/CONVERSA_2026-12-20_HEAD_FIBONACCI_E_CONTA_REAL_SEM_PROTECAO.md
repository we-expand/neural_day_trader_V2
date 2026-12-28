# Conversa 2026-12-20: LLM autônoma, configuração demo × real, "head" de Fibonacci e posição real sem proteção

Registro da conversa do dia 20/12/2026 (madrugada, horário de Brasília), salvo a pedido do Cleber. Reconstruído a partir do histórico da sessão, incluindo a parte anterior que foi resumida. Não é transcrição literal: preserva as perguntas, as respostas, os achados e o estado ao final.

**Estado ao salvar:** nenhuma alteração de código, `.env`, configuração, banco ou motor foi feita nesta conversa. Nenhum commit. Nenhum monitoramento armado (verificado com `CronList`: nenhum job agendado). O único arquivo novo criado foi o rascunho `RASCUNHO_HEAD_FIBONACCI.md`, que está inativo e não é lido pela LLM.

---

## 1. Pergunta inicial do Cleber

> "O que falta para a nossa LLM começar a operar sozinha de forma autônoma?"

**Resposta dada:** ainda não está pronta. Pendências listadas:

- O caminho de execução real nunca foi provado de ponta a ponta.
- O botão "Parar IA" da plataforma não chega ao motor.
- O feed de preço das altcoins não é confiável (ver seção 6).
- A origem de ordens manuais não é conhecida.
- Os limites de risco divergem entre motor, servidor e frontend.
- Não há stop na corretora para as posições.
- Faltam definições sobre R:R e dimensionamento.

---

## 2. Configuração demo × real

**Pergunta do Cleber:** qual configuração estava sendo usada no modo demo.

Localizei os snapshots `.env.bak-*` e o `ai_user_config`. O Cleber confirmou o snapshot de 18/12 como "demo": `.env.bak-20261218-pre-nvidia`.

Diferenças entre o demo (18/12) e o `.env` atual, verificadas por nome de chave (sem imprimir valores secretos):

| Chave | Demo (18/12) | Atual |
|---|---|---|
| `LLM_PROVIDER` | ollama | nvidia |
| `LLM_MODEL` | `qwen35-trading-48k` | `nvidia/nemotron-3.5-super-vl-120b-a12b` |
| `LLM_CALL_TIMEOUT_MS` | 300000 | 60000 |
| `MT5_HARD_RISK_USD` | 7 | 2,6 |
| `LLM_FALLBACK_MODELS` | ausente | presente |
| `LLM_ITERATION_SLEEP_MS` | ausente | presente |

Não há diferenças nas chaves de URL, conta, login e servidor.

**Erro meu corrigido na conversa:** eu havia dito que o snapshot de 18/12 tinha `MT5_LIVE_EXECUTION_ENABLED=false`, confiança 0, risco 3% e lote máximo 0,1. Esses valores vinham do snapshot de 15/12 (`.env.bak-20261215-pre-sem-travas`). O snapshot de 18/12 tem execução real ligada, confiança 75,01, risco 10% e lote máximo 0,02.

**Decisão do Cleber:** "absolutamente tudo igual ao demo". As travas devem ficar desligadas no real enquanto a IA estiver em treino. Confirmou o snapshot de 18/12 e pediu que a configuração fosse copiada.

**Estado:** a cópia **não foi aplicada**. A conversa foi interrompida pelo problema da seção 5 antes da escrita.

Pendências para aplicar a cópia:

1. Fazer backup do `.env` atual e aplicar a diferença da tabela acima.
2. Desligar as travas exclusivas do real durante o treino: a trava 3 do SAFE MODE em `useApexLogic.ts` (pode fechar posição real forçadamente) e os limites do servidor (perda diária de 5% e drawdown de 35%, na tabela `kv_store_1dbacac6`, chave `risk-config:<userId>`). Isso exige mudança de código ou de banco e autorização explícita.
3. Decidir qual Setup vale. O banco mostra 11 ativos, capital de 21 e atualização às 00:04 UTC de hoje. O congelamento de 17/12 registra 7 ativos e capital de 50. Sem resposta.
4. Reinício do motor apenas pelo painel e apenas com autorização (regra de memória: nunca reiniciar sem perguntar).

---

## 3. Método "head" de Fibonacci

O Cleber descreveu a forma dele de operar, que quer que a LLM replique:

- **Head:** quando o preço atinge um degrau do corredor de Fibonacci, trava-se a posição com uma ordem contrária de **lote inteiro** exatamente sobre a linha. Não é "minúsculo" (ele corrigiu isso).
- **Liberação:** o head é mantido até um **candle de 15m fechar fora da linha**, para cima ou para baixo. **Sem prazo** ("o hedge permanece até algum candle fechar acima ou abaixo da linha").
- **Lado mantido:** o lado na direção do fechamento. Minha leitura, ainda não confirmada.
- **Primeiro alvo:** 61,8% (ele escreveu "0,61%", mas o contexto indica o nível de Fibonacci). Eu assumi 61,8% sem perguntar.
- **Depois:** segue o preço além de 61,8%. Ao chegar em 100%, faz novo head. Se o mercado devolver num desses níveis, volta junto. Se esticar até 161,8%, continua indo atrás.

Ele também disse: "o Fibonacci é para ser aproveitado por inteiro, porque a gente já sabe a direção para onde vai".

**Pontos que eu levantei:**

- Eu descrevi a direção do head como se fosse conhecida, quando é uma regra condicional. Corrigi.
- Com conta de **hedging**, o head de lote inteiro abre posição oposta de mesmo tamanho. Com conta de **netting**, a posição se anula. O Cleber perguntou "qual tipo de conta?" e eu verifiquei: a conta real é **hedging de varejo** (`ACCOUNT_MARGIN_MODE_RETAIL_HEDGING`).
- A margem livre estava negativa (entre −US$ 4,12 e −US$ 10,27 nos dados). O Cleber respondeu: "eu já sei que a corretora não vai recusar". Anotei o dado, sem criar um fallback de margem na especificação.
- Eu afirmei que o head só valeria como travado depois de confirmação da corretora. Isso ficou como exigência no rascunho, sem prejulgar o comportamento da corretora.

**Rascunho criado:** `llm-active-brain/RASCUNHO_HEAD_FIBONACCI.md`.

- Marcado como **inativo** e **não commitado**.
- A LLM não o lê. Não foi incluído em `METODO_OPERACIONAL.md` nem no prompt.
- Lista os conflitos com as regras atuais do motor:
  - uma posição por símbolo;
  - bloqueio de posição oposta em `tools.ts`;
  - stop obrigatório;
  - R:R 1:1;
  - teto de US$ 7;
  - `agent.ts` linha 142, que proíbe hedge contra posições manuais do usuário (não cobre explicitamente as posições da própria IA).
- Decisões em aberto: confirmar o mapeamento do lado de liberação, definir "fora" (fechamento além da linha, com ou sem margem), confirmar head de lote inteiro em todos os graus, decidir o que fazer se a corretora rejeitar o head por margem, criar a exceção às regras do motor e definir o comportamento de margem.

---

## 4. Ordens e posições no MetaTrader (conta real)

O Cleber disse que havia ordens que a plataforma não estava identificando, e depois que "só enxergava a venda" no painel.

Verificado no banco (`live_account_state`, 04:14:42 UTC) e na captura de tela do MT5 enviada pelo Cleber:

| Ticket | Tipo | Volume | Preço | Colocada (horário MT5 / UTC) | Origem | Papel |
|---|---|---|---|---|---|---|
| 1258886221 | Venda a mercado | 0,13 | 46.463,94 | 06:00:10 / 04:00:10 | `POSITION_REASON_MOBILE` | posição **sem S/L e sem T/P** |
| 1258886408 | Venda limite | 0,13 | 46.650,56 | 06:14:21 / 04:14:21 | desconhecida | **aumenta** a venda se o preço subir até ali |
| 1258886441 | Compra limite | 0,2 | 46.133,64 | 06:17:14 / 04:17:14 | desconhecida | alvo abaixo do preço, mas volume **0,2 ≠ 0,13** |

- O horário do broker é UTC+2: 06:00 MT5 = 04:00 UTC. Confirmado pelo banco.
- Ticket 1258885826 apareceu antes e sumiu.
- Ticket 1258885925 (compra limite 0,13 a 46.025,29) estava numa captura anterior e não aparece na mais recente.
- **As ordens pendentes não estão no banco.** O relay ainda não publica ordens pendentes (o commit `29044af8a` não está deployado nem reiniciado). Logo, a plataforma não as mostra, e isso explica a queixa do Cleber, mas não a origem delas.

**Análise (minha):**

- Não existe stop protetor. Para uma venda, o stop seria compra stop **acima** de 46.463,94.
- A venda limite a 46.650,56 **não é proteção**: se o preço subir até ali, a venda dobra para 0,26 e a perda cresce.
- A compra limite a 46.133,64 funciona como alvo da venda, mas com 0,2 em vez de 0,13. Se executar, a posição vira compra de 0,07 em vez de zerar.
- O Cleber disse "tem stop, tem alvo". A captura mostra S/L e T/P vazios, e não aparece nenhuma linha de stop ou alvo ligada ao ticket 1258886221. Pedi os valores exatos das propriedades da posição no MT5. Ainda sem resposta com os valores.
- A margem livre estava negativa (−US$ 4,12) e o nível de margem em 86%.

**Balanço da conta** (captura): saldo 16,47 (antes 19,31, depois 16,12). A variação não foi identificada em nenhum fechamento. Precisa do histórico de negócios no MT5.

**Ponto de dúvida:** eu afirmei que a posição não foi aberta pela IA. Os dados mostram origem `POSITION_REASON_MOBILE`, o que aponta para o app. Não confirmei a origem com o Cleber.

**Ações pendentes do Cleber, que só ele pode fazer no MT5:**

- Informar os valores exatos de S/L e T/P da posição 1258886221.
- Decidir a proteção: um stop de compra acima de 46.463,94, ou nenhum.
- Decidir sobre as ordens 1258886408 (venda limite 46.650,56) e 1258886441 (compra limite 46.133,64, volume 0,2).
- Informar o histórico de negócios que explica a variação de saldo.

Não cancelei nem alterei nenhuma ordem. O Cleber disse "não, não cancela nada" e eu não tenho ferramenta de ordem do broker.

---

## 5. Estado do motor após reinício

O Cleber reiniciou a LLM pelo painel (confirmado por ele; verifiquei os logs).

- Ciclos rodando (ciclo 13 em 04:10–04:12 UTC).
- Só o BTCUSD tem cotação real: bid 46.408,25 / ask 46.421,7, regime ALTA, `modoConta: REAL`.
- As altcoins voltam preço nulo ("INDISPONÍVEL"), com endpoint lento ou limitado por taxa.
- Nenhuma linha nova em `ai_trades` nas últimas duas horas.
- O motor ainda lista ADAUSD (manual, origem desconhecida) e TRXUSD (com cara de demo, `broker_position_id` nulo) como abertas.
- `tradeAllowed=false` no snapshot da conta.

---

## 6. Feed de altcoins e origem do ADAUSD

Achados da auditoria (`SESSAO_2026-12-19_AUDITORIA_FEED_ADAUSD_E_ORIGEM_DAS_ORDENS.md`):

- ADAUSD: bid travado em 0,1311 por 47 leituras; spread de 4,8%.
- Desvios de feed de altcoins de ±2 a 4% (ATM, AVAX, ADA).
- NAS100: preço registrado como 1 (registro ruim).
- A boleta manual não verifica feed travado nem limite de spread.
- A ordem ADAUSD SHORT veio de um POST do Chrome no macOS com o token da conta, não do motor.

Não corrigido nesta conversa.

---

## 7. Chave MetaAPI e segurança

A chave MetaAPI foi salva no servidor, com status mascarado (`/metaapi-token/status`). Risco anotado: as rotas `/save-metaapi-token` e `/clear-metaapi-token` aceitam apenas a chave anônima. Quem tiver a chave anônima pode substituir ou apagar o token global. Não tratado.

---

## 8. Pedido desta última mensagem

O Cleber pediu:

1. Desarmar qualquer monitoramento que eu estivesse fazendo.
2. Salvar toda a conversa em um `.md`.

**Feito neste turno:**

- Verificado com `CronList`: nenhum job agendado. Não havia monitor armado por mim nesta sessão.
- Verificado que o nome do arquivo estava livre. O arquivo criado foi este: `llm-active-brain/CONVERSA_2026-12-20_HEAD_FIBONACCI_E_CONTA_REAL_SEM_PROTECAO.md`.

**Observação:** existe no claude-mem um item de trabalho "Ligar IA na conta real US$50 (Infinox)", com estado "em andamento, aguardando confirmação do Cleber sobre risco, limites e reinício do motor". É um registro de tarefa, não um monitoramento. Não alterei.

---

## 9. Pendências consolidadas

- [ ] Cleber: informar S/L e T/P da posição 1258886221 e decidir a proteção.
- [ ] Cleber: decidir sobre as ordens 1258886408 e 1258886441 (só ele pode agir no MT5).
- [ ] Cleber: informar o histórico de negócios que explica a variação de saldo (19,31 → 16,12 → 16,47).
- [ ] Cleber: confirmar a origem da posição (app, mobile ou outra).
- [ ] Aplicar a configuração demo na conta real (backup do `.env`, diferenças da seção 2), com autorização.
- [ ] Desligar as travas exclusivas do real durante o treino (SAFE MODE no frontend, limites do servidor), com autorização.
- [ ] Definir o Setup vigente (11 ativos e capital 21, ou 7 ativos e capital 50).
- [ ] Reinício do motor apenas pelo painel e com autorização.
- [ ] Regra do head de Fibonacci: definir os parâmetros abertos (seção 3) antes de ativar.
- [ ] Commit e deploy do relay (`29044af8a`), para que ordens pendentes sejam publicadas. Sem commit feito nesta conversa.
- [ ] Feed de altcoins travado (ADAUSD) e checagem de spread na boleta manual.
- [ ] Rota `/save-metaapi-token` aceitando apenas a chave anônima.
- [ ] Registro NAS100 com preço 1.
- [ ] Reconciliar as linhas OPEN `ADAUSD` e `TRXUSD` em `ai_trades` (sem vínculo com a corretora).
