# Sessão 2026-11-03 — GitHub para o Bruno (CTO) + limite de perda diária desligado

## Parte 1 — Código no GitHub para o Bruno

**Pedido:** o Cleber precisava dar acesso ao código ao novo CTO, Bruno, via GitHub. Dúvida: "rodar o projeto no GitHub" ou só hospedar o código?

**Resposta:** só hospedar. O código já está no GitHub (`origin` = `we-expand/neural_day_trader_V2`). O app roda na Vercel (deploy por push na `dev`), as Edge Functions no Supabase (`supabase functions deploy`), e `llm-active-brain/` e `streaming-relay/` rodam na máquina do Cleber.

**Achado crítico:** o repo `origin` é **público** e o histórico tem segredos vazados. Tornar privado não desfaz o vazamento; é preciso **rotacionar as chaves**.

**Feito no disco (sem commit):**
- `.gitignore`: acrescentou `.env.figma`, `.env`, `streaming-relay/.metaapi/`, `llm-active-brain/reports/`.
- `git rm --cached` (arquivos continuam no disco): `.env.figma` e os dois `.bin` de `streaming-relay/.metaapi/`.
- `ONBOARDING_BRUNO.md` (novo, na raiz): arquitetura, branches, como rodar o frontend, variáveis de ambiente (valores pedidos ao Cleber, nunca pelo repo), regras do projeto e ordem de leitura.
- Nota: `llm-active-brain/reports/daily.log` já era rastreado; se o Cleber quiser desrastrear, precisa de `git rm --cached`.

**Comandos entregues ao Cleber (não rodados por mim):**
```bash
git add .gitignore ONBOARDING_BRUNO.md
git commit -m "chore: ignora segredos/estado local e adiciona guia de onboarding

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
git push origin dev
```

**Pendente, só o Cleber pode fazer:**
1. Tornar o repo privado (Settings → Danger Zone → Change visibility).
2. Rotacionar chaves vazadas: Supabase service role, MetaAPI, Google Cloud.
3. Conferir a visibilidade do remote `old-neural-day-trader`.
4. Convidar o Bruno (Settings → Collaborators) e passar os `.env` por gerenciador de senhas.
5. Opcional: proteger `main` com pull request. Limpar o histórico com `git filter-repo` é opcional; a rotação já resolve o risco.

## Parte 2 — "A IA está me bloqueando de operar" (03/11, ~10h BRT)

**Causa:** limite de perda diária do Setup (`dailyLossLimit` = 25%). O log do motor mostrava `Limite de perda diaria do Setup (25.0%) ja atingido hoje (prejuizo real: 36.42%). Nenhuma nova posicao ate 00:00 no fuso de Brasilia.` Posições já abertas não são afetadas.

**De onde veio a perda:** um único trade, BTCUSD SHORT (sessão `fff0d9b1-7119-4ba4-8ee8-cdac62d6e5cd`), aberto 02/11 às 21:02 BRT e fechado no stop (SL) 03/11 às 09:22 BRT, **−US$131,28**.

**Detalhe de método:** `getTodayRealizedPnl` (`llm-active-brain/src/neuralBridge.ts:898`) soma `net_pnl` por `exit_time` do dia (fuso de Brasília), não por entrada. Trade aberto na véspera e stopado de manhã conta no dia seguinte.

**Dado não conciliado:** o Cleber falou em 6 entradas hoje; na sessão do motor só há 1 trade fechado hoje. As outras 5 não estão nessa sessão (podem ser manuais ou de outra sessão). Não investigado.

## Parte 3 — Limite de perda diária DESLIGADO (pedido do Cleber)

**Decisão do Cleber:** manter desligado enquanto estão treinando a IA; só ativar quando o sistema estiver funcionando para o público.

**Feito:** `UPDATE ai_user_config` no Supabase, `config.dailyLossLimit` 25 → **0** (user `aeb3ec15-f660-4775-856b-2a04b20f4592`). O motor lê `> 0` ou `null` (`neuralBridge.ts:493`) e `open_position` só aplica a trava quando há limite (`tools.ts:1466`). Sem restart: o motor relê a config a cada ~60s. Motor não foi reiniciado.

**Riscos e cuidados:**
- Qualquer aba do app com o valor antigo em memória regrava `aiConfig` inteiro e traz os 25% de volta (já ocorreu em 02/09). Fechar/recarregar todas as abas.
- Outras travas seguem ativas: confiança mínima 70%, R:R mínimo, Mesa, aborto automático (3 perdas = pausa de 60 min), teto de risco por trade (10%).
- Com `riskPerTrade` em 10% e sem o limite do dia, uma sequência ruim só é contida pela pausa das 3 perdas.

**Para religar (ao abrir ao público):** voltar `dailyLossLimit` para 25 no Setup do AI Trader.

## Contexto do motor (monitoramento noturno 02→03/11)

- Ciclos 472→716; entradas barradas por gating; BNBUSD SHORT persistindo perto do stop; vários BTCUSD SHORT fechados por take-profit mecânico.
- Feed MetaAPI degradou ~20:40–00:30 (401 no relay; 137 lacunas de proteção mecânica) e se normalizou; cadência de checagem foi acelerada para 20 min e depois restaurada.
