# Sessão 30/11 19:36 a 01/12 ~10:30 (BRT): monitoramento de 5 em 5 min da LLM

Resumo, não é transcrição. Tudo em DEMO. **Esta sessão não alterou código, `.env` nem reiniciou o motor**:
só leu log, código e banco. Correu em paralelo com outra(s) sessão(ões) do Cleber; ver também
[SESSAO_2026-11-30_NOITE_LLM_SEM_ENTRADAS_E_TROCA_PARA_NVIDIA.md](SESSAO_2026-11-30_NOITE_LLM_SEM_ENTRADAS_E_TROCA_PARA_NVIDIA.md).

## Pedidos do Cleber, em ordem
1. Observar por que a LLM não abria posições e reportar de 5 em 5 min (a mensagem veio cortada em "Também segue na"; o resto não foi informado).
2. Desarmar o monitoramento (feito: cron `67919d50` cancelado).
3. Registrar esta sessão em `.md`.

## Linha do tempo

| Horário | O que aconteceu |
|---|---|
| 19:36 | Motor no Ollama `qwen35-trading-48k`, sem posição. Recusas anteriores: virada do dia do MT5 (18:30-19:30), reversão sem confirmação, alvo além da resistência. |
| 19:45-19:50 | EURUSD venda recusada 2x (candle de confirmação; lateral com 1 fator). Ciclo 1 levou ~17 min. |
| 19:00-20:09 | Índices e ouro parados (pausa diária da corretora); voltaram sozinhos. |
| 20:19-20:33 | Ollama estourou 5 min por tentativa, 4 vezes seguidas. Nenhuma decisão. |
| 20:36 | Outra sessão trocou para NVIDIA (`nemotron-3-ultra-550b`) e reiniciou. |
| 20:43 / 20:51 | US2000 comprado 2x (mesmo ativo; teto era 5 por símbolo). |
| 21:02 | Outra sessão baixou o teto para 1 por ativo (`5252ffd9c`). |
| 22:51-23:15 | BTCUSD venda, stop, -US$ 16,83. |
| 04:34-08:12 | BTCUSD compra pela jogada `FOMC_BTC_PLAY`, risco ~US$ 45; saiu em stop protegido, +US$ 21,60. |
| 05:18-08:53 | UK100 -US$ 8,33; EURUSD -US$ 4,88; SPX500 +US$ 1,10. |
| 06:15 | Reinício por outra sessão (`da73f2a1c`). |
| 09:57-10:21 | Sem entrada; sem posição aberta. |
| 10:27 | Motor reiniciado por outra sessão, já com `FOMC_BTC_PLAY_ENABLED=false` no `.env`. |

## Resultado (conferido em `ai_trades`)
7 operações fechadas, 4 com ganho, líquido **-US$ 3,91**. Sem a operação `FOMC_BTC_PLAY`: -US$ 25,50.
Amostra insuficiente para julgar o modelo ou o método.

## Resposta à pergunta "por que não abre"
- Antes das 20:36: travas de entrada, janela da virada do dia, mercado parado e depois o modelo local sem responder.
- Na NVIDIA: o motor abre. As recusas mais comuns foram rompimento sem candle fechado, reversão sem padrão
  de candle, resistência perto demais para o alvo e lateral com poucos fatores. A contagem não foi tabulada.

## Achados
1. **`FOMC_BTC_PLAY`** (criada para 16/09) ficou ligada por padrão: stop/alvo fixos de 1.500 pontos, pula cesta,
   teto de alvo por suporte/resistência e confluência multi-timeframe. Desligada depois por outra sessão.
   O padrão no código (`config.ts`) é ligado quando a variável não existe: apagar a linha do `.env` religa.
2. Risco por operação muito acima do esperado: ~US$ 16 (venda de BTC) e ~US$ 45 (FOMC) sobre US$ 100; risco
   aberto somado chegou a ~US$ 69. `.env` tem `MT5_MAX_RISK_PCT_PER_TRADE=0.03` e entradas arriscaram ~8%;
   a causa não foi investigada.
3. Limite de perda diária só vale em conta real (decisão de 30/11), então não segurou nada na DEMO.
4. O fechamento pela IA está suspenso desde 11/09 e ela insistiu dezenas de vezes, gastando ciclo.
5. A trava de rompimento parece contornável reenviando com outro `setupType` (US2000 20:43).
6. O raciocínio da IA teve afirmações falsas (ex.: cruzamento de estocástico inexistente). O validador pegou
   algumas e, quando abortava, deixava passar. Outra sessão mexeu no validador (`e523bf73e`/`d2b345abe`); efeito não conferido.
7. NVIDIA instável: dezenas de timeouts (45 até 06:15, mais 24 até 10:21) e alguns 429, sempre com retomada.
8. Os avisos de 5 min acumularam e chegaram em lote várias vezes (causa não confirmada).

## Erros meus nos relatórios (corrigidos durante a sessão ou aqui)
- Lista de cotações paradas saiu confusa às 19:45.
- Disse que o desenho previa 1 posição por símbolo; o código tinha 5.
- Disse que o validador na prática não filtrava; ele barrou entradas em seguida.
- Às 10:21 disse que a jogada do FOMC seguia ligada; foi desligada antes das 10:30 por outra sessão.

## Pendências
- Investigar o teto de risco por operação (achado 2).
- Decidir sobre a brecha do `setupType` (achado 5).
- Decidir se o Super VL vira modelo principal.
