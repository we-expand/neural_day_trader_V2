# Sessão 2026-12-01: onde inserir o Capital Inicial do Teste (Backtest)

## Conversa

### Cleber
*(print do campo "Capital Inicial do Teste", com `$ 100`, o texto "Capital fictício da simulação — independente do capital real configurado na IA" e "+ Personalizado" abaixo)*

> Não estou conseguindo ver ande insiro isso. Pode me ajudar mostrando visualmente>

### Claude
Procurei o campo no código (`BacktestConfigModal.tsx` e `ChartView.tsx`) e mostrei um desenho do caminho:

1. Na tela do **Gráfico**, clicar no botão azul **Backtest**, na barra de cima, ao lado de **Replay**.
2. Abre a janela "Configurações de execução". Ir até a **quarta linha, coluna da direita**.
3. Clicar na caixa **Capital inicial do teste** e digitar o valor.

> Esse campo fica no **Gráfico → botão Backtest → quarta linha, à direita**. É só clicar dentro da caixa, apagar o número e digitar o valor.
>
> - **Se a caixa não aparecer:** role o conteúdo da janela para baixo, porque em tela menor ela fica escondida.
> - **Se você apagar tudo:** o campo volta sozinho para `1`. Selecione o número inteiro e digite o novo por cima.
> - **O que ele muda:** só o dinheiro fictício da simulação. Não mexe no saldo real nem no capital da IA.
>
> Depois, escolha uma estratégia na lista de baixo para poder executar o teste. Desenhei a janela a partir do código, não de uma captura da sua tela. Se o que você vê for diferente, mande um print da tela inteira.

### Cleber
> Salve toda essa conversa em um arquivo.md.

### Claude
Conversa salva neste arquivo.

## Referências no código
- `src/app/components/backtest/BacktestConfigModal.tsx`: campo por volta das linhas 431-450; valor padrão `10000` na linha 87.
- `src/app/components/ChartView.tsx`: botão Backtest por volta das linhas 8428-8453; janela renderizada perto da linha 9780.

## Estado
Nenhum código foi alterado. O caminho não foi conferido na tela real.
