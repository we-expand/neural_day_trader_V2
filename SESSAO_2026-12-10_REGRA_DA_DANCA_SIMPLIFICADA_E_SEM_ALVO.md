# Sessão 2026-12-10 (manhã): dança dos tempos simplificada, coluna do modo e teste sem alvo

## 1. O que estava travando a IA
A trava "dança dos tempos" (`[VETO-DANCA]`, `llm-active-brain/src/timeframeDance.ts`) exigia ao mesmo tempo:
estocástico de 1H, 4H e 5m, MACD de 1H e 5m, 2 a 5 degraus no MACD do 5m e K do 5m fora do extremo.
As 29 recusas registradas foram dela: 15 pelo 4H e 14 pelo 1H (conta só a primeira condição que falha).

## 2. Regra nova (do Cleber, "depois evoluo ela")
Para abrir (compra: subindo; venda: caindo):
- estocástico do 1H na direção da operação;
- estocástico do 5m na mesma direção.

4H, MACD, degraus e K esticado viraram contexto. Vale para entrada, reforço e varredura de 1 minuto.

Com a posição aberta: analisar todos os tempos gráficos. Uma compra ou venda completa caminha por todos até o 4H;
sinal contrário só do 5m é correção, não saída (`METODO_OPERACIONAL.md`, seção 0).

Commit `85266cbd4`. IA reiniciada às 07:43 em DEMO.

## 3. Erro na tela: `column ai_sessions.execution_mode does not exist`
A migration `supabase/migrations/20261209_ai_sessions_execution_mode.sql` não tinha sido aplicada. O Cleber rodou no
SQL Editor; conferido: coluna existe e a sessão rodando está DEMO.

## 4. Posição sem alvo
É de propósito (regra de 08/12, DEMO): nasce com stop e sem alvo; o motor fecha quando o MACD do 1H fechado virar.
Objetivo: ganhar mais nas operações que dão certo. Custo: devolve parte do lucro e o acerto pode cair. Não comprovado.

**Decisão do Cleber:** experimentar assim por um tempo.

## 5. Teste em andamento
- 1ª operação: venda de BTCUSD, 0,01 lote, aberta 07:48, entrada 47.846,77, stop 48.306,67 (~US$ 4,60).
  Às 07:52 seguia aberta, pico de ~US$ 0,45.
- Julgar na 10ª fechada: acerto, líquido e quanto do pico foi devolvido (`ai_trades.mfe_usd` contra `net_pnl`).

## Pendências
- A saída pelo MACD do 1H pode encerrar antes de o movimento chegar ao 4H (não alterada).
- Revisar a regra de entrada quando o Cleber quiser evoluir.
