# Sessão 2026-12-04 (tarde): IA parada pela trava de limite diário na DEMO

## Pergunta do Cleber
"Verifique se existe alguma trava ativa de não deixar a IA operar."

## Diagnóstico (log `llm-active-brain/llm-brain.log`, ~13:27 BRT)
- Motor estava rodando normalmente: 1 processo, ciclos andando.
- **Ciclos 1-4:** entradas barradas pela janela de notícia do *Michigan Consumer Sentiment Prel* (15:00 UTC, de 20 min antes até 60 min depois). Janela temporária, já tinha fechado.
- **A partir do ciclo 5 (causa principal):** toda tentativa de `open_position` voltava com
  "Limite de perda diaria do Setup (5.0%) ja atingido hoje (prejuizo real: 45.43%)".
  A sessão era DEMO (`6dd86e32…`, US$50 alocados) e o prejuízo vinha das 2 posições BTCUSD LONG.
- **Por que isso contradiz uma decisão do Cleber:** em 30/11 ficou decidido "limite diário só no real, DEMO sem limite". Essa regra se perdeu na volta do motor ao código de 12/11 (commit `76dd4c4d4`).
- **Outras travas encontradas (nenhuma bloqueia tudo):**
  - fechamento discricionário desligado (só stop/alvo fecham posição);
  - pausa por perdas seguidas em XETUSD SHORT e UKOUSD SHORT;
  - feed do BTCUSD repetindo o mesmo preço 3x seguidas com frequência;
  - `MT5_LIVE_EXECUTION_ENABLED=false` (nenhuma ordem vai para a corretora).

## Decisão do Cleber
Reaplicar a regra "limite diário só no real".

## O que foi feito
- `llm-active-brain/src/tools.ts` (~linha 1484, dentro de `open_position`): a condição passou a ser `if (liveExecActive && dailyLossLimitPct != null)`. Na DEMO não existe mais teto de perda no dia; na conta real o limite continua valendo.
- `tsc`: nenhum erro em `tools.ts`. Os erros que aparecem em `dayRollover.ts` e `mtfConfluence.ts` são resto da volta a 12/11, sem relação com esta mudança.
- Motor reiniciado (`./restart.sh`) com autorização do Cleber; confirmado 1 processo rodando.

## Depois do restart
- A trava do limite diário não apareceu mais no log.
- Primeiras tentativas de entrada foram recusadas pelas regras técnicas normais do método, não por trava:
  - NAS100 SHORT: mercado lateral e só 1 fator confirmando (MACD); a regra pede pelo menos 2.
  - UK100 LONG: estocástico sobrevendido mas sem cruzar, e volume baixo (0,61x).
- Até o fim da sessão, nenhuma entrada tinha sido aberta depois do restart.

## Pendente
- Commit (Cleber roda):
```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add llm-active-brain/src/tools.ts && git commit -m "llm-brain: limite de perda diaria so no real (reaplica regra de 30/11 apos volta a 12/11)

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>"
```
- Confirmar que a 1ª entrada abre de verdade na DEMO.
- Conferir se outras regras decididas depois de 12/11 também se perderam na volta (a trava MACD de 30/11 já estava desligada de propósito).
