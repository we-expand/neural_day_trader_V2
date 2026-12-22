# Conversa de 2026-12-11: Renko, commits e IA sem posição

Registro da conversa de trabalho de 11/12/2026 (sessão com Claude). Não commitado.

## 1. Gráfico Renko (Haiku) sem as funções do gráfico normal

- **Pedido do Cleber:** o gráfico Renko precisava ser idêntico ao gráfico normal (toolbar, barra de preço, indicadores, ações do mouse), só que em Renko.
- **Causa:** a versão antiga usava um `RenkoView` separado, só de leitura (overlay sobre outra instância do klinecharts, sem toolbar, barra de preço, indicadores nem mouse).
- **Solução aplicada:** o Renko passou a ser um tipo de gráfico dentro do mesmo `ChartView`, como o Heikin Ashi (`candles | heikin-ashi | renko`). O `RenkoView` foi removido na fusão.
- **Resolução de conflito:** em `ChartView.tsx`, mantive o import de `DrawingLoupe` e removi o import e o bloco de render do `RenkoView`.
- **Fusão:** feita em `dev` (fast-forward para `109ded023`) e enviada ao `origin/dev` (`b6c70442a..109ded023`).
- **Botão Renko ausente:** na barra de tempos, ao lado do Multi-Gráfico, o botão sumiu na fusão. Restaurei um botão de liga/desliga (`chartTypePrefs.type`), com ícone `Blocks` importado do lucide-react. Type-check sem erros novos (556 erros, sem nenhum "Cannot find name 'Blocks'").
- **Commit:** o botão já estava em `413b6555e feat(grafico): botao Renko ao lado do Multi-Grafico`.
- **Pendente:** teste na tela do alias `dev`.

## 2. Commits da árvore de trabalho

Pedido: "Faça commit das alterações da árvore de trabalho com uma mensagem adequada", depois "Só código novo".

- **`7d66fbcfe`** `fix(agente): stop() so encerra o ciclo apos consultar a cesta; feed travado separado de mercado fechado`
  - `agent.ts`: o `stop()` é recusado enquanto o ciclo não consultou pelo menos 3 ativos (ou toda a cesta, se for menor). Só os trechos da guarda, sem a edição de prompt "REGRA DO CANAL" que já estava pendente.
  - `mt5Broker.ts`: tick obsoleto com pregão aberto pela tabela de horários vira `FEED TRAVADO`, não "mercado fechado".
  - Nota da sessão.
- **`03593cc76`** `feat(llm-brain): modulos novos de cascata de Fibonacci, rompimento, exaustao vs 1H e compactacao de prompt`
  - 9 arquivos novos: `fibCascade.ts`, `rompimentoEntrada.ts`, `exaustaoContra1h.ts`, `mediasDoCaminho.ts`, `compactForPrompt.ts` e os 4 scripts `test-*.ts`.
  - Ainda não ligados ao fluxo de decisão (`tools.ts` e `agent.ts` continuam pendentes), então não mudam o comportamento do motor.
- **Ficou de fora:** 86 caminhos (mudanças de outras sessões em `llm-active-brain`, `dist/`, `supabase/.temp/`, logs de backup, `reports/`, `research/experiments/cron-logs/`, arquivos `_tmp_*`, `tmp-harness.*`, PDF jurídico e notas antigas de sessão).

## 3. Risco por operação

- O Cleber perguntou o que implicava o risco de 10%. Com a troca de `0,05` para `0,10` em `MT5_MAX_RISK_PCT_PER_TRADE` no `llm-active-brain/.env`, ele pediu para manter 10%. O motor foi reiniciado.
- Observação: o boot ainda mostrou `0.05` logo após a mudança, porque o arquivo só é lido no restart.

## 4. Investigação: por que a IA não abre posição (em andamento)

Motor em execução: PID `82494`, rodando há cerca de 3 h (reiniciado às 10:23 BRT). Leitura somente; nada foi alterado nesta etapa.

Achados até agora:

