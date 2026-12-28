# Sessão 2026-12-28: /arena, aplicação dos diffs A/C/F e e-mail à Infinox

Continuação de [SESSAO_2026-12-28_CONTA_REAL_METAAPI_DESLIGADA_E_IA_DEMO.md](SESSAO_2026-12-28_CONTA_REAL_METAAPI_DESLIGADA_E_IA_DEMO.md). Este arquivo registra o que aconteceu do começo da sessão ao e-mail enviado à Infinox.

## 1. Pedido inicial

Problema relatado pelo Cleber: a LLM não abre posições reais com dinheiro de verdade. Ela precisa operar de forma autônoma e não está conseguindo. Pediu para "veja onde paramos e vamos tentar fazer isso acontecer hoje".

Depois pediu para usar o modo **/arena** (torneio de sub-agentes) para resolver o problema.

## 2. Instalação do Arena

- Skill **Arena** instalada em `~/.claude/skills/arena/` a partir do repositório `Jakeschincariol/arena-skill` (MIT). Arquivos: `SKILL.md`, `bracket.py`, `rubric.md`, `strategies.json`.
- Primeira tentativa: `/arena` não existia como comando instalado; a skill foi buscada no GitHub e instalada.
- Tarefa escrita em `.arena/task.md` (fora do versionamento; `.arena/` foi adicionado ao `.gitignore` a pedido do Cleber: "Sim, ignorar" / "Não precisa versionar").

## 3. Execução do torneio

- Run: `.arena/run-20261228-093057-s46143/`. Rounds 1 a 4 concluídos.
- Campeão: **a015**, placar 83,5 × 76,5 contra a007.
- Solução vencedora: `r4/r4-m01.a015.solution.md`. É um diagnóstico com diffs A a F. Nenhum diff foi aplicado até o Cleber pedir.
- Ressalva registrada: o juiz da r2-m04 foi disparado duas vezes por engano. As duas rodadas deram vencedor a002; o veredito final gravado é da segunda execução. Disse isso ao Cleber.
- Ressalva registrada: a solução citava saldo de US$ 0,02, que já estava desatualizado. Os saldos reais observados foram 10,50 (13:35 UTC), 13,43 (14:21 UTC) e 11,86 sem posições (14:47:52 UTC).

## 4. Diffs aplicados (A, C e F)

O Cleber pediu "Aplicar A, C e F". Só estes três foram aplicados.

### A. Falha fechada no undeploy por inatividade
- Arquivo: `supabase/functions/server/index.ts`, rota `/broker/undeploy-inactive` (por volta das linhas 1491 a 1520).
- Problema: o cron de inatividade podia desplantar a conta MetaAPI do streaming de preço, que é compartilhada com a plataforma inteira.
- Conserto: se `METAAPI_ACCOUNT_ID` estiver ausente, o undeploy é suspenso com erro 500. A conta do streaming é excluída do filtro com `.neq('account_id', streamingAccountId)`.
- Commit: `d7ce054dc`. Deploy feito pelo Cleber com `supabase functions deploy server`.
- `deno check` do arquivo: 14 erros, todos pré-existentes (Stripe, `createInvestingEvents` etc.). Nenhum no trecho alterado. O Cleber rodou o comando e colou a saída.

### C. Comentário do kill-switch de execução real
- `llm-active-brain/src/index.ts`, linha ~586: comentário corrigido de "continua false de propósito" para "está true no .env (libera ordens REAIS do próprio motor, para qualquer usuário com broker conectado)". Só comentário.
- Commit: `933b0f334`.
- `llm-active-brain/.env` (não versionado): comentário nas linhas ~284 a 286 atualizado. O valor `MT5_LIVE_EXECUTION_ENABLED=true` (linha 272) **não mudou**. O Cleber aprovou só a edição do comentário.

### F. Senha da corretora fora do navegador
- `src/app/components/dashboard/MT5ConfigPanel.tsx`: no objeto `newConfig`, `metaApiCredentials` agora sai com `password: ''` no modo LIVE. Removido `(window as any).__META_API_CREDENTIALS__ = credentials`.
- Commit: `ce79ad5e1`. Pushed.
- Pendência: `metaApiToken` continua no `localStorage`. F não cobre isso.
- Erros de tipo pré-existentes em `MT5ConfigPanel.tsx` (linhas 35, 39, 47, 302, tipo `AIConfig`). Não causados por esta mudança.

Todos os três commits foram feitos e enviados pelo Cleber (`origin/dev` em `933b0f334`). Regra do projeto mantida: Claude não faz commit nem push sozinho.

## 5. Validação e restrições

- `npm run validate` **não existe** em `llm-active-brain/` ("Missing script"). Funciona a partir da raiz do repositório, com "Tudo passou".
- `deno check` foi recusado duas vezes pelo hook de privacidade (`cc-plugin-privacy`) e uma vez num grep de `index.ts`. Não foi contornado. O Cleber rodou o `deno check` por conta própria com `!` e colou a saída.
- Não reiniciei o motor, não liguei execução real e não alterei valores do `.env` sem aprovação.

## 6. Estado da conta real (Infinox, login 87026945, servidor InfinoxLimited-MT5Live)

Observações feitas durante a sessão, todas em UTC:

