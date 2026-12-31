# Conversa 2026-12-19 — Correlação BTC x índice, US200 na cesta, Matriz de Correlação e capital do BTC

Sábado, 19/12/2026 (noite, horário de Brasília). Conversa com o Cleber, no modo DEMO.

## 1. Pedido inicial: correlação BTC x US200 "agora"

- Pedido: correlação entre o US200 e o Bitcoin neste exato momento.
- Achado: o índice estava fechado (sexta 21:00 UTC até domingo à noite). Não existe correlação "ao vivo" para medir fora do pregão.
- Feito: correlação histórica por retornos horários (BTC da Binance, índice do Yahoo), janela de 9/11 a 18/12.
- Resultado da primeira resposta (depois revisado, ver seção 3):
  - Russell 2000 (^RUT): r ≈ +0,11 (30 dias, horário).
  - S&P 500 (^GSPC): r ≈ +0,24 (30 dias, horário).
- "US200" não existe no catálogo da corretora. O equivalente no projeto é `US2000` (Russell 2000). O Setup e o motor usam esse nome.

## 2. "O US200 tem que estar na cesta"

- Cleber afirmou que o US200 é ativo importante (empresas menores e de crescimento, mercado americano) e que tem que estar operando.
- Verificado:
  - `US2000` já está na lista de operáveis do motor (`llm-active-brain/src/assetBasket.ts`, `MT5_ASSET_BASKET`) e na lista do Setup (`src/app/config/llmBrainBasket.ts`). Foi operado na conta real em 17/12.
  - A cesta salva em `ai_user_config` (18/12) não tinha `US2000`. Nenhuma alteração foi feita nela.
- Cleber depois corrigiu: o índice estava fechado no momento do teste, e hoje é só moeda. Ele não quer mudar a cesta agora.
- Nada foi alterado na cesta.

## 3. Revisão da correlação (pedido: "reveja isso")

Erro da primeira resposta: usei só barras horárias dentro do pregão americano. Isso deixa de fora o período em que o BTC negocia e o índice não, e a medição fica frágil.

Números revisados (BTC Binance, 9/11 a 18/12):

| Medida | Russell 2000 | S&P 500 |
|---|---|---|
| Fechamento a fechamento, 28 dias (BTC no mesmo instante) | r ≈ +0,54 (IC95% ≈ +0,20 a +0,76) | r ≈ +0,56 (IC95% ≈ +0,23 a +0,77) |
| Horário, dentro do pregão (BTC da Binance) | r ≈ +0,11 | r ≈ +0,24 |
| Horário, dentro do pregão (BTC do Yahoo, corrigido +1h) | r ≈ +0,13 | r ≈ +0,25 |
| Janelas móveis de 10 pregões | de +0,14 a +0,83 | de +0,13 a +0,86 |

Conclusões:
- Diária: correlação moderada e positiva, mas instável e com só 28 observações.
- Horária: fraca.
- Checagem de fonte: BTC Binance x Yahoo no mesmo candle diferem em média 0,11%. A série do BTC é consistente.
- Não há correlação medível "agora": o índice só reabre domingo à noite.

## 4. Matriz de Correlação Inteligente (dashboard)

Cleber mostrou o painel: "2 selecionados • 7 filtrados • 2 sem dado real agora (US30, MSFT)". Pediu para investigar e colocar a matriz para funcionar, com a seleção US30, US2000 e BTC. Depois ele disse: "só investigue a matriz e coloque ela para funcionar."

Causas encontradas:

1. **US30 marcado como sem dado:** a rota de candles (`/mt5-candles-history`) devolve dado real para US30 (HTTP 200, 85 candles, 1D), mas leva 8 a 9 segundos. O componente desistia de cada símbolo em 10 segundos (`withTimeout`), e com 8 buscas em paralelo na conta MetaAPI compartilhada muitos estouravam. Medido: US2000 em 8,7 e 9,3 segundos; SPX500 em 2,9 segundos (sem concorrência).
2. **MSFT e AAPL sem dado:** a rota responde 502 ("MetaAPI falhou após 3 tentativas"), mesmo sem concorrência. Provavelmente a corretora não oferece essas ações nesta conta. Não confirmado pela lista de símbolos.
3. **Correlação índice x BTC perto de zero (bug de alinhamento):** as velas diárias dos índices abrem às 21:00-22:00 UTC do dia anterior (meia-noite do servidor da corretora). As do BTC abrem à meia-noite UTC. A matriz usava a data UTC da abertura, então comparava o índice de um dia com o BTC do dia anterior. Medido (84 dias):
   - Chave antiga: US30 x BTC = −0,05; US2000 x BTC = −0,16.
   - Chave corrigida (+3h ou +24h): US30 x BTC = +0,45; US2000 x BTC = +0,40.
   - US30 x US2000 = +0,85 (ambos são índices, então não mudava com a chave).

