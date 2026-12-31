# Sessão 2026-12-19: régua do dia anterior no fim de semana (orientação + veto)

Sábado, 19/12/2026. Mercado restrito (só cripto opera de fato). Cleber saiu do REAL e deixou a IA no DEMO.

## Pedido do Cleber (resumo)

- A IA opera igual à de hoje, mas se situa pelo dia anterior: máxima, meio e mínima de ontem.
- Acima do meio de ontem: mercado comprador, só compra. Abaixo: vendedor, só venda.
- Lá em cima demais (colado na máxima de ontem): não compra mais. Lá no fundo demais (colado na mínima): não vende mais.
- Primeiro ele pediu só orientação para a IA, sem veto ("a IA precisa saber o que fazer"). Depois decidiu: "pode botar como veto de final de semana, vamos testar".
- Reinício feito por ele, pelo painel (regra do Cleber: ligar, desligar, trocar modo e reiniciar a IA é só pelo painel). Eu não reiniciei o motor.

## O que encontrei antes de mexer

- O experimento de 04/12 (commit `33d503d19`) tinha o veto `DIA_ANTERIOR_MEIO` em `open_position`.
- Esse veto saiu do código no commit `e6568cd8d` (15/12), na volta ao código de 17/11. Ninguém tirou de propósito pela régua; foi efeito colateral do revert.
- Sobrou só o texto na seção 14 de `METODO_OPERACIONAL.md`, e ele dizia "o código BLOQUEIA" (falso).
- O briefing já tinha o bloco "MACRO DO DIA" (`computeMacroDay`, dia UTC): máxima, mínima, meio de ontem e viés. Era só texto, para a IA ler.

## Mudanças (arquivos no working tree, NÃO commitadas)

1. **`llm-active-brain/METODO_OPERACIONAL.md`**
   - Seção 14 reescrita como "A RÉGUA DO DIA ANTERIOR". Acima do meio só LONG, abaixo só SHORT. Colado na máxima de ontem não compra mais, colado na mínima não vende mais. Rompeu: só segue se o rompimento fechou fora.
   - Seção 0-B ganhou uma frase: a régua vem antes da dança. A dança só escolhe o momento entre os lados que a régua permite.
   - Depois do veto, a seção 14 diz que no fim de semana o código também veta.
2. **`llm-active-brain/src/marketBriefing.ts`**: `computeMacroDay(candles, lastOverride?)`. Aceita o preço atual, para o veto usar a cotação do momento e não o último candle de 1H.
3. **`llm-active-brain/src/tools.ts`**
   - Import de `computeMacroDay`.
   - Veto dentro de `open_position`, logo depois de `fillPrice`, só com `isWeekendMode()`.
   - Regras do veto:
     - LONG com preço abaixo do meio de ontem: bloqueia.
     - SHORT com preço no meio ou acima: bloqueia.
     - LONG dentro do range e colado na máxima (faixa de cima): bloqueia.
     - SHORT dentro do range e colado na mínima (faixa de baixo): bloqueia.
     - Fora do range de ontem: a faixa de borda não bloqueia. O meio continua valendo.
   - "Colado" = 20% do range de ontem (`MT5_WEEKEND_DAY_RANGE_EDGE_PCT`). Número meu, para testar.
   - Sem máxima e mínima de ontem reais: recusa a entrada. Nunca fabrica régua.
   - Log: `[VETO-REGUA-DIA-ANTERIOR]`. Mensagem de erro para a IA: "BLOQUEADO (régua do dia anterior, fim de semana)".
   - Rollback: `MT5_WEEKEND_DAY_RANGE_VETO=false`.

## Decisões que tomei (o Cleber pode querer mudar)

- O veto vale no fim de semana para DEMO e para real. Ele pediu "veto de fim de semana". Se quiser só DEMO, é uma linha.
- Sem zona neutra no meio. Preço exatamente no meio segue a regra de cima.
- Dia UTC, igual ao briefing. O texto antigo da seção 14 dizia Brasília.
- Compra perto do topo: o texto diz "só se já rompeu e fechou acima da máxima". O código não checa o fechamento do candle; checa só o preço fora do range. É uma simplificação.

## Verificação

- `npx tsc --noEmit` em `llm-active-brain`: zero erros em `src/`. Os erros que aparecem são em `scripts/` e já existiam antes desta sessão.
- `npm run validate` **não existe** neste pacote (`Missing script`). O CLAUDE.md da raiz cita esse gate. Discrepância a corrigir: ou o script vive em outro lugar, ou o CLAUDE.md está desatualizado.
- Testes unitários da régua: não escritos. Não testei com dado real antes do reinício.

## Estado do motor após o reinício (checado às 19/12, ~4 min depois)

- Processo novo: PID 97620 (tsx `src/index.ts`).
- Primeiro `open_position` pós-reinício: SOLUSD LONG "forte", ciclo 1. **Recusado pelo R:R** ("alvo 0,389% menor que o mínimo frente ao stop 1,323%"), não pelo veto.
- Nenhuma linha `[VETO-REGUA-DIA-ANTERIOR]` no log até agora. Como o SOLUSD passou pela régua sem ser bloqueado, a posição dele estava acima do meio de ontem e fora da faixa de cima. Não consegui confirmar pelo log os valores de máxima e mínima de ontem usados.
- `.env` continua com `MT5_LIVE_EXECUTION_ENABLED=true`. A execução real depende da conexão da conta, que está desconectada. As cotações saem com `modoConta: DEMO`.

## Pendências

- **Commit** dos três arquivos (`METODO_OPERACIONAL.md`, `src/tools.ts`, `src/marketBriefing.ts`). Comando já entregue. Ainda não commitado.
- **Observar** os próximos ciclos de fim de semana: quantas vezes o veto dispara, em que lado, e se a IA passa a respeitar a régua antes de chamar `open_position`.
- **Definir** a faixa de borda (20% é chute) depois de ver a amostra.
- **Definir** dia UTC ou Brasília.
- **Corrigir** o CLAUDE.md (menciona `npm run validate`, que não existe no `llm-active-brain`).
- Se o teste mostrar que o veto segura entradas boas, a decisão de manter ou afrouxar é do Cleber. Não há validação estatística ainda.

## Arquivos de referência

- Régua no método: `llm-active-brain/METODO_OPERACIONAL.md` (seções 0-B e 14).
- Veto: `llm-active-brain/src/tools.ts` (dentro de `open_position`, depois de `fillPrice`).
- Briefing: `llm-active-brain/src/marketBriefing.ts` (`computeMacroDay`).
- Memória do projeto: `project_regra_dia_anterior_fim_de_semana`.
- Commits relacionados: `33d503d19` (experimento 04/12), `e6568cd8d` (remoção do veto, 15/12).