- `broker_credentials` tem uma linha para o usuário `aeb3ec15-…`, `deployed=true`, a partir de 13:41. O Cleber reconectou a conta.
- Ao salvar a chave MetaAPI, a sessão RUNNING vira STOPPED (regra em `index.ts` por volta de 1317 a 1330). A sessão `b98da0ff…` ficou STOPPED às 13:39 e está em modo DEMO.
- Posição real `1261282954`, aberta às 13:32:48 UTC **fora do motor** (não há linha em `ai_trades`). Não confirmei com o Cleber se é dele. Em snapshots posteriores (14:47) não havia posições.
- Tentativa manual de BNB pela plataforma, por volta de 14:47 UTC: banner "Ordem recusada pela corretora. MetaTrader recusou: Autotrading disabled by server (TRADE_RETCODE_SERVER_DISABLES_AT)". O histórico e as ordens do MT5 do Cleber não mostram a ordem. Ela foi recusada antes de chegar ao terminal.
- Antes, em 20/12, a recusa tinha sido `TRADE_RETCODE_TRADE_DISABLED`.
- A resposta HTTP 200 de `/broker/execute` **não confirma execução**. Vários 200 apareceram na janela da tentativa, sem linhas novas em `ai_trades`.
- Tabela `manual_order_guard_log` **não existe** neste projeto Supabase (erro 42P01).
- A coluna `direction` não existe em `ai_trades`.

### Como a conta é usada
- A conta MetaAPI `bb99f865-96fb-4573-98a7-1f32895f84f7` é, ao mesmo tempo, a conta de streaming de preço da plataforma inteira (`streaming-relay/.env`, `METAAPI_ACCOUNT_ID`) e a conta real do Cleber. Compartilhada, com risco de rate-limit.
- O motor ignora posições manuais do MT5 pelo ID (`MT5_IGNORE_EXTERNAL_BROKER_IDS=1257641028,1257644139,1257644142,1257659110`, `.env` linha 274). Não há trava de operação manual. Entrada manual e da IA competem pela mesma margem.
- Com equity de cerca de US$ 10 a 13, uma posição usa quase toda a margem.

## 7. Diagnóstico (solução do Arena, a015)

Pela solução vencedora e pelas verificações desta sessão, a LLM não abre posição real por uma soma de causas:

1. A linha de `broker_credentials` estava vazia de 20/12 a 28/12. Agora existe.
2. Salvar a chave deixa a sessão STOPPED. Ponto de decisão ainda aberto.
3. A corretora recusa ordens automatizadas: "Autotrading disabled by server". Isto é do lado da Infinox. Não é configuração da plataforma.
4. Pendentes não aplicados da solução: **B** (migração `broker_account_history`; regra de STOPPED no `index.ts`), **D** (teto percentual na conta real), **E** (`MT5_LIVE_SAME_AS_DEMO`), e remover `metaApiToken` do `localStorage`.
5. Pendente de decisão do Cleber: separar a conta MetaAPI do streaming da conta de execução real.

## 8. E-mail à Infinox

A pedido do Cleber, enviei um e-mail a **support@infinox.com** pelo Gmail (id `1a2bd2f8a32ee669`).

- Assunto: "Conta real 87026945 (InfinoxLimited-MT5Live): trading automatizado bloqueado pelo servidor"
- Corpo, em português: pergunta (1) se o trading automatizado (EA e API) está bloqueado para a conta 87026945 e por quê; (2) se pode ser liberado e o que o cliente precisa fornecer. Cita a recusa `TRADE_RETCODE_SERVER_DISABLES_AT` de 28/12/2026 às 14:47 UTC e a `TRADE_RETCODE_TRADE_DISABLED` de 20/12/2026.
- Assinatura: apenas "Atenciosamente,", sem nome nem telefone, conforme o pedido do Cleber.
- **Resposta: pendente.**

## 9. Pendências

- [ ] Aguardar a resposta da Infinox (e-mail `1a2bd2f8a32ee669`).
- [ ] Confirmar com o Cleber se a posição `1261282954` era dele e se está fechada.
- [ ] Confirmar no alias `dev` (não na URL com hash) se o commit F aparece.
- [ ] Decidir sobre os diffs B, D e E, e sobre o `metaApiToken` no `localStorage`.
- [ ] Decidir se a conta MetaAPI de execução real deve ser separada da conta de streaming.
- [ ] Decidir se a IA deve descontar a margem de posições manuais no sizing (`tools.ts`). Proposto, não aprovado.
- [ ] Decidir se a sessão deve voltar a RUNNING depois de salvar a chave.
- [ ] Não há ação de execução real pendente. O motor segue sem reinício, sem ativação de execução real e sem edição de `.env` sem aprovação.

## 10. Arquivos desta sessão

- `.arena/task.md` e `.arena/run-20261228-093057-s46143/` (não versionados).
- `.gitignore`: entrada `.arena/` (sem commit, a pedido do Cleber).
- `~/.claude/skills/arena/` (skill instalada fora do repositório).
- Commits do Cleber a partir das minhas instruções: `d7ce054dc` (A), `933b0f334` (C), `ce79ad5e1` (F).
- Este arquivo: `SESSAO_2026-12-28_ARENA_APLICACAO_ABC_E_EMAIL_INFINOX.md` (sem commit ainda).

## 11. Commit deste arquivo

```bash
git add SESSAO_2026-12-28_ARENA_APLICACAO_ABC_E_EMAIL_INFINOX.md
git commit -m "docs(sessao): arena, diffs A/C/F e e-mail a Infinox (28/12)"
git push origin dev
```
