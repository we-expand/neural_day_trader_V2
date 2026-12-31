# Sessão 2026-12-04 — UK100 comprado com estocástico sobrecomprado e volta do motor a 12/11

## 1. A entrada que disparou a conversa
- UK100 LONG às 11h24 BRT (14:24Z), entrada 11.038,41, stop 11.017,56, alvo 11.069,69, risco US$3,88 (trade `9a6212af`).
- Na hora: estocástico 5m SOBRECOMPRADO (k 83,8, o próprio dado dizia "NUNCA abrir compra"), 1H SOBRECOMPRADO (k 86,9, %K bruto 99). Preço em cima do degrau 100% do Fibonacci do 15m.
- Por que passou:
  1. A trava `MT5_STOCH_EXTREME_GATE_ALL_SETUPS` (de 13/10) estava desligada desde a réplica de 11/11 e continuou desligada na volta à config de 01/12 em 03/12.
  2. O texto de expansão de Fibonacci diz que o estocástico "fica colado no extremo" e que não é para esperar por ele, o que empurra a IA a ignorá-lo.
  3. A compra foi feita em cima do degrau, quando a regra do degrau manda esperar a vela fechar.
- A trava foi religada e o motor reiniciado. Isso foi desfeito depois, na volta a 12/11 (ver item 3).

## 2. "Por que não está com a configuração do dia 12?"
- Primeiro eu entendi "01/12". O `.env` estava quase igual ao de 01/12, mas o código não: entre 01/12 e 04/12 entraram PO3, rompimento em 3 tempos, trailing pelo stop original, "1H sem direção não opera" e a regra do degrau de Fibonacci com a lupa no 1m.
- O Cleber esclareceu: **12/11/2026**.
- Resultado DEMO (linhas fechadas, parciais podem inflar): 11/11 com 12 fechadas, 7 ganhos e −US$13,48; **12/11 com 14 fechadas, 9 ganhos e +US$29,79**; 13/11 com 9 fechadas, 7 ganhos e +US$10,38.
- Diferenças de 12/11 para hoje:
  - O modelo era o **Ollama local `qwen35-trading-48k`**, e hoje era a NVIDIA `nemotron-3-ultra`.
  - O `.env` era o `.env.bak-20261111-congelado`: trava do estocástico off, sem trava de MACD/vários tempos/pausa de notícia, teto de risco US$9, R:R 2,0 no POUCOS.
  - O código era o commit `9f9ce6b06` (11/11 16:14).
- Hoje: 25% de acerto e −US$14, segundo o Cleber (número não recalculado por mim).

## 3. O que foi feito (autorizado pelo Cleber: "Sim, volte para 12/11")
- Backups: `.env.bak-20261204-pre-volta-12-11` e `backup-src-naocommitado-20261204.patch` (raiz do projeto).
- `llm-active-brain/src` voltou a `9f9ce6b06` (`git checkout 9f9ce6b06 -- src`). Arquivos criados depois (dayRollover, mtfConfluence, macdForce, lessonContext, b3/contracts) continuam no disco mas não são importados.
- `.env` = `.env.bak-20261111-congelado`, com uma única mudança: `MT5_TRIAL_START_ISO=2026-12-04T14:35:00Z`. LIVE segue `false`.
- Pedido do Cleber: **manter as lições dos vídeos**. As seções 10 a 13 do `METODO_OPERACIONAL.md` (vídeos de 30/11 e 01/12: contexto de entrada, BTG, fundo válido/oferta-demanda, PO3) foram recolocadas sobre o método de 12/11. A seção "MACD perdendo força" (30/11) ficou de fora por ser regra e não vídeo. O método é relido a cada ciclo, sem limite de tamanho.
- Limitação: as seções citam leituras calculadas (`licoes.varredura`, `vela4H`, `viesDiario`, `po3`, `estruturaValida`) que vêm de código posterior a 12/11. A IA recebe a lição mas não o número pronto. Trazer só esse cálculo seria uma mudança separada, ainda não feita.
- Motor reiniciado com 1 instância e ciclos rodando. O circuit breaker de execução real disparou na largada (falha ao buscar posições reais), o que é inofensivo com LIVE off.

## 4. Atenção pendente
- Duas posições **reais** BTCUSD LONG de 02/12 (broker 1250840958 e 1250841004) estão na sessão DEMO `6dd86e32`. O código de 12/11 é anterior às correções da conta real de 02/12: se ele fechar ou mover o stop delas, a mudança fica só no banco. Cleber deve cuidar delas direto no MT5.
- Também abertas: UKOUSD SHORT `af46e902` e UK100 LONG `9a6212af`.
- Commit pendente (o Cleber roda):
  `git add llm-active-brain/src llm-active-brain/METODO_OPERACIONAL.md && git commit -m "llm-brain: volta motor a 12/11 (9f9ce6b06) mantendo licoes dos videos (secoes 10-13)"`

## 5. Machine learning ("para ela não repetir os mesmos erros")
- Não foi implementado. Existe a memória dos últimos ~30 trades injetada no prompt (lembrete, não aprendizado) e o registro de decisões com resultado (`desk_decisions`), sem modelo treinado em cima.
- ML de direção já foi testado sem vantagem. Dá para fazer ML de "este tipo de entrada costuma dar stop" ou do tamanho do alvo, mas ele precisa de 150 a 300 entradas com o **mesmo** motor. Congelar o 12/11 agora é o primeiro passo.
- Enquanto isso, erro elementar vira trava de código entre uma rodada e outra.

## 6. Objetivo combinado (Cleber)
Treinar a IA no DEMO até ela ficar do jeito que ele quer, e só então ir para o real e tentar repetir. Regra: a configuração fica parada durante cada rodada de 10 entradas. Erros vão sendo anotados e corrigidos de uma vez, entre uma rodada e outra.