Correções aplicadas em `src/app/components/dashboard/CorrelationMatrix.tsx` (não commitado):
- Limite por símbolo de 10 s para 45 s; concorrência de 8 para 4.
- Motivo legível por símbolo: "demorou mais de 45s" ou "a corretora não devolveu histórico (símbolo pode não ser oferecido nesta conta)". Mostrado no cabeçalho, no aviso e no tooltip da etiqueta.
- Se uma busca falha, a matriz usa a última série real obtida e mostra a hora dela ("com último dado real"), em vez de apagar o ativo.
- Atribuição de cada vela ao dia em que ela majoritariamente está (abertura + 12 h), que corrige o desalinhamento de dia.
- `tsc --noEmit`: nenhum erro no arquivo alterado. O projeto tem outros erros de tipo que não são desta mudança (contagem total 556 nesta execução).

Não verificado: o dashboard logado não foi aberto na tela. Falta conferir US30, US2000 e BTC no painel.

## 5. Navegador de ativos: "BTC capital insuficiente, mín. ~$94"

- Cálculo: BTCUSD tem lote mínimo 0,01, contrato 1 e alavancagem 5×. Com BTC a $47.143, margem mínima ≈ 0,01 × 47.143 ÷ 5 = $94,3. O cálculo está correto.
- O aviso aparece quando `allocatedCapital` (Capital para IA) é menor que $94,3.
- Causa: a configuração salva em `ai_user_config` tinha "Capital para IA" = **60** (última gravação às 22:30 UTC de hoje). O painel mostrava $112,48 de poder de compra, que é o saldo da conta, não o capital alocado. Cleber tinha alocado $112,57.
- Não se sabe o que gravou o 60. Uma hipótese é uma aba antiga do app salvando a configuração inteira por cima. Não verificado.
- Ação feita: a pedido do Cleber, `allocatedCapital` foi trocado de 60 para 112,57 por SQL direto no registro do usuário (updated_at 22:33:55 UTC). Confirmado por leitura.
- Depois Cleber disse que salvou de novo pelo painel e que "o que tem que valer é o setup do meu painel". Não alterei mais a configuração.
- Leitura posterior: a última gravação no banco continuava sendo a de 22:33:55 UTC (a minha). Ou seja, o salvamento do painel não chegou ao banco, ou foi idêntico. Pedido ao Cleber para conferir no painel, após recarregar a página, se o valor ainda aparece como 112,57.
- Cleber confirmou que está no modo DEMO. O capital da IA é virtual e a conta real de US$50 não foi tocada.

## 6. Pendências

- Cleber conferir no dashboard logado a matriz com US30, US2000 e BTC (depois de recarregar a página).
- Cleber decidir sobre MSFT e AAPL: retirar das listas padrão e dos presets, ou manter como "sem histórico na corretora".
- Confirmar que o "Capital para IA" do painel foi gravado no banco (a leitura atual mostra a minha gravação de 22:33:55 UTC).
- Commit das mudanças em `CorrelationMatrix.tsx`: pendente de autorização do Cleber (regra do projeto: Claude não faz commit sozinho).
- Não houve reinício do motor nem alteração da cesta.

## Observações de método

- Correlação diária com 28 a 84 observações tem intervalo de confiança amplo. Não tirar conclusão de janelas curtas.
- Horário x diário dão números diferentes porque o horário ignora o período em que o BTC negocia sozinho. Para comparar BTC com índice, o diário alinhado é a medida mais justa.
- Dado da corretora é tratado como fonte real. Nada foi fabricado. Quando a corretora não devolve dado, a matriz mostra o motivo.
