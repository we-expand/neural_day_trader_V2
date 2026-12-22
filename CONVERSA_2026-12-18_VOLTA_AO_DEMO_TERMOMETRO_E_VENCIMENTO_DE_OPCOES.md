# Conversa 2026-12-18 (manhã) — volta ao DEMO, termômetro de risco e vencimento de opções

## Contexto
O Cleber saiu da conta real (Infinox, US$50) e religou a IA no modo DEMO pelo painel. Pediu para conferir se ela
subiu certo, se lê e raciocina com as notícias do dia ("está tendo bruxaria nos EUA hoje") e por que o painel
mostrava "Termômetro de Risco 100,38% / 5,00% — NEGOCIAÇÃO BLOQUEADA PELO GESTOR DE RISCO" com US$141,60 alocados.

## Conferência do motor (09:42 BRT, 12:42 UTC) — só leitura
- 1 processo do `llm-active-brain` (PID 20072, de 09:11 BRT), ciclo 2, cotações frescas (2-7 s), sem preço simulado.
- Sessão `9891addd-7c2e-470d-a954-784b4fa7c198`: `mode`/`execution_mode` = **DEMO**, `status` RUNNING, saldo inicial 100.
- **Nenhuma linha em `broker_credentials`** pro usuário → conta real desconectada. Com isso o motor não manda ordem
  real, mesmo com `MT5_LIVE_EXECUTION_ENABLED=true` no `.env` (a execução real exige corretora conectada).
- Sem posição aberta na sessão, sem trade nas últimas 4 h. Tentativas em SOLUSD/SPX500/XAGUSD barradas pelas travas
  (confiança abaixo do mínimo, rompimento sem candle fechado, 1 fator só em mercado lateral). Decidiu ficar fora.
- Pendências antigas que seguem: US30 fora de `MT5_ASSET_BASKET`; BTCUSD SHORT de 16/12 ainda OPEN no banco.

## Notícias
- O motor lê manchetes reais (RSS/agregador) e as injeta em todo ciclo: 26 ao ligar (12:09 UTC), +15 às 12:11,
  +1 às 12:22 (gravado em `ai_brain_activity_log`, tipo news). Mas o raciocínio do dia não citou nenhuma manchete.
- Hoje (18/12/2026, terceira sexta de dezembro) é **vencimento trimestral nos EUA** ("quadruple witching" +
  rebalanceamento do S&P no fechamento). Não aparece em manchete nem na agenda econômica, e o código não tinha
  nada sobre isso — por isso ela registrou "sem eventos de alto impacto".

## Mudanças feitas
1. **Termômetro de risco (frontend)** — `src/app/hooks/useApexLogic.ts`, loop de P&L: sem posição aberta o loop
   saía antes de recalcular o drawdown, que ficava congelado no último valor (provável origem dos 100,38%: saldo da
   conta real ~0 contra a âncora do DEMO na troca real→demo — não confirmado na tela). Agora, sem posição e sem
   corretora conectada, recalcula o drawdown a cada segundo com equity = saldo, mesma âncora do loop normal.
   Só tela: o motor calcula o limite diário sozinho (`tools.ts`, prejuízo realizado do dia) e não bloqueou nada.
2. **Briefing do motor** — `llm-active-brain/src/marketBriefing.ts`:
   - `optionsExpiryNotice()`: terceira sexta do mês (hora de NY) gera aviso; em mar/jun/set/dez é o trimestral, com
     cautela em SPX500/NAS100/US30/US2000, evitar 30 min da abertura (11:30 BRT) e a última hora (17-18h BRT),
     menos convicção em rompimento. Feriado na sexta não é tratado.
   - Linha nova após as manchetes: antes de decidir, dizer no `log_thought` quais manchetes mexem com cada ativo e
     em que direção; notícia sozinha não é gatilho.
   - Testado: 18/12/2026 → aviso trimestral; 11/12 → nada; 15/01/2027 → aviso mensal. `tsc` sem erro em `src/`.

