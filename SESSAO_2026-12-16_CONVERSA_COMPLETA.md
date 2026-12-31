# Sessão 2026-12-15/16 — registro completo da conversa

> Este arquivo é um registro detalhado do que foi pedido, investigado, decidido e feito nesta conversa, com números, arquivos, comandos e pendências. Não é a transcrição palavra por palavra das mensagens.

## 1. Pedido inicial: "por que a LLM está operando errado?"

**Pergunta do Cleber**: a LLM estava perdendo dinheiro desde o dia anterior.

**O que medi** (Supabase, `ai_trades`, horário de Brasília):

| Dia | Motor (`is_test_data=true`) | Manual (`is_test_data=false`) |
|---|---|---|
| 08/12 | −US$25,36 (8 SL, 3 ganhos) | — |
| 09/12 | −US$6,06 | — |
| 10/12 | −US$8,31 | +US$5,01 |
| 11/12 | −US$25,53 | −US$16,41 |
| 12/12 | **−US$96,75** (12 SL seguidos, nenhum ganho) | — |
| 15/12 | −US$29,22 (7 SL, 1 timeout, 11 TP) | **−US$32,16** (BTCUSD SHORT, "Ordem manual do usuário") |

- Não há trades fechados em 13 e 14/12 no banco.
- Alguns trades estavam com `exit_reason = TP`, mas o preço de saída não batia com o alvo (ex.: SOLUSD SHORT saiu a 55,34 com alvo em 54,81 e perdeu US$4,60). Ficou como problema de dado a verificar, não confirmado.

**Mudanças de configuração encontradas no `.env` atual** (comparado com `.env.bak-20261111-congelado`):
- `MT5_DEMO_NO_TRAPS=true`: ligado em 15/12 às 19:32. Desliga, no DEMO, os vetos de julgamento, incluindo o R:R mínimo (`RR_MINIMO`), a checagem de alvo colado em suporte e o piso de valor. **Eu liguei isso ontem sem confirmar o efeito. Foi erro meu.** O log mostrou 28 eventos `[DEMO-SEM-TRAVA]` (8 de `ALVO_COLADO_SUPORTE_RESISTENCIA`, 7 de `ROMPIMENTO_SEM_FECHAMENTO`, 6 de `RR_MINIMO`, entre outros).
- `MT5_DANCE_GATE=false` e `MT5_DANCE_SCAN=false`: trava da dança dos tempos desligada.
- `MT5_EXPANSION_LIVE=true` (no 11/11 estava `false`): o modo expansão de Fibonacci libera MACD e estocástico.
- `MT5_TARGET_AGENT_LIVE=true` (no 11/11 estava `false`).
- Outras diferenças: `DAILY_LOSS_LIMIT_DISABLED=true`, `HIGH_IMPACT_NEWS_GATE_ACTIVE=false`, `MT5_PREV_DAY_MID_GATE=false`, `MT5_EXIT_AT_FIRST_FIB=false`, `MT5_EXAUSTAO_CONTRA_1H=false`, `MT5_HARD_RISK_USD` removido, `MT5_RR_POUCOS` removido, data do trial alterada.

**Achado de código**: o motor reconhece as regras que o Cleber ensinou depois de novembro (MACD da 1H manda o lado, expansão de Fibonacci liberando estocástico e MACD, dança dos tempos, alvo dinâmico). Vários motivos de trades de 15/12 dizem literalmente "em expansão as travas normais estão liberadas".

## 2. "Eu pedi a configuração do dia 12 de novembro"

- Eu tinha rotulado a comparação como "11/11". O Cleber corrigiu: o pedido era 12/11.
- Pelo CLAUDE.md, o "motor voltou a 12/11" usa o código `9f9ce6b06` com o `.env.bak-20261111-congelado`. Esse arquivo já era a base certa da comparação, mas eu o rotulei errado.

**Restauração feita (sem commit, sem reinício no primeiro momento)**:
- Backup do estado atual:
  - `llm-active-brain/.env.bak-20261216-pre-volta-12-11` (cópia do `.env` de antes).
  - `llm-active-brain/backup-llmbrain-naocommitado-20261216.patch` (alterações não commitadas em `config.ts` e `tools.ts`).
