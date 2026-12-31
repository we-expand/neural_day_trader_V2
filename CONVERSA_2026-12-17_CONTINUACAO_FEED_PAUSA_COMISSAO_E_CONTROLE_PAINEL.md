# Conversa 2026-12-17 (continuação) — feed parado, pausa da comissão, controle só pelo painel

Continuação de [CONVERSA_2026-12-17_CONTA_REAL_50_LATENCIA_FEED_E_US2000.md](CONVERSA_2026-12-17_CONTA_REAL_50_LATENCIA_FEED_E_US2000.md). Leia os dois para ter o contexto completo.

Horários em UTC, salvo onde marcado (Brasília = UTC-3).

## Como retomar numa nova sessão

1. Leia este arquivo e o anterior.
2. Regras que o Cleber estabeleceu (não negociar):
   - **Controle do motor e da IA só pelo painel, no modo usuário.** Nada de parar processo, reiniciar (`./restart.sh`), trocar flag do `.env` ou qualquer comando de runtime por shell. Leituras (logs, status, processos) e edição de código no working tree são permitidas.
   - **Nunca commit/push sozinho.** Entregar o código pronto e o comando de commit.
   - **Nada de troca para LIVE sem confirmação explícita** e sem o feed estar estável.
   - Responder sempre em português do Brasil.
3. O primeiro bloqueio é o feed (seção 2). Não há como julgar a IA, nem o tamanho para US$ 49, com preço travado.
4. Há uma checagem de feed agendada nesta sessão (a cada 2 min). Ela não existe numa sessão nova; recrie se quiser.

## 1. Estado do momento

- **Conta MetaTrader (Infinox, LIVE):** saldo de US$ 49,88 livre, sem posições abertas. O Cleber fechou manualmente o US2000 que estava aberto.
- **MetaAPI (provisionamento, lido às ~18:45):** conta `DEPLOYED` e `CONNECTED` na `london`. Réplica `backup-new-york` também `CONNECTED`. A tela do MetaAPI confirmou o mesmo (print do Cleber).
- **Motor da IA:** o Cleber desligou a IA pelo painel. Depois, pediu que eu parasse o processo; parei às ~18:47 (PIDs 54411 e 54410; o `npm` pai 54391 saiu). Não há watchdog religando.
- **Flag `MT5_LIVE_EXECUTION_ENABLED=true` continua no `.env`.** Qualquer restart do motor sobe com execução real ligada. Antes de religar pelo painel, decidir se a flag fica `true` ou `false`.
- **Modo da sessão no painel:** o badge DEMO/REAL foi removido, mas a sessão no banco mostrava DEMO enquanto o motor estava com `LIVE` e saldo real. Inconsistência a confirmar no Supabase, não resolvida.

## 2. Feed — o bloqueio principal

**Sintoma:** o canal `turbo-main-channel` (Supabase) não recebe `price-update` há horas. Probes de 120 s às 18:34 e 18:45, e de 30 s às 18:51 — todos com zero eventos, nem BTC nem demais ativos.

**O que é o feed:** o relay (`streaming-relay/`, processo PID 14083, dist/index.js, vivo desde 01:32 local = 04:32 UTC) assina a MetaAPI e a Binance e publica no canal Supabase. O gráfico e o Dashboard leem desse canal. O motor pede cotação por REST (`/mt5-prices`), que é outro caminho.

**Evidências:**

- `streaming-relay/relay.log`: última linha em **11:16 UTC**, mas o processo segue vivo. Pode estar travado, sem escrever log.
- Log do relay (até 11:16 UTC):
  - `Failed to subscribe TimeoutError` para a conta `bb99f865-…` nas duas regiões.
  - `Binance sem mensagem há 15s — derrubando socket` em loop.
  - `❌ 10 min sem nenhum tick da MetaAPI — saindo pro launchd religar.`
- Log do motor: `NAS100`, `GER40` e `SOLUSD` devolvem o **mesmo preço** várias vezes seguidas (feed travado). O stop-watchdog fechou um GER40 LONG (posição simulada) em 25254,01, perto do SL 25255,92, usando cotação possivelmente antiga.
- **Binance direto do Mac** (teste em 25 s, `scratchpad/binance_direct.cjs`): conectou em 0,89 s, 4.199 mensagens, maior intervalo 0,3 s. **A conexão do Mac com a Binance está boa.** O problema da Binance está dentro do relay.
- **MetaAPI, provisionamento:** conta conectada (ver seção 1). Mas o relay toma timeout ao **assinar** os símbolos. Assinatura falhando com conta conectada aponta para o caminho relay→MetaAPI, não para a corretora.

