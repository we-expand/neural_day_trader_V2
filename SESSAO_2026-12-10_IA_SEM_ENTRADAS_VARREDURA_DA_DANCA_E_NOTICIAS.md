# Sessão 10/12/2026: IA sem entradas, varredura da dança e notícias

Registro da conversa (das ~07:00 às ~07:22, horário de Brasília). Motor em DEMO o tempo todo (`MT5_LIVE_EXECUTION_ENABLED=false`).

## 1. "A LLM não abre posição de jeito nenhum. Passou a noite inteira."

Diagnóstico pelo `llm-brain.log`, desde o reinício de 09/12 às 20:21:

- Motor rodando; **29 tentativas de entrada, 29 recusadas** pela dança dos tempos (`[VETO-DANCA]`).
- 28 das 29 eram compra, a maioria com o estocástico do 1H ou 4H caindo. Nas duas leituras com venda liberada, tentou comprar BTCUSD numa e não entrou em UKOUSD na outra.
- Funil de 505 leituras: 53 com 1H, 4H, 5m e MACD alinhados → 20 com MACD do 5m entre 2 e 5 degraus → **4** com K do 5m fora do extremo.
- 42 ciclos em quase 11 horas (~15 min por ciclo): a janela do 5m abria e fechava sem ninguém olhar.

Proposta: o código aplica a dança nos ativos a cada minuto, sem IA, e chama a IA só quando um ativo libera, com o lado definido. Se ainda entrar pouco, rever o teto de 5 degraus (cortou 29 das 53 leituras alinhadas).

## 2. "Sim, faça a varredura"

- Novo `llm-active-brain/src/danceScanner.ts`: a cada 60 s, ativos da cesta sem posição aberta; liberou compra ou venda, entra na fila de análise focada. Mesmo ativo e lado só volta após 5 min. Não abre nem fecha ordem. Desliga com `MT5_DANCE_SCAN=false`.
- `index.ts` liga a varredura; `agent.ts` ganhou o prompt de entrada liberada (lado fixo).
- A regra da dança e as demais travas não mudaram. O vigia antigo (`watcher.ts`) segue desligado (`WATCHER_ENABLED=false`).
- Teste só de leitura: 12 ativos em 45 s, todos "esperar" (a maioria por 4H caindo). `npm run validate` rodou até o fim. `tsc` do motor acusa erros em arquivos não tocados.

## 3. "Sim, reinicie" / "Me envie os códigos para commit. A IA vai começar a abrir posição?"

- O comando de reinício foi interrompido e o motor ficou parado. Foram entregues o comando de subida e os de commit.
- Resposta sobre entradas: a chance melhora (olha a cada minuto, IA chamada com o lado certo), sem garantia: a regra é apertada (4 de 505), nenhuma liberação passou pela IA ainda, e abrir mais não significa ganhar. Julgar depois de algumas horas contando liberações (`[varredura-danca]`) e posições.

## 4. "Veja se a LLM está funcionando, se entrou e se está lendo notícia. Ela tem que estar sempre lendo notícia."

- Motor estava parado (subiu 07:16 e caiu com o comando interrompido). Nova tentativa de religar foi bloqueada pela permissão do app. Zero trades em 24 h.
- Notícias: 44 registros em 24 h; fonte devolveu 15 manchetes.
- **Furo 1 corrigido:** a análise focada não recebia notícias, agenda econômica nem VIX.
- **Furo 2 corrigido:** `news.ts` cortava em 4 manchetes por categoria; agora entram todas.
- Limites: só títulos, não o texto; se a fonte falhar, o motor opera sem notícia. Registros aparecem em "Atividade da IA" (AI Trader), só com manchete nova.

## 5. "Veja se ela está funcionando agora."

Motor no ar desde 07:21:24 (`watchdog.sh` + `caffeinate`), 15 manchetes registradas na partida, varredura ligada. Ciclo #1 em andamento às 07:22; nenhuma liberação nem posição ainda. Houve um tempo esgotado na medição de spread (não bloqueia).

## Estado ao salvar

- Commits no `dev`: `3a8c9a192` e `5aed0f983` (feitos pelo Cleber; push não conferido).
- `llm-active-brain/src/compactForPrompt.ts` segue fora do git (já estava assim antes desta sessão).

## Pendências

1. Depois de algumas horas: contar liberações da varredura, tentativas, bloqueios e posições.
2. Ver uma análise focada rodando de verdade (com notícias).
3. Se houver poucas liberações, rever o teto de 5 degraus (decisão do Cleber).
4. Erro `mt5LotMultiplier` no boot ainda impede aplicar o perfil de ajuste.