- `.env` restaurado: idêntico ao `.env.bak-20261111-congelado`, verificado chave por chave.
- `llm-active-brain/src` restaurado para o estado do commit `9f9ce6b06` com `git restore --source`. Verificado: a diferença entre `src` e esse commit ficou vazia.
- Arquivos que existem no HEAD mas não em 9f9ce6b06 saíram do disco: `danceScanner.ts`, `timeframeDance.ts`, `dayRollover.ts`, `exaustaoContra1h.ts`, entre outros (cerca de 22 arquivos). Continuam recuperáveis com `git show HEAD:llm-active-brain/src/<arquivo>`.
- `tsc` em `src/` sem erros. Os 20 erros que restam estão só em `scripts/`, que importam módulos criados depois de 12/11.
- **Nada foi commitado.** HEAD continua em `3f802a35d`.

**Reinício do motor** (autorizado pelo Cleber):
- Não usei `restart.sh`, porque ele sobrescreve o log com `>` e colide com o watchdog já rodando. Parei só o processo do motor e o watchdog subiu um novo.
- Snapshot do log antes: `llm-active-brain/logs/llm-brain_2026-12-15_pre-restart-12-11.log`.
- Novo processo: PID 40045, ~23:41 de 15/12, lock consistente, sem erro fatal.
- Herdou 4 posições abertas (NAS100 SHORT, EURUSD LONG, BTCUSD SHORT, SOLUSD SHORT). O feed do SOLUSD estava congelado em 54,72 desde 00:53 UTC. Eu sugeri fechar a posição SOLUSD manualmente, o Cleber pediu para esperar, e depois ele mesmo fechou todas.

## 3. Pendências de 12/11 que ficaram em aberto

- Não há commit da restauração. `src` está no código de 12/11, mas o HEAD do git não. Se o Cleber quiser o histórico alinhado, é preciso gerar o commit.
- Ficou em 12/11 também a configuração em que `MT5_MIN_CONFIDENCE=0` (trava de confiança desligada). Isso só foi corrigido na etapa seguinte.

## 4. "Você fechou todas as posições e restartou a LLM para $100"

- Verificado: 0 posições abertas no banco e no motor.
- Sessão nova: `3d863649-4092-4abc-8d5a-2f7a1e204fb5`, RUNNING, saldo inicial US$ 100.
- 6 fechamentos manuais desde 17h de Brasília, gravados como `MANUAL` no histórico.
- A medição para julgar a performance começa nessa sessão. Os trades antigos não entram nela.

## 5. Logs que não apareciam além de 15/11

**Causa encontrada** em `src/app/components/admin/OperationLogs.tsx`:
- A janela padrão era de 30 dias. Com a data de hoje (15/12), o corte caía em 15/11.
- O serviço `getUserTrades` / `getUserDecisions` usava `.limit(2000)` fixo, sem avisar quando cortava.

**Dados medidos**:
- `ai_trades`: 1.992 linhas, de 06/07 a 16/12.
- `ai_decisions`: 94.080 linhas, mas a última é de **31/08**.
- `ai_sessions`: 138 linhas, de 06/07 a 15/12.
- `ai_brain_activity_log`: 301.253 linhas, de 06/09 a 16/12. É onde estão as decisões de setembro em diante.
- `ai_decision_brain_shadow`: 26.108 linhas, de 28/08 a 31/08.
- O painel "Logs do Sistema" (AIActivityMonitor) mostra só as últimas 30 linhas.

**Correção feita**:
- `AITradingPersistenceService.ts`: `getUserTrades` agora percorre todas as páginas (1.000 por página, teto de 50.000), com ordenação estável por `entry_time` e `id`.
- `OperationLogs.tsx`: padrão de início em 01/01/2026, botões **Tudo** e **Últimos 30 dias**, e aviso quando o funil de decisões atinge o teto de 2.000 linhas.
- Tipos verificados nos dois arquivos, sem erro novo.
- Não verifiquei na tela (ambiente local exige login).

