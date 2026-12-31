# Conversa 2026-12-17 — NAS100 que bateu perto do alvo e voltou, regra de "recolher", e layout do gráfico

Registro da conversa. Nada foi commitado, nada foi reiniciado. Mudanças ficaram no working tree (ver seção final).

---

## 1. Print do NAS100 (5m) e primeira reclamação

- Print do gráfico NAS100 5m: posição COMPRA 26910,22, 0,07 lote, alvo 27136,58 (+$15,42 líquido), stop 27022,52. Preço atual ~27091.
- Cleber: o mercado chegou perto do alvo, não recolheu e começou a voltar. Se a IA não mexer na operação, perde o ganho de ~$15, "lamentável".

**O que encontrei no log (`llm-active-brain/llm-brain.log`):**
- Posição NAS100 LONG, id `6c9bde54`, entrada 26910,22, alvo 27136,58, stop movido para 26950,25 e depois 27004,64 (trailing funcionando).
- A máxima do gráfico foi 27135,53, cerca de 1 ponto abaixo do alvo. O take-profit mecânico não disparou porque o preço não cruzou o alvo.
- Em torno de 27125 a IA tentou fechar manualmente, citando estocástico sobrecomprado. Foi bloqueada pela regra "Fechamento discricionário (AI_SIGNAL) suspenso por decisão do llm-council", de 11/09.
- Houve vários ticks com `SEM PROTECAO MECANICA` (feed sem cotação), em que a checagem de stop e alvo não rodou.
- Conclusão: a regra do conselho impede a IA de recolher; só stop e alvo mecânicos fecham. Não era falha do alvo.
- Pelo stop atual (27022,52, acima da entrada), a posição não fecharia em prejuízo, e sim com cerca de +$7,86 bruto.

## 2. Regra pedida pelo Cleber (várias versões ao longo da conversa)

Versões do pedido, na ordem:
1. "Não precisa sair para reversão. É só recolher a ordem e pegar o dinheiro."
2. "Muito próximo ao alvo, ou não bateu no alvo e o mercado começou a reverter, recolhe o dinheiro." Preocupação: o ganho virou $10 e ia a zero.
3. Detalhe com estocástico lento cruzado para baixo no 5m, MACD em escadinha para baixo, 1H ainda em alta mas preço longe das médias: sair e recolher.
4. Versão final: "são casos muito específicos... é um ajuste fino... não é para fazer sempre, nem para abandonar alvo toda vez. Mas percebeu que está perdendo de bater no alvo? Sai fora e recolhe a grana."
5. Depois: "desencana disso tudo que eu falei... volta como estava. Não faz nada do que eu falei."

**Decisão final do Cleber:** não implementar nenhuma regra de recolher. Voltar ao que estava.

Trabalho feito antes desse pedido final (depois revertido):
- Adicionada em `llm-active-brain/src/neuralBridge.ts`, dentro de `enforceMt5StopsAndTargets`, antes do bloco `if (reason)`: regra "RECOLHE" com flag `MT5_RECOLHE_ENABLED`, perto do alvo (`MT5_RECOLHE_NEAR_TARGET_PCT`, padrão 0,1) e devolução do pico (`MT5_RECOLHE_GIVEBACK_PCT`, padrão 0,3, com mínimo `MT5_RECOLHE_GIVEBACK_MIN_USD`, padrão 5, e exigência de o pico ter chegado perto do alvo).
- Revertida depois, a pedido. Confirmado: `grep RECOLHE` retornou 0 linhas e o `tsc` não acusou erro no arquivo.
- Não reiniciei o motor em nenhum momento.
- Estado final da posição NAS100: segue como estava, aberta no DEMO.

Opção que ficou de fora: confirmação de estocástico lento e MACD 5m em queda. Exigiria reaproveitar o cálculo de indicadores de `tools.ts`, ainda não feito.

## 3. Layout do gráfico (desktop x mobile)

- Print 2 (desktop, SPX500 1H): o cabeçalho com preço e a barra de ferramentas tinham sido compactados. Cleber: "eu pedi compactações para o mobile, não para o desktop. Volta o que era antes."
- Commits que compactaram o layout: `4e3f54f67`, `874569e47`, `835dfc09c`, `9aa5b52fa` (todos em `src/app/components/ChartView.tsx`, `trading/OrderTicket.tsx`, `chart/MultiChartGrid.tsx`).
- Verificado: todos os blocos do layout compacto em `ChartView.tsx` estão atrás de `!isPhone` ou `paneMode`. Ou seja, são desktop. O mobile não foi afetado por eles.
- Primeira tentativa: restaurei os três arquivos para `a3075cca7` (commit anterior aos compactos). Isso também desfez a parte mobile da boleta.
- Cleber: "o modelo que arrumamos para o mobile está ótimo. O problema é o desktop." Pediu para manter o mobile.
- Correção aplicada, ainda no working tree:
  - `ChartView.tsx`: igual a `a3075cca7`, mais a boleta flutuante que some quando indicadores ou busca de ativo estão abertos (mudança minha do dia, mantida).
  - `trading/OrderTicket.tsx`: igual a `a3075cca7`, mas com duas mudanças só para a faixa mobile (`variant="dock"`): preços BUY/SELL em `text-sm font-medium` e padding `p-2.5`. Desktop continua com `text-lg` e `p-4`.
  - `chart/MultiChartGrid.tsx`: igual a `a3075cca7` (barra de 30px desfeita). Se o mobile usa essa barra, avisar.
- `tsc`: sem erro novo nos arquivos tocados (só os erros "Stocks US/BR" já existentes).
- Não consegui ver a tela: o ambiente de dev exige login.

**Histórico git:** existe o commit `382bf2838` "revert(grafico): volta o layout desktop ao estado anterior ao compacto" no HEAD. Não foi criado por mim nesta sessão; provavelmente veio do comando que sugeri. Esse commit ainda desfaz a boleta mobile, então precisa de um commit de correção.

Comando sugerido (não executado):

```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader && git add src/app/components/trading/OrderTicket.tsx && git commit -m "fix(boleta): faixa do celular mantém o tamanho compacto; desktop volta ao anterior"
```

## 4. Regras de trabalho reforçadas nesta conversa

- Nada de `git commit` ou `git push` sem pedido (regra fixa do projeto).
- Nada de restart do motor LLM Brain sem OK explícito.
- Ao pedido de "volta como estava", reverter só o que eu mexi, sem tocar no resto.

## 5. Pendências abertas

1. Decidir se a regra de recolher entra, e com quais critérios. Hoje não há regra ativa no motor.
2. Posição NAS100 segue aberta no DEMO. Fechamento pela boleta é imediato, se o Cleber quiser.
3. Commit do `OrderTicket.tsx` (comando acima), depois de conferência visual no celular e no desktop.
4. Confirmar se o multigráfico (`MultiChartGrid`) é usado no mobile.
5. Achado não verificado: no gráfico, a label do stop acima da entrada aparecia como "-$7,86", quando o stop em posição LONG acima da entrada deveria ser ganho. Pode ser só sinal de exibição; não investigado no código.
6. Achado do log: ticks com `SEM PROTECAO MECANICA` por feed sem cotação. A checagem de stop e alvo é pulada nesses ticks. Não corrigido.
