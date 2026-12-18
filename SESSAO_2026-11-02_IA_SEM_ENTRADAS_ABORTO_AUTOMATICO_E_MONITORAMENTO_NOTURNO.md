# Sessão 2026-11-01/02 — "A IA não abre posição": aborto automático do teste + monitoramento noturno

## Pedido do Cleber
Abriu uma posição manual, recolheu, e viu a IA "só olhando". Pediu que ela opere mais, no modo dele de operar.

## Causa raiz (confirmada no `llm-brain.log`)
O motor estava vivo e a IA **tentou abrir posição ao menos 8 vezes** (BNB, ADA, ATM, BTC), com leitura do método (estocástico cruzando, 1H a favor, MACD virando, volume). Todas recusadas por:

`TESTE ABORTADO AUTOMATICAMENTE: perda acumulada de $17.31 (limite $10.00 = 10% do capital) desde 2026-10-21T14:58:00Z`

- Regra pré-combinada em 20/10 (conselho + Cleber). Código: `getTrialAbortReason` em `llm-active-brain/src/neuralBridge.ts`; usada em `open_position` (`tools.ts`, ~linha 1275). Nunca é liberada por modo (só-LLM, veto, expansão): é proteção de capital.
- Três partes: (1) 3 perdas seguidas = pausa de 60 min; (2) E[R] médio < −0,3R após 10 entradas = trava; (3) **perda acumulada ≥ `MT5_TRIAL_ABORT_DRAWDOWN_PCT` × US$100 (capital de referência) = trava**.
- A soma é só das entradas **do motor** (`is_test_data=true`) abertas depois de `MT5_TRIAL_START_ISO`, com `net_pnl` já líquido de custo. **Não conta as operações manuais do Cleber.** É acumulado desde a data de início, não do dia.
- Só sai com nova data em `MT5_TRIAL_START_ISO` + restart (o motor parado não tem como recuperar sozinho).

## O que foi feito (decisões do Cleber)
1. **Novo período de teste:** `MT5_TRIAL_START_ISO=2026-11-02T01:58:00Z` (22:58 BRT de 01/11). Contador zerado; perdas antigas ficam só no histórico.
2. **Limite de perda acumulada 10% → 20%:** `MT5_TRIAL_ABORT_DRAWDOWN_PCT=0.20` (US$20 sobre US$100). Antes era o default de `config.ts:151` (0,10), sem linha no `.env`.
3. Motor reiniciado com `./restart.sh` (a pedido do Cleber, 3 vezes no total: após a data nova, após o limite, e pedido explícito). Sempre 1 processo ativo.
- Ambas as mudanças estão **só no `llm-active-brain/.env`** (fora do git). **Nada foi commitado.**

## Monitoramento noturno (a cada 30 min, 23:02 → 09:53 BRT)
Motor vivo o tempo todo, ciclo 1 → 302, nenhum `[TESTE-ABORTADO]` no período novo.

| Evento | Detalhe |
|---|---|
| BTCUSD LONG | aberta 23:11 BRT (modo expansão, 1H a favor), entrada 78.428,01, stop 77.549, alvo 79.436; seguia aberta às 09:53 |
| XETUSD LONG #1 | aberta ~00:00 BRT; **fechou no stop** (entrada 2.300,10 → saída 2.297,47, ~−0,11%): único trade fechado do período, perda pequena |
| XETUSD LONG #2 ("forte") | aberta 06:22 BRT, entrada 2.294,29, stop 2.245,39, alvo 2.317,30, conf. 82%; seguia aberta |
| Tentativas barradas | ATM SHORT (spread 4,4%), DOG SHORT (spread 1,47% pede stop 2,2% > teto 2%), BNB LONG (MACD 5m contra; 3 velas de baixa; Harami sem confirmação), ADA SHORT (spread 3,4%), validador semântico barrou afirmações que contradizem o dado (3×), regra de 1 posição por símbolo |

Em ~14 h: 3 aberturas, 1 fechamento (stop, perda pequena). P&L realizado do período ≈ pequena perda; **valor exato em US$ e P&L aberto das posições não foram consultados** (só leitura de log, sem query em `ai_trades`).

## Achados / pontos de atenção
- **Spread das altcoins barra a maior parte da cesta:** FIL ~15%, DOT ~9%, AVA ~6,4%, ADA ~3,3%, ATM ~4,4%, DOG ~1,5%. Teto de 5% para abrir e teto de 2% de stop-com-margem. Na prática só BTC, ETH, BNB (e às vezes DOG) são operáveis. Sugestão em aberto: tirar essas altcoins da cesta ou revisar o teto (decisão do Cleber).
- **NVIDIA instável por períodos:** timeouts de conexão, failover `super-vl` → `lightning` → `gpt-oss-20b` funcionando. Ritmo oscilou de 4 a 19 ciclos/30 min. As posições estão protegidas pelo stop mecânico (watchdog 5 s), que não depende do modelo. Se piorar, testar outro modelo da chave NVIDIA antes de cair pro Ollama.
- **Feed "repetindo preço"** (`mt5Broker ⚠️`) em DOT/AVA/ADA/FIL: altcoin parada fora de horário, sem consequência.
- **Fechamento discricionário da IA segue suspenso** (decisão do conselho de 11/09): quando a IA tentou fechar o BTC por conta própria, o código recusou e deixou o stop/alvo mecânico decidir.
- **Seletividade, não bug:** mercado de madrugada em consolidação de baixa volatilidade; as travas barraram entradas contra MACD, contra a sequência de velas e leituras erradas da IA. Saldo de ~14 h: 3 entradas. Meta de "operar mais" pode exigir afrouxar alguma trava específica; não foi feito (decisão do Cleber).

## Pendências
- Cleber decidir sobre cesta/teto de spread das altcoins e se quer afrouxar alguma trava (MACD 5m contra, sequência de velas).
- Conferir em `ai_trades` o P&L exato do período novo (`is_test_data=true`, `entry_time >= 2026-11-02T01:58Z`).
- Monitoramento de 30 em 30 min segue armado (próxima 10:24 BRT) enquanto a sessão estiver aberta.
- Nada commitado. Se quiser registrar no repo: só este `.md` (o `.env` não vai ao git).