**Comando para commit** (não executado): `git add src/app/components/admin/OperationLogs.tsx src/app/services/AITradingPersistenceService.ts && git commit -m "fix(logs): historico completo por padrao e sem corte silencioso de trades"`

**Pendência**: o funil de decisões não tem dados após 31/08. Ver as decisões de setembro em diante exige uma tela para `ai_brain_activity_log`. Não foi feita.

## 6. Mobile: preço do ativo selecionado sumia

- Causa: o bloco de preço do Market Score em `src/app/components/dashboard/MarketScoreBoard.tsx` tinha `hidden md:flex`, então não era renderizado no celular.
- Correção: o bloco ficou visível em todas as telas, com fonte menor no celular (`text-2xl md:text-3xl`).
- Tipos: os 5 erros que restaram no arquivo já existiam antes.

## 7. Auditoria do que só aparece no desktop

Feita por leitura de código, sem rodar o app no celular. Principais achados:

1. Cronômetro do candle e selo LIVE no Market Score: escondidos no celular. **Corrigido depois**.
2. Rodapé (`MarketTicker`): BTC e ETH mostravam `$---`. A busca de preços rodava uma vez, na montagem, e o polling estava desligado desde 11/09. **Corrigido depois**.
3. Lupa de desenho (`ChartView.tsx`): `enabled={!isPhone && …}`. **Corrigida depois**.
4. Modo magnético: sem controle no menu do celular. **Adicionado depois**.
5. Ícones (emoji): não existiam no celular. **Adicionados depois**.
6. Previsão e Medição (padrões harmônicos, Elliott, ciclos): caem em "Ferramenta em desenvolvimento" no desktop também. **Não adicionados**, porque mostrariam o mesmo aviso.
7. Botão "Sair" mostra só o ícone no celular, e nome e e-mail do usuário somem. **Não mexido**, por ser layout compacto.
8. Boleta de ordem e indicadores: não comparei campo a campo com o desktop. **Não verificados**.
9. Grids que só empilham no celular: não escondem conteúdo, só deixam a tela mais longa.

## 8. Trava de confiança acima de 75%

- Pedido do Cleber: a IA só entra com confiança acima de 75%.
- Achado: o `.env` de 12/11 tinha `MT5_MIN_CONFIDENCE=0` e `MT5_MIN_CONFIDENCE_WEEKEND=0`. Ou seja, a trava estava desligada.
- Alteração:
  - `llm-active-brain/.env`: `MT5_MIN_CONFIDENCE=75.01` e `MT5_MIN_CONFIDENCE_WEEKEND=75.01`. Backup: `.env.bak-20261216-pre-conf75`. Com `75.01`, a entrada é bloqueada em 75 ou abaixo.
  - `llm-active-brain/src/agent.ts`: as cinco menções a "80%" no prompt passaram para 75%. Backup: `src/agent.ts.bak-20261216-pre-conf75`. Não mexi no comentário histórico "80%->33%", que é de 04/09.
- **Ressalva**: o bônus de VIX soma por cima do limite (+2 com VIX elevado, +5 com VIX alto). Com isso o limite efetivo sobe para 77% ou 80%. Ainda não foi decidido se o bônus deve ser desligado.
- Motor reiniciado (mesmo procedimento: parar o processo, watchdog sobe). PID 42952, lock consistente, sem erro fatal.
- **Ainda não observado**: nenhuma decisão nova apareceu no log depois do reinício, então não há prova de que a trava está barrando ou deixando passar algo.

## 9. Mobile: rodapé, cronômetro, lupa, magnético e ícones

Todos em frontend. **Nada commitado e nada publicado no `dev`.**

- `src/app/components/MarketTicker.tsx`: até 3 tentativas na montagem (5s e 15s depois), depois atualização a cada 120s, só com a aba visível. Se uma atualização vier vazia, o último preço é mantido.
- `src/app/components/dashboard/MarketScoreBoard.tsx`: cronômetro do candle e selo LIVE agora aparecem no celular.
- `src/app/components/ChartView.tsx`:
  - lupa de desenho liberada no celular;
  - `onMagnetToggle` ligado ao menu do celular (`magnetOn` / `onToggleMagnet`);
  - `onEmojiSelect={handleEmojiSelect}` ligado ao menu do celular.
