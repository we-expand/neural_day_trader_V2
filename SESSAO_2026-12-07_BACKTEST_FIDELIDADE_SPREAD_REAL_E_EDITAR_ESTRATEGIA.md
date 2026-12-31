# Sessão 2026-12-07 (fim da noite): fidelidade do backtest, spread real e editar/excluir estratégia

Registro da conversa em ordem (resumido, não é transcrição literal).

## 1. "O backtest não está fiel: 4 trades em 6 meses"

Print: Couto 3, SPX500, 15m, 07/06 a 07/12, US$ 100, +0,28%, 4 trades, drawdown 0,06%.

Achados:
- A regra exigia dois cruzamentos de média no mesmo candle. Agora, com 2+ cruzamentos,
  a entrada vale no candle em que o conjunto se completa (`entryPasses`, `StrategyEvaluator.ts`).
- Max Drawdown mostrava a queda atual, não a maior (no print o certo era ~0,59%).
- Sharpe é por trade, não anualizado; com poucos trades não diz nada.

## 2. "Dá para copiar um backtest bom da internet?"

Com autorização, o `backtesting.py` foi instalado em pasta temporária e usado como juiz:
**429 de 429 trades iguais** (candle de entrada e saída, preços, direção), sem custo,
em SPX500 (Couto 3, Couto 4 e Couto 4 com stop curto). As regras foram escritas por mim
nos dois lados: valida a execução, não se a regra é a que o Cleber queria.
Candles sem duplicados, fora de ordem ou OHLC incoerente. Motor não foi trocado.
Outros projetos citados de memória, sem busca nova: Backtrader, vectorbt, Freqtrade,
NautilusTrader, LEAN, vn.py.

Ajuste extra: stop pulado por gap agora sai na abertura do candle (teste novo em `__validate__.ts`).

## 3. "Use o spread real"

O backtest cobrava ~9 pontos por operação no SPX500; o spread medido é 0,44.
Novo `services/risk/backtestCost.ts`: spread medido (mediana 7d) + folga de derrapagem
igual ao spread (provisão, não medida) + comissão publicada (SPX500 = US$ 10/ponto).
Total ~1,06 ponto. Sem amostra, cai na tabela fixa. A tela mostra o custo usado.

| Estratégia (6 meses, US$ 100) | Trades | Acerto | Final |
|---|---|---|---|
| Couto 3, só compra | 74 | 53% | 97,19 |
| Couto 3, compra e venda | 148 | 57% | 98,06 |
| Couto 4, só compra | 37 | 68% | 101,48 |
| Couto 4, compra e venda | 65 | 58% | 102,39 |

Uma amostra só; não prova que a Couto 4 ganha. Sem filtro de horário nesses números.

## 4. Botões Editar e Excluir

Na tela de configuração do backtest. Editar atualiza a própria estratégia; nas prontas
cria uma cópia (aviso quando stop/alvo não são em %). Excluir pede confirmação e só
existe para as do usuário. Editar uma estratégia usada pela IA muda o que a IA usa.

## Estado

Commits `115b942e8`, `b442d1652`, `bdc9b99fd`, já em `origin/dev`.
`npm run validate` e build passaram. O Cleber ficou de testar na tela.

## Pendente

- Testar: salvar a Couto 4 pelo Editar sem mudar (deve continuar uma só); Excluir;
  rodar a Couto 4 e ver "spread real medido" no alto do resultado.
- Boleta ainda calcula a comissão do SPX500 como US$ 1/ponto.
- Backtest não inclui swap; spread de 7 dias é aplicado ao período inteiro.
- Apagar `_tmp_e2e.mts` na raiz.
