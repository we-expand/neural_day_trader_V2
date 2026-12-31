# Sessão 2026-12-16 — layout do gráfico, panes do multigráfico e modais

## O que foi pedido
- Layout do gráfico compacto (protótipo `design-mockups/grafico-compacto.html`): topo menor, boleta e posições em coluna lateral, rodapé de status, barra do multigráfico 30px.
- Ao abrir o modal de Indicadores, a boleta flutuante aparecia por cima do modal.
- Multigráfico ainda com layout antigo, mesmo após hard refresh.
- Pedido final: as panes do multigráfico seguirem o mesmo layout do gráfico principal (coluna lateral + rodapé).

## Commits em `dev`
- `4e3f54f67` — cabeçalho de preço compacto (h-11), boleta mais enxuta.
- `874569e47` / `835dfc09c` — coluna lateral de posições/boleta no gráfico único, rodapé de status, barra do multigráfico 30px. Panes: sem coluna lateral (`!paneMode`), boleta flutuante.
- `9aa5b52fa` (19:47, HEAD atual, feito fora desta conversa — mensagem: "topo e barra de tempos compactos; multigráfico sem coluna lateral, com boleta flutuante e sem Replay/Backtest/Renko nos painéis") — **reverteu a mudança das panes** e reescreveu `ChartView.tsx` (305 linhas).

## Correções feitas nesta sessão (não estão no HEAD atual)
1. Boleta flutuante e coluna lateral ficam `invisible` enquanto `showIndicators` ou `showAssetList` estão abertos, para não aparecer por cima dos modais (o modal é z-90/z-100, a boleta z-220).
2. Panes do multigráfico: removido o overlay flutuante de boleta + contagem regressiva; coluna lateral (`OrderTicket variant="side"`) e rodapé de status passam a valer também em `paneMode`.
- `tsc --noEmit`: 556 erros no total e 417 em `ChartView.tsx`, iguais ao baseline antes das mudanças.

## Estado atual (importante)
- O HEAD (`9aa5b52fa`) **não tem** a correção 2 (panes sem coluna lateral, boleta flutuante no canto). A correção 1 (invisible nos modais) está parcialmente presente na coluna lateral, mas não na boleta flutuante.
- A árvore de trabalho está limpa em `src/`: as edições desta sessão não estão em lugar nenhum além da conversa. Antes de reaplicar, conferir com quem fez `9aa5b52fa` para não sobrescrever o trabalho dele.
- Não verificado no navegador: o alias `dev` exige login da Vercel, e o MCP da Vercel não enxerga o projeto nesta sessão. Não há confirmação de qual build o alias está servindo.

## Pendências
- Decidir se o layout final das panes é a coluna lateral (como pedido) ou a boleta flutuante (como em `9aa5b52fa`).
- Reaplicar a correção 2 sobre o HEAD atual, se for esse o caminho.
- Conferir no alias que o build servido corresponde ao commit desejado.
- Panes com 204px de coluna em grade de 4 gráficos ficam estreitas; avaliar a largura da coluna no multigráfico.