- `src/app/components/chart/mobile/MobileChartMenu.tsx`:
  - botão "Modo magnético" no bloco de objetos, ao lado de "Bloquear tudo" e "Ocultar tudo";
  - item **Ícones** em "Adicionar objeto", que abre uma grade com 40 emojis (subconjunto fixo do picker do desktop).
- Tipos verificados: sem erro novo nesses arquivos.
- **Atenção**: `MobileChartMenu.tsx` já tinha alterações não commitadas antes desta conversa. Um commit desse arquivo as inclui junto.

**Comando para commit** (não executado):
```bash
git add src/app/components/MarketTicker.tsx src/app/components/dashboard/MarketScoreBoard.tsx src/app/components/ChartView.tsx src/app/components/chart/mobile/MobileChartMenu.tsx && git commit -m "fix(mobile): rodape com retry, cronometro e LIVE no celular, lupa, modo magnetico e icones no menu"
```

**Não implementado**: Previsão e Medição no celular (depende das ferramentas do desktop, que ainda estão "em desenvolvimento").

## 10. Erros e correções de rota que cometi nesta conversa

- Liguei `MT5_DEMO_NO_TRAPS=true` ontem sem confirmar o efeito sobre as travas.
- Rotulei a configuração de 12/11 como "11/11" numa primeira comparação.
- Disse que a restauração estava completa antes de checar o estado do motor. Depois corrigi e confirmei.
- Na primeira tentativa de reinício, o `pkill` com o padrão literal casou com o próprio shell e fez o comando sair com código 1. Refiz com o padrão montado em variável.

## 11. Estado final e pendências

| Item | Estado |
|---|---|
| Config de 12/11 (`.env` e `src`) | Restaurada no disco. Não commitada. HEAD continua em `3f802a35d`. |
| Motor | Rodando, PID 42952, com trava de confiança em 75.01. Ainda sem decisão observada com essa trava. |
| Sessão nova | `3d863649…`, US$ 100, RUNNING, 0 posições abertas. |
| Logs (desktop) | Corrigido no código. Não commitado. Não verificado na tela. |
| Logs de decisões após 31/08 | Não exibidos. Precisa de tela para `ai_brain_activity_log`. |
| Mobile (dashboard e gráfico) | Corrigido no código. Não commitado. Não verificado na tela. |
| Previsão e Medição no celular | Não feito. Depende de implementação no desktop. |
| Bônus de VIX sobre a trava de 75% | Decisão pendente do Cleber. |
| Boleta e indicadores no celular | Não verificados. |
| Feed do SOLUSD congelado | Sem causa confirmada. Era um problema da sessão antiga. |
| `CHANNEL_ERROR` do `streamingTicks` | Uma ocorrência após o reinício de 12/11. Não investigado. |
| Rótulo `TP` com preço de saída fora do alvo | Não confirmado se é rótulo errado ou fechamento fora da regra. |

## 12. Comandos para o Cleber (nenhum foi executado por mim)

```bash
# Logs (desktop)
git add src/app/components/admin/OperationLogs.tsx src/app/services/AITradingPersistenceService.ts && git commit -m "fix(logs): historico completo por padrao e sem corte silencioso de trades"

# Mobile (dashboard, gráfico e rodapé)
git add src/app/components/MarketTicker.tsx src/app/components/dashboard/MarketScoreBoard.tsx src/app/components/ChartView.tsx src/app/components/chart/mobile/MobileChartMenu.tsx && git commit -m "fix(mobile): rodape com retry, cronometro e LIVE no celular, lupa, modo magnetico e icones no menu"

# Trava de confiança + prompt
git add llm-active-brain/src/agent.ts && git commit -m "llm-brain: trava de confianca em 75%+ (prompt alinhado)"
```

Não usei `git push`. O `.env` e os backups de `llm-active-brain` não devem ser commitados (contêm configuração e credenciais de ambiente).