- **Feed travado:** cerca de 460 avisos de `FEED TRAVADO` e 510 de cotação `stale` no log. SPX500, UK100, SOLUSD, XAGUSD e GER40 ficaram com o último tick em 07:12 UTC. A causa provável é o rebaixamento da assinatura na MetaAPI sob rate limit. Os avisos de `mercado provavelmente fechado` são 11.
- **Dança dos Tempos:** o motor vetou entradas por `DANCA_SO_COMPRA`/`DANCA_SO_VENDA`, e também houve um `[VETO-DANCA]` (por exemplo, SOLUSD LONG recusado porque o estocástico do 1H estava caindo, e XAUUSD SHORT recusado porque o 1H estava sobrevendido). No log inteiro há 8 chamadas de `open_position`, todas recusadas: uma por "IA desligada" (`session.status`), e as demais por vetos da Dança.
- **Ciclos encerrados cedo:** desde o reinício houve 44 ciclos. O agente chamou `stop()` dizendo "Dança = ESPERAR" para o XAUUSD, e no NAS100 registrou que o veredito era ESPERAR "por segurança do Cleber, apesar de setup liberado". Isso indica que o modelo está encerrando o ciclo com justificativa que não bate com a regra mecânica.
- **Divergência:** a varredura da dança reporta 26 liberações, mas o LLM não chega a abrir posição nesses casos.
- **Erro no motivo registrado:** na sessão anterior foi registrado um `stop()` com entrada inventada em EURUSD. Essa parte já foi tratada pela guarda do `stop()` (commit `7d66fbcfe`), ainda sem verificação com ciclo real.

**Conclusão parcial:** a principal causa observada é a combinação de (a) veto da Dança dos Tempos por estocástico 5m ou 1H em movimento contrário, (b) feed travado de vários ativos, e (c) o modelo encerrando ciclos com `stop()` antes de decidir. Ainda não confirmei o peso de cada uma.

**Não concluído:** não validei se a guarda do `stop()` está atuando em ciclo real, nem medi quantos ciclos completos ocorreram com cotação fresca.

## 5. Pendências

- Concluir a investigação e propor a correção do feed travado (reduzir assinaturas ou mais slots na MetaAPI) e dos vetos de Dança.
- Decidir se o `.env` de risco fica em 10%, já que o restart foi feito.
- Teste do botão Renko na tela do alias `dev`.
- Decidir sobre as 86 entradas restantes da árvore de trabalho.
- Remover o worktree `renko-merge-dev` e o branch, se confirmado.
- Rotacionar `relay.log` (cerca de 188 MB).

## 6. Regras seguidas

- Commits só quando pedidos, com mensagem e trailer de coautoria.
- Não reiniciar o motor sem pedido do Cleber (memória do projeto).
- Não testar em URL de deployment com hash; usar o alias `dev`.

## 7. Continuação da investigação (contagem da rodada atual, desde o boot na linha 1507 do log)

Correção: as contagens anteriores (seção 4) misturavam rodadas do log. A rodada atual começa no boot (`CICLO 1/20000`, linha 1507) e tem 19 ciclos.

- `open_position`: 6 chamadas, **0 ordens executadas**. Todas bloqueadas pela Dança dos Tempos:
  - "LONG recusado: o 1H está sobrecomprado, é só VENDA (80.6/70.5)".
  - "LONG recusado: estocástico do 5m está CAINDO (6.6/8.5)".
  - "SHORT recusado: o 1H está sobrevendido, é só COMPRA (12.4/19)".
- Vereditos da Dança nas cotações: 67 ESPERAR e 10 SO_COMPRA/SO_VENDA. Os 10 liberados geraram as 6 tentativas, e as 6 foram barradas pelas sub-travas de estocástico.
- `stop RECUSADO` (guarda nova): 0 ocorrências. A guarda não disparou porque o agente já tinha consultado ativos suficientes antes de cada `stop()`. Os 12 `stop()` da rodada justificam ESPERAR, não encerram cedo por falta de consulta.
- Feed: 652 avisos de `FEED TRAVADO` na rodada. NAS100 e XAUUSD estão frescos (~4 s). SPX500, UK100 e GER40 estão parados desde 07:12 UTC, e o SOLUSD com tick de ~7,3 h, o que bloqueia entradas nesses ativos.
- Mensagem "IA desligada" (linha 260): é de rodada anterior, não da atual.

**Causas, por peso:**
1. Dança dos Tempos (principal): ESPERAR em ~87% das leituras e as sub-travas de estocástico barram os poucos sinais liberados.
2. Feed travado: afeta uma parte dos ativos (indices e SOL), não os dois mais frescos.
3. Stops com ESPERAR: consequência da 1, não bug de encerramento precoce.

**Hipótese a verificar no código:** o scanner (`danceScanner.ts:50`) libera SO_COMPRA pelo `judgeDance` do 1H/4H, mas o `open_position` ainda barra o 5m estocástico em queda. Se confirmado, o scanner e a trava de entrada são inconsistentes. Não confirmei ainda.

**Não feito:** nenhuma alteração de código, nenhum restart. Decisões para o Cleber: afrouxar ou manter a sub-trava de estocástico 5m/1H; reduzir a lista de assinaturas ou pedir mais slots na MetaAPI para o feed.
