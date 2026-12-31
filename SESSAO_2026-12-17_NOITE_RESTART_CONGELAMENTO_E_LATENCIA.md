# Sessão 2026-12-17 (noite) — IA sem entrada real, restart, congelamento e latência

## Vigilância
- Nenhum monitoramento automático ficou armado. Não criei agendamento. As tarefas em segundo plano desta sessão terminaram todas.
- Verificação de 15 min pedida pelo Cleber: a checagem de 21:48 não foi feita dentro da sessão. Depois, o motor rodou 41 ciclos (até ~00:57 de 18/12). O resultado disso está na seção "Estado do motor" abaixo.

## Pergunta inicial
Por que a IA não opera em conta real (US$ 50, Infinox), se em demo ela tinha ~73–80% de acerto hoje.

## Causas encontradas
1. **Corretora recusa índices (específico do real).** SPX500 e NAS100 foram recusados com `TRADE_RETCODE_TRADE_DISABLED`. O motor marcava o símbolo como `marketOpen: true` (horário próprio, `isSymbolTradable`) e tentava de novo a cada ciclo. Causa exata não confirmada pela API: depende do modo de negociação do símbolo no MT5.
2. **Feed parado (GER40, UKOUSD).** Tick real porém obsoleto (horas). Bloqueio de entrada correto.
3. **Filtros de julgamento (iguais no demo e no real).** `ROMPIMENTO` sem candle fechado, `REVERSAO` com padrão no mesmo candle, confiança mínima 75,01 (`MT5_MIN_CONFIDENCE`).
4. **Trava de notícias/briefing.** Introduzida em `7890927c2` (18:25). Bloqueia a entrada quando a leitura não é recente. Após restart, travou várias vezes (10 ocorrências no log pós-restart).
5. **Modelo estoura o contexto.** Ciclo 1 terminou sem nenhuma ferramenta (`finish_reason=length`, ~48.900 tokens de prompt, `LLM_MAX_TOKENS=12288`). Afeta demo e real.
6. **Trava de perda diária de conta real (achado novo, ver abaixo).**

## Comparação demo × real (fonte: `ai_trades`, sessão `9891addd`)
| Grupo | Trades | Fechados | Ganhos | Líquido |
|---|---|---|---|---|
| IA em demo | 15 | 15 | 11 (73%) | +US$ 41,60 |
| Manual em real (Cleber) | 7 | 7 | 5 (71%) | +US$ 50,51 |
| IA em real | 0 | 0 | — | — |

A IA em real ainda não tem nenhuma entrada. Não existe desempenho real da IA para apresentar.

## Alterações feitas nesta sessão (NÃO commitadas)
- `llm-active-brain/src/symbolTradeCooldown.ts` (novo): pausa de 15 min por símbolo após recusa `TRADE_DISABLED`. Variável `MT5_TRADE_DISABLED_COOLDOWN_MS`.
- `llm-active-brain/src/tools.ts`: pula símbolo em pausa no ramo LIVE de `open_position`; marca a pausa na recusa. Import adicionado.
- `llm-active-brain/CONGELAMENTO_2026-12-17.md` (novo): congelamento da configuração e critérios.
- Type-check: 20 erros, mesma linha de base do projeto. Nenhum erro nos arquivos tocados.
- Motor reiniciado às 21:33 BRT via `restart.sh` (a pedido explícito do Cleber). Processo único confirmado.

## Latência medida (2 min, 286 amostras)
- Corretora → relay (MetaAPI): p50 2,2 s, p90 4,8 s. **É a causa do atraso percebido.**
- Relay → cliente: p50 0,22 s.
- BTCUSD (Binance direta): ~0,2 s relay → cliente.
- UKOUSD com p50 de 9.288 s: feed parado, não latência real.
- Não há correção de código no nosso lado para o trecho MetaAPI. Opções a decidir: trocar a fonte dos índices (como já foi feito para BTC) ou aceitar o atraso.

## Estado do motor (até ~00:57 de 18/12)
- 41 ciclos desde o restart (21:33).
- Tentativas em índices: NAS100 e SPX500 (lado COMPRA). Nenhuma entrada real.
- **Trava nova:** `Validação de risco: Limite diário de perda atingido: -78,20% (limite 5%)`. Aparece em 4 tentativas. O percentual não bate com o resultado real do dia (as operações manuais de BTC do dia somam perdas pequenas). **Possível erro de cálculo da validação de risco da conta real. Não investigado ainda.**
- Posição manual BTCUSD SHORT (`1258354367`), que estava sem stop, foi fechada manualmente às 23:32 UTC com −US$ 6,24.

## Congelamento
- Congelado em 2026-12-17 (~21:40 BRT). Commit de referência `2aeda8233` + as alterações não commitadas acima.
- Critérios em `CONGELAMENTO_2026-12-17.md`: rodada de 10 trades reais (líquido > 0 e acerto ≥ 60%); mínimo de 40 antes de qualquer afirmação; parada em −US$ 5 ou 5 perdas seguidas; alerta se 15 min sem tentativa.
- Só trades da IA em real contam. Manual e demo ficam fora.
- **Atenção:** a trava de perda diária (item 6) impede qualquer entrada real. Não é possível testar o congelamento enquanto ela estiver ativa.

## Pendências
1. Investigar a trava de perda diária da conta real (−78,20%): de onde vem o percentual e qual base usa.
2. Decidir a fonte de preço dos índices (latência de 2 s na MetaAPI).
3. Confirmar no MT5 o modo de negociação do SPX500 e do NAS100 (ou pelo Diário, código 10017).
4. Decidir o tratamento da notícia/briefing após restart (trava a entrada por até 15 min).
5. Conserto do contexto do modelo (ciclo sem decisão por truncamento).
6. Commit das alterações não commitadas, somente quando você pedir.

## Regras reafirmadas
- Nada de commit ou push sem pedido explícito.
- Motor reiniciado só com confirmação.
- Controle do motor pelo painel (no uso normal).
- Dado financeiro não se corrige com UPDATE silencioso.
