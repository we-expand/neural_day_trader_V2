# Sessão 2026-12-02: checklist antes do modo real e telas seguindo a conta real

Resumo da conversa, não é transcrição. Continua a [SESSAO_2026-12-02_PREPARACAO_LIVE_50_USD.md](SESSAO_2026-12-02_PREPARACAO_LIVE_50_USD.md).
Mudou o código do frontend (5 arquivos). O motor **não** foi reiniciado e nada do `.env` mudou nesta sessão.

## Pedidos do Cleber, em ordem
1. Antes de ligar o dinheiro real, fazer um checklist. Ao conectar a conta real, **tudo** (desktop, dashboard, carteira) tem que virar real sozinho, saindo do demo automaticamente.
2. Avisou que depositou **US$ 53** de dinheiro real.
3. Trocou o token da MetaAPI.
4. Colou a saída do terminal (secret do Supabase + commit que falhou).
5. Pediu a correção dos 4 pontos de tela.
6. Disse que já tinha cuidado do token. Depois, que não conectava ao MetaTrader (print da tela "Configuração MT5").
7. Pediu para salvar a sessão neste `.md`.

## Auditoria: o que já mudava sozinho para real (confirmado no código)
- `isLiveConnected` (`TradingContext.tsx`) consulta `broker_credentials` a cada 10s. É a mesma fonte do motor.
- Header, AI Trader, boleta (`OrderTicket.tsx`, `executionMode` derivado de `isLiveConnected`) e Gráfico já mostravam LIVE.
- Posições abertas, saldo e equity vêm do MT5 (push do relay em `live_account_state` + polling REST de 3s). Posição simulada não entra com conta real conectada (fix de 11/09).
- Motor: `MT5_LIVE_EXECUTION_ENABLED=true`, `MT5_HARD_RISK_USD=2.5`, `MT5_MAX_RISK_PCT_PER_TRADE=0.0185`, `MT5_TARGET_REWARD_USD=1.85`, `MT5_HEAVY_MULTIPLIER=1.0`, `MT5_LIVE_ABSOLUTE_LOSS_LIMIT_PCT=10`.
- O processo do motor rodava desde 09:39, **antes** dessas mudanças do `.env`. Nada de real está valendo até o `./restart.sh`.

## Auditoria: o que NÃO mudava (os 4 pontos, agora corrigidos)
1. `Funds.tsx` (Carteira) decidia pelo campo legado `config.executionMode`, que nada mais seta para `'LIVE'`. Ficava sempre em demo.
2. `MarketScoreBoard.tsx`, `DepositModal.tsx` e `MT5ConfigPanel.tsx`: mesmo campo legado.
3. Histórico de trades fechados e Performance: o filtro `is_live_execution` só valia para posições abertas. Trades do demo apareciam junto com os reais.
4. Curva de patrimônio: era restaurada dos snapshots da sessão demo e depois recebia o equity real. Mostraria um tombo falso de ~US$ 100 para ~US$ 53.

## Correções aplicadas
- **4 componentes:** `const executionMode = isLiveConnected ? 'LIVE' : 'DEMO'` no lugar de `config.executionMode`.
- **`Funds.tsx`:** em LIVE, o saldo da carteira interna (KV, `/server/wallet`) não sobrescreve mais o saldo real do MT5. As transações continuam vindo de lá.
- **`useApexLogic.ts`:**
  - Hidratação ao abrir a página: histórico fechado filtrado por `!isBrokerConnectedNow || is_live_execution === true`.
  - `reconcile()`: fechamentos em tempo real com o mesmo filtro (`isLiveConnected`).
  - Curva: os snapshots da sessão demo não são restaurados quando há corretora conectada.
  - Transição demo→real com a página aberta (cache `brokerConnectedCacheRef`): limpa a curva e o histórico. O histórico real completo volta no próximo F5.
- `tsc --noEmit`: 572 erros antes e 556 depois, nenhum novo nos arquivos tocados. Os restantes já existiam (`AIConfig.metaApiCredentials`/`initialBalance` etc.).
- **Não testado na tela**: o dev local exige login.

Commit entregue ao Cleber (exclui o `ChartView.tsx`, que tinha mudanças de outra sessão):
```bash
git add src/app/components/Funds.tsx src/app/components/dashboard/MT5ConfigPanel.tsx src/app/components/dashboard/MarketScoreBoard.tsx src/app/components/wallet/DepositModal.tsx src/app/hooks/useApexLogic.ts && git commit -m "fix(live): carteira, dashboard, histórico e curva seguem a conta real conectada, sem misturar demo" && git push origin dev
```

## Números com US$ 53 (config atual, sem mudança)
- Alvo por entrada: 1,85 × 0,53 × 2,7 ≈ **US$ 2,65**.
- Risco por entrada: o percentual daria US$ 2,65, mas o teto `MT5_HARD_RISK_USD` corta para **US$ 2,50**. No BTCUSD, o lote mínimo pode passar disso.
- Trava de perda do real (10%): **US$ 5,30**, ou seja, 2 stops seguidos. O motor para até o restart.

## Token da MetaAPI
- O token novo vale em 3 lugares: secret `METAAPI_TOKEN` do Supabase, `streaming-relay/.env` (e reiniciar o relay via `launchctl kickstart`) e a conexão na tela AI Trader (`broker_credentials`). O motor não usa o token direto, passa pelo backend.
- **Erro achado:** o `supabase secrets set` rodou no projeto **errado** (`evdyqlrssgsktctjruuq`). O certo é `wyvdsxtcmizettljxtbg`, então é preciso usar `--project-ref wyvdsxtcmizettljxtbg`. Também foi recomendado remover o secret do projeto errado.
- **O token foi colado inteiro na conversa** (dentro do comando). Recomendei gerar outro e revogar esse. O Cleber disse depois que "já cuidou do token". Não foi confirmado se o secret foi refeito no projeto certo.
- O commit do `.md` falhou porque o comando rodou dentro de `llm-active-brain/`, e o arquivo fica na raiz.

## "Não conecta ao MetaTrader"
Pelo print: o campo **Servidor MT5 estava vazio**, por isso o erro "Por favor, preencha todos os campos". O token, o login 87026945 e o Account ID `bb99f865…` estavam aceitos. Servidor indicado: `InfinoxLimited-MT5Live` (o mesmo da conexão real de 08/09). Não foi confirmado se a conexão funcionou depois disso.

## Pendente (Cleber), em ordem
1. Confirmar que o secret `METAAPI_TOKEN` está no projeto `wyvdsxtcmizettljxtbg` e que `streaming-relay/.env` foi atualizado.
2. Rodar o commit acima e esperar o deploy no alias `dev`.
3. Conectar a conta real com o servidor preenchido e dar F5.
4. Conferir se Header, AI Trader, Carteira, Dashboard e Performance mostram LIVE e ~US$ 53, sem trades do demo.
5. Só então rodar `cd llm-active-brain && ./restart.sh`. Na 1ª entrada, conferir `live_execution:true` e risco ≤ ~US$ 2,50 (`[SIZING DEBUG]`).

## Ressalvas
- Tamanho não cria vantagem: o motor segue sem edge comprovado (CLAUDE.md, "Cérebro de decisão").
- Outra sessão mexeu no `ChartView.tsx` em paralelo na mesma pasta. Não incluir esse arquivo neste commit sem revisar.
