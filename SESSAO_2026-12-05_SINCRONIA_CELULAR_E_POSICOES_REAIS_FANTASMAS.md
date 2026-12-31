# Sessão 2026-12-05 — Sincronia celular × desktop e posições reais "fantasmas" do MT5

## 1. Relato do Cleber
Print do celular (tela AI Trader, ~13:13): 1 posição aberta (BNBUSD VENDIDO 0,50 lote, entrada 418,51, +US$3,50), patrimônio US$110,08, termômetro de risco 0,00%/5,00%, rodapé BTC/ETH "$---". Ele achou que o celular não batia com o desktop.

## 2. O que foi conferido
- Banco (`ai_trades`, status OPEN), sessão DEMO `6dd86e32...` (LLM_ACTIVE_BRAIN_MT5, RUNNING):
  - BNBUSD SHORT @ 418,51 — DEMO (aberta pela IA 05/12 15:32 UTC).
  - BTCUSD LONG @ 59.265,01 — REAL (`is_live_execution=true`, ticket 1250840958, de 02/12).
  - BTCUSD LONG @ 59.255,90 — REAL (ticket 1250841004, de 02/12).
- `broker_credentials` vazio → plataforma em DEMO.
- Filtro de 02/12 (`useApexLogic.ts` ~1114): em DEMO a tela esconde posição real → celular estava correto mostrando só BNBUSD.
- Cleber confirmou: desktop também mostra só BNBUSD e todos os números iguais. **Celular e desktop estão sincronizados.** Nenhum código de tela mudou.
- Rodapé "$---" aparece igual nos dois → não é sincronia; é o ticker do rodapé (busca 1x no mount desde 11/09). Não investigado.

## 3. O problema real: posições reais "fantasmas"
Cleber: as 2 BTCUSD foram fechadas no MT5 provavelmente em 02/12 e seguiam OPEN no banco — a plataforma não está sincronizada com o MetaTrader.

**Fechadas no banco a pedido dele** (05/12): `status=CLOSED`, `exit_reason=MANUAL`, `exit_time=now()`, `exit_price`/`net_pnl` **nulos** (preço real desconhecido: corretora desconectada, sem histórico de deals — não fabricado), `corrected_at`, `original_values` (linha original) e `correction_reason` preenchidos. Se o Cleber passar preço/horário real do MT5, completar o registro.

## 4. Causa raiz
`liveReconcileTick` (`llm-active-brain/src/index.ts`) só consegue ler a corretora com conta conectada. Depois da desconexão de 02/12, a cada 15s `getLivePositions` falhava (sem credencial) → disparava o circuit breaker → nunca fechava nada. Posição real fechada no MT5 depois/junto da desconexão ficava OPEN para sempre.

## 5. Conserto (não testado ao vivo)
1. `supabase/functions/server/index.ts`, `DELETE /broker/credentials`: antes de apagar a credencial, lê as posições do MT5 e fecha no banco toda posição real OPEN do usuário que não existe mais lá (preço/PnL nulos, nota em `ai_reasoning`). Falha de leitura → não fecha nada (fail-closed) e a desconexão segue.
2. `llm-active-brain/src/index.ts`: na reconciliação, se o usuário não tem corretora conectada (`isUserBrokerConnected`), pula — não aciona mais o circuit breaker em loop. Ao reconectar, a reconciliação volta a fechar o que sumiu do MT5.
- Limite conhecido: posição que fecha no MT5 **durante** a desconexão só é detectada ao reconectar.
- `tsc --noEmit`: nenhum erro novo em `src/index.ts` (erros pré-existentes em outros arquivos). `deno check`: nenhum erro nas linhas alteradas.

## 6. Restart do motor
Motor reiniciado com autorização do Cleber; 1 instância (lançador + processo). Achado no boot:
`[tuning] falha ao ler perfil; mantendo o ultimo aplicado: Cannot set property mt5LotMultiplier of #<Object> which has only a getter` — conflito causado pela mudança de 1,75x no fim de semana (`config.ts`, getter). Perfil de ajuste não carrega; conteúdo do "último aplicado" não conferido. **Pendente**, Cleber não respondeu se quer correção.

## 7. Commit/deploy
Tentativas do Cleber falharam por estar com o terminal dentro de `llm-active-brain/` (caminhos são da raiz). Deploy deu 400 → nada publicado. Comandos corretos (na raiz `/Users/clebercouto/Projects/we-expand/Neural-Day-Trader`):
```bash
git add supabase/functions/server/index.ts llm-active-brain/src/index.ts && git commit -m "fix: conferir posições reais com o MT5 na desconexão e não travar o motor sem corretora conectada" && git push origin dev
supabase functions deploy server
```
O commit do 1,75x (`config.ts`) já estava em `fd6a51197`, pushado.

## Pendências
- Commit + push + `supabase functions deploy server` (rodar da raiz).
- Conflito `mt5LotMultiplier` getter × perfil de tuning.
- Rodapé BTC/ETH "$---".
- Opcional: completar preço/PnL real das 2 BTCUSD com dado do MT5.
