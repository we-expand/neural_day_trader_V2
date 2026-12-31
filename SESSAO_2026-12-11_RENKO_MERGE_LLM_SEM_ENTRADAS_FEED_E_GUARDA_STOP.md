# Sessão 2026-12-11 — Renko no dev, LLM sem entradas, feed travado e guarda do stop()

Este arquivo é um registro resumido da conversa, não a transcrição literal. Cada
pedido do Cleber, o que foi feito, o que foi descoberto e o que ficou pendente.

## Pedidos do Cleber, em ordem

1. **"Problemas no nosso gráfico de Haiku"**: o gráfico não tinha barra de
   ferramentas, barra de preços, indicadores nem ações de mouse, e precisava ser
   idêntico ao gráfico normal.
   - "Haiku" era o **Renko** (o commit do Renko tem `Co-Authored-By: Claude Haiku 5.5`).
   - No `dev`, o Renko era uma tela separada e somente leitura (`RenkoView.tsx`),
     com instância própria do klinecharts. Por isso não tinha as funções do gráfico normal.
2. **"Sim, resolver"**: a correção já existia no branch `feat/renko-menu-contexto`
   (commits `fed6b9560` e `249f96db1`, só local, não enviados). Ali o Renko vira tipo de
   gráfico dentro do gráfico principal, no modelo do Heikin Ashi. Foi preparado um merge
   no worktree `renko-merge-dev` (branch a partir do `dev`). O conflito estava só em
   `src/app/components/ChartView.tsx`:
   - manteve-se o `DrawingLoupe` (lupa de desenho), que foi adicionado no `dev`;
   - removeu-se a `RenkoView` e sua renderização.
   - Type-check: 557 erros, o mesmo número da base registrada na sessão do branch.
     Nenhum erro novo nos arquivos tocados.
3. **"Sim, faça o merge"**: merge commitado em `renko-merge-dev` (`109ded023`) e
   avançado no `dev` por fast-forward. O checkout principal tinha alterações não
   commitadas, mas nenhuma nos arquivos do merge.
4. **"Sim, faça o push"**: `git push origin dev` (`b6c70442a..109ded023`).
   Não testado na tela; o cérebro do Cleber pediu conferir no alias `dev`.
5. **"Acabei de reiniciar a nossa LLM. Dá uma olhada"**: motor rodando, pid único,
   ciclo 1 em andamento. Ollama no ar com `qwen35-trading-48k`. Sem posição aberta:
   a US2000 SHORT foi fechada à mão às 10:49 UTC (+US$11,60 líquido).
   Pontos levantados:
   - Aviso de governança: `MT5_MAX_RISK_PCT_PER_TRADE=0.05`, mas a decisão vigente é 0,10.
   - Perfil de tuning não aplicado no boot: `Cannot set property mt5LotMultiplier ... only a getter`
     (conflito já anotado desde 05/12).
   - Sessão `588e6ead` com status `STOPPED` no banco, mas o processo novo operava nela.
   - Contador de ciclos com salto (`Ciclo #1000616` no processo antigo).
   - Cotações obsoletas em XAGUSD, SPX500, UK100, SOLUSD.
   - Timeouts do `spreadCollector` no Supabase.
6. **"Veja o que os dados dizem sobre o risco de 10%"**: explicado com a fórmula do
   sizing (`tools.ts:3204`: saldo × % × multiplicador 2,7), com o teto absoluto
   `MT5_HARD_RISK_USD=11` (`tools.ts:3250`) e com o reforço (`tools.ts:4164`: saldo × %).
   Em US$100, o teto de US$11 manda na entrada nova; o efeito real de 10% está no reforço.
   Também foi notada a divergência: a memória da equação de 08/12 registra perda máxima
   de US$7, enquanto o `.env` tem US$11.
7. **"Volto para 10%"**: `llm-active-brain/.env` alterado para `MT5_MAX_RISK_PCT_PER_TRADE=0.10`
   (arquivo não versionado, sem commit).
8. **"Sim, reiniciar"**: motor reiniciado pelo watchdog (kill do processo filho; o
   watchdog religou). O aviso de governança sumiu na nova execução, então o 10% foi carregado.
9. **"A nossa LLM não está abrindo posições. Veja por que"**: investigação do log desde
   o restart (22 ciclos). Causas:
   - Dança dos Tempos bloqueando entradas (estocástico 5m caindo, veredito ESPERAR).
     O scanner liberou 32 vezes, e a LLM ainda tentou contra o próprio veredito.
   - Cotações obsoletas bloqueando `open_position`.
   - `stop()` chamado cedo, depois de um único ativo bloqueado.
   - Erro `IA desligada pelo usuário` apareceu em algum momento (sessão `STOPPED`).
     No momento da análise a sessão estava `RUNNING` (atualizada às 12:48 UTC). Não foi
     possível confirmar quando ela voltou a `RUNNING`.
10. **"Feed travado"**: investigado.
    - Causa: a MetaAPI (conta compartilhada, 1 slot de recurso) rebaixou as assinaturas
      de preço por limite de taxa. O `relay.log` tem cerca de 494 mil avisos
      `downgraded by the server due to rate limits`, com pico de quase 19 mil entre 03h e 04h UTC.
    - XAGUSD, SOLUSD, SPX500 e UK100 foram rebaixados a partir de 03:53 UTC; GER40 e
      BNBUSD, a partir de 05:53 UTC.
    - Último tick desses seis símbolos: 07:12 UTC. Às 13:17 UTC continuavam congelados.
      Os demais (EURUSD, XAUUSD, NAS100, US30, UKOUSD etc.) estavam frescos.
    - O aviso "mercado provavelmente fechado" estava errado: SPX500 estava em pregão.
    - Hipótese (não confirmada) para a leitura fresca de SOLUSD em um ciclo: o motor
      usou o stream em um momento e o REST depois.
    - O relay reconectou às 13:10 UTC. O `relay.log` tem 188 MB.