**Conclusão até aqui (não confirmada):** o problema está no relay, entre a assinatura da MetaAPI e a publicação no Supabase. Não há evidência de falha da MetaTrader nem da Binance do lado externo.

**Próximos passos (ainda não feitos):**

1. Testar a assinatura da MetaAPI **fora do relay**, com um script curto que assina um símbolo e espera um tick (a conta é compartilhada; um teste só, não em paralelo).
2. Checar no código do relay (`streaming-relay/src/index.ts`) por que a publicação no canal não acontece mesmo com a assinatura tendo timeout.
3. Checar se o processo 14083 está travado (sem escrever log há horas).
4. **Reiniciar o relay só com OK do Cleber**, e a reinicialização do motor pelo painel.

## 3. Comissão da plataforma — pausada no código

- Pergunta do Cleber: dá para mandar a comissão direto para conta bancária? Resposta: **não hoje**. O ledger só registra valores a cobrar (ACCRUED). Não existe mecanismo de cobrança (gateway de pagamento, Pix ou transferência). A plataforma não recebe nada da Infinox. Precisa de provedor de pagamento e validação jurídica/contábil.
- Pix gratuito direto para conta: não é possível pelo assistente; é ação do banco, feita pelo Cleber. Não ligaria a comissão ao ledger de qualquer forma.
- **Decisão do Cleber:** pausar a comissão da plataforma até o lançamento público.
- **Implementado (uncommitted):** `llm-active-brain/src/platformCommissionLedger.ts`, em `recordPlatformCommission`, retorno antecipado sem a flag `PLATFORM_COMMISSION_ACCRUAL_ENABLED=true`. Sem a flag, nenhum lançamento novo. Passa a valer no próximo restart do motor (que o Cleber faz pelo painel).
- **Em aberto:** a linha do trade (`commission` / `net_pnl`) continua descontando `commissionUsd` em `neuralBridge.ts`. Não verifiquei de onde esse valor vem nem se é comissão da plataforma. Confirmar antes de dizer que a pausa é completa.
- Checagem de tipos do `llm-active-brain`: 20 erros, os mesmos de antes, nenhum em `platformCommissionLedger.ts`.

## 4. Painel — badge DEMO removido (uncommitted)

- `src/app/components/ai/SessionModeSwitch.tsx`: removido o `<span>` com DEMO/REAL ao lado de "Modo da sessão". Rótulo e botões (Operar com dinheiro real / Voltar para DEMO) continuam.
- Não há erro de tipo no arquivo editado. Contagem total do frontend: 556 erros; sem linha de base desta sessão para comparar.
- **Pendente:** o selo DEMO no canto superior (`src/app/components/layout/Header.tsx`, `sessionMode`) continua. Só remover se o Cleber pedir.

## 5. Memória salva

- `feedback_controle_motor_so_pelo_painel.md` (índice em `MEMORY.md`): ligar/desligar/modo/restart é pelo painel, nunca por shell.

## 6. Pendências em aberto (nenhuma decidida além do que está acima)

- **Feed** (seção 2): diagnóstico incompleto; correção depende de testes e possivelmente de restart do relay com OK.
- **Modo da IA:** deixar em DEMO até o feed estar estável, ou operar em LIVE com o feed instável? O Cleber não decidiu; recomendação do assistente foi DEMO. Decisão tomada pelo painel.
- **Solana (SOLUSD) e GER40:** o Cleber disse que, se não der para operar os dois, deixa de lado. Enquanto o feed estiver instável, ficam fora. Ajuste de cesta pelo Setup/painel; não consegui ler/alterar a cesta por SQL nesta sessão (ferramenta Supabase não conectou).
- **Tamanho para US$ 49:** o Cleber configurou a IA para US$ 49. Não verifiquei se o lote mínimo e o risco por trade cabem nesse montante (contexto anterior: lote cap de 0,02 e teto de risco por trade). Conferir antes de LIVE.
- **Flag `MT5_LIVE_EXECUTION_ENABLED=true`** no `.env` (ver seção 1).
- **Badge DEMO no Header** (seção 4).
- **Commits pendentes:** `platformCommissionLedger.ts` e `SessionModeSwitch.tsx`. Só commitar se o Cleber pedir.
- **Monitoramento de feed a cada 2 min** (agendado nesta sessão): primeira leitura às 18:51 UTC, sem dados.
