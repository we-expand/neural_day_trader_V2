# História: gráfico com até 6 painéis

Registrado em 30/11/2026. Nada implementado ainda.

## Pedido do Cleber (palavras dele)

> "Eu preciso que o nosso gráfico seja capaz de inserir até 6 gráficos. Preciso que você faça isso com uma usabilidade impecável."

## História

Como operador, quero ver até 6 gráficos ao mesmo tempo na tela Gráfico, para acompanhar vários ativos ou tempos gráficos sem ficar trocando de um para outro.

## Proposta de experiência (sugestão, a confirmar)

- Seletor de layout na barra do gráfico: 1, 2 (lado a lado ou empilhados), 3, 4 (2x2) e 6 (3x2).
- Cada painel tem ativo, tempo gráfico, indicadores e desenhos próprios.
- Um clique ativa o painel, com borda destacada. Barra de ferramentas, desenhos, atalhos e boleta agem só no ativo.
- O ativo e o tempo gráfico ficam visíveis no cabeçalho de cada painel.
- Maximizar um painel com duplo clique no cabeçalho e voltar com Esc.
- Divisórias arrastáveis.
- Opções de sincronizar cursor (crosshair), ativo ou tempo gráfico, desligadas por padrão.
- O layout e o conteúdo de cada painel voltam ao recarregar a página.
- Reduzir o número de painéis não apaga a configuração dos que ficaram ocultos.
- Tela pequena (celular): um painel por vez, com troca por abas.

## Decisões em aberto

1. Quais layouts entram além de 1, 2, 4 e 6.
2. Layout salvo só no navegador ou na conta (Supabase, exige migration).
3. Linhas de posição/stop/alvo: em todos os painéis do mesmo ativo ou só no ativo. Arrastar stop/alvo altera ordem, inclusive em conta real.
4. Boleta de compra/venda: uma só, ligada ao painel ativo (recomendado), ou uma por painel.

## Como o gráfico é hoje (verificado no código)

- Um único componente, `src/app/components/ChartView.tsx`, com cerca de 9.900 linhas. Montado em `src/app/App.tsx` (caso `'chart'`).
- Biblioteca `klinecharts` 9.8.10. Cada instância já gera um id aleatório (`chartIdRef`).
- O ativo vem do contexto global (`selectedAsset` em `TradingContext`): com 6 cópias, todas seguiriam o mesmo ativo.
- Estado salvo por usuário em uma chave única (`chart_session_state_{userId}`, `useChartSessionState.ts`); a grade usa `chart_grid_visible`.
- Há ouvintes de teclado em `window`/`document`: com várias cópias, cada tecla dispararia em todas.
- Cada gráfico busca velas e atualiza a cada 30s, além do preço ao vivo.
- Troca de ativo ou tempo gráfico recria o gráfico (`dispose()` + `init()`).

## Riscos

- **Não basta renderizar 6 `ChartView`.** É preciso separar o painel (canvas, dados, desenhos) da casca (barra de ferramentas, boleta, modais, atalhos).
- **Limite da MetaAPI.** A conta é compartilhada com o motor e tem limite de requisições (teto de 5 simultâneas de histórico). Seis painéis precisam de fila única, cache por ativo+tempo gráfico e cargas escalonadas.
- **Histórico de bugs frágeis** no mesmo arquivo: desenhos sumindo ao trocar tempo gráfico, linha de posição sumindo, gráfico em branco, tela cheia desenquadrada. Ver `SESSAO_*GRAFICO*.md`.
- Ordem na boleta saindo no ativo errado: o painel ativo precisa ser inequívoco.

## Etapas sugeridas

1. Separar o painel da casca, mantendo 1 gráfico idêntico ao de hoje.
2. Estado por painel e painel ativo.
3. Layouts (2, 4, 6), maximizar e persistência.
4. Fila e cache de dados compartilhados.
5. Sincronização opcional e celular.

## Critérios de aceite

- Com 1 painel, nada muda em relação ao gráfico atual.
- 6 painéis carregam sem tela em branco; falha em um não derruba os outros.
- Desenhos e indicadores de um painel não aparecem em outro e sobrevivem a trocar tempo gráfico, trocar de seção e recarregar.
- Atalhos, desenhos e boleta agem somente no painel ativo.
- Testado no navegador, com tema, tela cheia e redimensionamento, antes de declarar pronto.
- Deploy testado no endereço da branch `dev`, nunca em URL com hash.
