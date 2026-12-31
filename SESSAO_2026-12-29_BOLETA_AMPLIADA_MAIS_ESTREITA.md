# Sessão 2026-12-29: boleta ampliada mais estreita

> Salvo em 2026-12-30, a pedido do Cleber. Marcação dada por ele: "Começamos em 62".

## Pedido

- "Conseguimos estreitar um pouco a nossa boleta do gráfico para que ela fique um pouco mais delicada, mas mantendo as mesmas informações?"
- Esclarecido no meio do trabalho: é a boleta **quando ampliada**.

## Contexto encontrado

- Em 17/12 o layout compacto do desktop já tinha sido revertido (`382bf2838`), e o celular manteve o tamanho compacto (`c7ecac5ab`). Por isso o ajuste foi moderado e manteve a estrutura (lista de tipos de ordem à esquerda, ficha à direita).

## O que mudou

Só `src/app/components/trading/OrderTicket.tsx`, modo expandido no desktop:

| Item | Antes | Depois |
|---|---|---|
| Largura total | 472 px | 388 px (cerca de 18% menor) |
| Coluna de tipos de ordem | 168 px | 146 px |
| Ficha | 300 px | 240 px |
| Borda externa | 2 px | 1 px |
| Campos e setas de volume | 32 a 36 px de altura | 28 px |
| Botões de compra e venda | 44 px de altura | 36 px |

- Letras menos pesadas, preço de referência menor e menos espaço entre os blocos.
- Posições e ordens pendentes quebram linha dentro do cartão. Antes, "Fechar posição" passava da borda e ficava cortado.
- Na edição de ordem pendente, "Cancelar edição" não fica mais espremido.
- Em Stop Limit, o texto dos botões de compra e venda ocupa duas linhas.
- Nenhuma informação ou botão foi removido. Lógica de envio de ordem intocada.
- Boleta recolhida sem mudança. No celular as medidas foram mantidas; a diferença é a quebra de linha nos cartões de posição e ordem.

## Verificação

- Componente real renderizado numa página de teste temporária, fora do repositório, com dados simulados: DEMO, LIVE, Stop Limit e edição de ordem pendente. Nenhuma ordem enviada.
- No caso Stop Limit com edição aberta, nenhum elemento passou da borda.
- `tsc --noEmit`: 556 erros antes e depois, nenhum em `OrderTicket.tsx`.
- O celular não foi renderizado no teste.

## Estado

- Commit `c7587d6aa`, já em `origin/dev`.
- **Pendente:** conferir na tela, no gráfico de verdade (exige login), no desktop e no celular. Usar o alias `dev`, não URL com hash.
- Para desfazer: `git revert c7587d6aa`.