## Velocidade do ciclo (pedido do Cleber: "quase inexistente")
Medido no log do llama-server (`/opt/homebrew/var/log/ollama.log`), M2 Pro 16 GB, `qwen35-trading-48k` (4,7B Q4):
- Leitura do texto: ~250-330 tokens/s. Escrita/raciocínio: ~10-15 tokens/s; cada passo escreve 200-2.800 tokens.
- Início de ciclo: relia ~27 mil tokens do zero (80-110 s). Motivo: o modelo é híbrido e só reaproveita texto a partir
  de um checkpoint, que o servidor salva ~512 tokens antes do fim de cada pedido; nenhum pedido terminava no fim do
  começo fixo (~24,4 mil tokens: instruções + METODO_OPERACIONAL.md + ferramentas), então não havia checkpoint útil.
- Meio do ciclo: quando o histórico passa do orçamento, cotações antigas são resumidas (texto reescrito) e o modelo relê
  dali em diante (6-13 mil tokens, 25-60 s por passo).
- O raciocínio escrito (thinking) é a maior parte restante: ~40-80 s por passo.
Feito: `warmStaticPrefix()` em `agent.ts` — antes do 1º passo de cada ciclo manda só o começo fixo com 1 token de
saída, criando o checkpoint. Esperado: início de ciclo de 80-110 s para ~10-15 s (a confirmar no log após reinício).
Desliga com `MT5_LLM_PREFIX_WARMUP=false`. Próximos: evitar reescrever o histórico no meio do ciclo; enxugar o começo
fixo (51 mil caracteres de instruções + 24 mil do método + 10 mil de ferramentas); arquitetura "código vigia, IA aprova".
- Warm-up: só `warmStaticPrefix()` (função nova) e a chamada dela antes do loop de iterações em `runAgentInner`.
  Ainda NÃO testado rodando (evitei mandar pedido ao modelo com a IA operando). `tsc` sem erro em `src/`.

## Opções discutidas para chegar perto de "instantâneo" (estimativas, não medidas)
| Caminho | Por passo | Ciclo inteiro | Observação |
|---|---|---|---|
| Hoje | 60-90 s | 10-20 min | — |
| Releitura evitada + texto enxuto | 10-20 s | 1-2 min | nenhuma regra muda |
| Modelo na nuvem (NVIDIA) | 3-8 s | 20-60 s | instável nas semanas passadas |
| Código vigia, IA só aprova | entrada < 1 s | IA roda em segundo plano | mudança de arquitetura; a IA deixa "armado" o que pode, o código executa na hora |
Ordem combinada com o Cleber: 1º releitura + texto enxuto (começado, ver acima); depois desenhar juntos o "código vigia, IA aprova".
Enxugar o texto fixo mexe no texto das regras: mostrar ao Cleber o que sai antes de cortar.

## Estado ao fim
- Commits entregues ao Cleber (nenhum rodado por mim):
  1. `git add src/app/hooks/useApexLogic.ts llm-active-brain/src/marketBriefing.ts && git commit ...` + `git push origin dev`
     (termômetro + aviso de vencimento + leitura obrigatória das notícias).
  2. `git add llm-active-brain/src/agent.ts CONVERSA_2026-12-18_...md && git commit ...` (warm-up do começo fixo).
- Cleber reiniciou a IA pelo painel às 09:47 BRT com o aviso de vencimento/notícias (mudança 1). O 1º passo desse
  ciclo levou 2 min 8 s, 81 s só relendo o texto (confirma o diagnóstico). Até 09:55 o ciclo só tinha listado posições,
  sem raciocínio escrito ainda.
- O warm-up (mudança 2) só vale depois de novo reinício pelo painel.

## Pendente
- Depois do próximo reinício: medir o 1º passo do ciclo no log do llama-server (esperado `cached` ~24 mil e 10-15 s de
  leitura) e conferir se o `log_thought` cita o vencimento de opções e as manchetes.
- Confirmar na tela (após push) que o termômetro volta a 0% com US$141,60 sem posição.
- Próximo passo de velocidade: evitar reescrever o histórico no meio do ciclo; proposta de texto enxuto para o Cleber aprovar.
- US30 fora da cesta do motor; BTCUSD SHORT de 16/12 órfão no banco.

## Como medir (script usado)
Recortar o fim de `/opt/homebrew/var/log/ollama.log` e, por pedido, ler: `task.n_tokens` (tamanho do texto),
1º `cached n_tokens` (quanto foi reaproveitado), último `prompt processing ... t =` (tempo relendo), último `n_gen`/`tg`
(tokens escritos e velocidade) e a linha `[GIN] ... chat/completions` (tempo total).