11. **"Veja isso também"**: encerramento precoce do agente e divergência do EURUSD.
    - Confirmado: nenhum `open_position` para EURUSD desde o restart. A frase "abertura
      estratégica em EURUSD LONG" no ciclo 21 é texto inventado; o modelo emitiu dois `stop()`
      na mesma resposta.
    - `stop()` encerra o ciclo assim que é chamado (`agent.ts`, bloco `calledStop`). O
      prompt manda chamar `stop` só depois de avaliar a cesta inteira, mas o modelo parou
      após um ativo bloqueado.
12. **"1 - mantém"**: interpretado como manter o risco em 10%. Nada mais foi alterado.
13. **"Sim, implementar"**: duas correções feitas (não commitadas):
    - **Guarda do `stop()`** (`llm-active-brain/src/agent.ts`): o `stop()` é recusado
      enquanto o ciclo não tiver consultado pelo menos 3 ativos da cesta (ou a cesta
      inteira, se for menor). Não vale na análise focada (watcher/PMI). A contagem vem
      de `get_mt5_quote` sem erro. A recusa devolve erro ao modelo, que continua o ciclo
      até o limite de iterações.
    - **Aviso de feed** (`llm-active-brain/src/mt5Broker.ts`): com pregão aberto pela
      tabela de horários (`isSymbolTradable`), o aviso diz "FEED TRAVADO", em vez de
      "mercado provavelmente fechado".
    - `tsc --noEmit`: nenhum erro nos dois arquivos. Os 5 erros restantes estão em
      arquivos não tocados (`dayRollover.ts`, `mtfConfluence.ts`, um script de teste).
    - Backups antes da edição em `/private/tmp/claude-501/s/299284251436/scratchpad/`.
14. **"Sim, reiniciar"** (guarda): motor reiniciado pelo watchdog. Pid único, lock
    batendo, religado às 10:23 (horário de Brasília). **A guarda ainda não foi observada
    num ciclo real.**
15. **Commit com `git add -p`**: o primeiro passo pegou o trecho errado. O prompt
    "REGRA DO CANAL" já estava alterado antes desta sessão e não faz parte da guarda.
    Respostas corretas, na ordem: `n` (prompt), `y`, `y`, `y`, `y`.

## Commits desta frente

| Commit | O que é | Estado |
|---|---|---|
| `b6c70442a` | base do `dev` antes do merge | no `origin/dev` |
| `fed6b9560` | menu do botão direito no Renko (branch `feat/renko-menu-contexto`) | só local |
| `249f96db1` | Renko vira tipo de gráfico (branch `feat/renko-menu-contexto`) | só local |
| `109ded023` | merge do Renko no `dev` | **no `origin/dev`** |

Os commits `fed6b9560` e `249f96db1` já estão incluídos no `109ded023`.

## Estado do motor (fim da sessão registrada)

- Processo único, pid no lock `llm-brain.pid`, religado pelo watchdog às 10:23 (Brasília).
- `MT5_MAX_RISK_PCT_PER_TRADE=0.10` (`.env`, não versionado).
- `MT5_HARD_RISK_USD=11`, `MT5_LIVE_EXECUTION_ENABLED=false`, modo DEMO.
- Sessão `588e6ead-141f-40ad-9493-0f2e34a15fff` (`RUNNING` às 12:48 UTC).
- Modelo: Ollama, `qwen35-trading-48k`.

## Pendências

1. **Commit da guarda do `stop()` e do aviso de feed** (`agent.ts` só com os trechos
   da guarda, `mt5Broker.ts` inteiro). Comandos entregues ao Cleber, não executados por mim.
2. **Conferir a guarda no log** dos próximos ciclos: procurar `stop RECUSADO`.
3. **Feed travado de verdade**: decidir entre reduzir os símbolos assinados na MetaAPI
   ou aumentar os slots de recurso (tem custo). Rotacionar o `relay.log` (188 MB).
   Verificar se o motor deveria preferir o stream ao REST para os símbolos rebaixados.
4. **Perfil de tuning**: conflito `mt5LotMultiplier` (getter) impede aplicar o perfil no boot.
5. **Sessão `STOPPED`/`RUNNING`**: confirmar se alguém alterna o botão "Desligar IA" no
   Setup; o erro `IA desligada` bloqueia toda entrada enquanto a sessão estiver parada.
6. **Contador de ciclos**: o salto para `#1000616` no processo antigo precisa de explicação.
7. **Divergência de risco**: memória de 08/12 (perda máxima US$7) × `.env` (US$11).
8. **Worktree `renko-merge-dev`** e branch `renko-merge-dev` ainda existem (podem ser
   removidos depois da confirmação do Cleber).
9. **Teste na tela do Renko no alias `dev`**: barra de ferramentas, barra de preços,
   indicadores e botão direito. Não testado.

## Regras do projeto respeitadas nesta sessão

- Não commitei, não fiz push sem pedido explícito, não reiniciei o motor sem confirmação.
- Merge no `dev` e push foram feitos só depois de autorização expressa do Cleber.
- Alterações no `.env` foram comunicadas, e o motor foi reiniciado só depois da confirmação.
