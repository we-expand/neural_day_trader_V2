# Sessão 17/12/2026 — IA real (Infinox) e acompanhamento do motor

> Handoff para a sessão que vai acompanhar o motor. Estado no momento do corte: motor reiniciado às 18h25 BRT (PID 322), acompanhamento contínuo **pausado** a pedido do Cleber. Nada foi commitado.

## 1. Estado do motor agora

- Processo: `llm-active-brain`, PID 322, iniciado em 17/12 18:25:25 (BRT), pelo `restart.sh` (autorizado explicitamente pelo Cleber nesta sessão).
- Log: `llm-active-brain/llm-brain.log` (sobrescrito pelo restart).
- Log anterior guardado em: `llm-active-brain/logs_backup_pre_restart_20261217_182523.log`.
- Sessão ativa: `9891addd-7c2e-470d-a954-784b4fa7c198`, LIVE (conta real conectada).
- Verificado no log logo após o restart:
  - Adoção funcionou: duas posições reais de BTCUSD, que estavam abertas direto no MetaTrader, foram adotadas automaticamente:
    - broker `1258330408` → trade `ef112e4a-5e4d-41e1-af28-1a11dd242c42`
    - broker `1258330410` → trade `6c09a92f-339b-4d36-a09f-f1bb2eff85d1`
  - **Pendente:** confirmar no MetaTrader se as duas são do Cleber (se ele abriu só uma, a segunda pode ser duplicata).
- **Não verificado ainda** (o primeiro ciclo estava rodando, sem essas linhas no log no momento do corte):
  - leitura do briefing de mercado (`BRIEFING DE MERCADO`, `MACRO DO DIA`, `POSTURA`);
  - leitura de notícias (`Noticias novas`);
  - primeira tentativa de abertura (`TENTATIVA` / `open_position`).

## 2. O que foi feito hoje (código, ainda não commitado)

Arquivos alterados no working tree (`dev`):

| Arquivo | O que faz |
|---|---|
| `llm-active-brain/src/index.ts` | Reconciliação adota posição aberta direto no MT5 mesmo sem linha no banco (checagem ociosa a cada 60s, sem duplicar). Leitura falha nessa checagem não trava ordens. |
| `llm-active-brain/src/news.ts` | `newsReadOk(maxAgeMs)`: só libera abertura com leitura real de manchetes recente. |
| `llm-active-brain/src/tools.ts` | `open_position` exige notícia **e** briefing lidos nos últimos 15 min; teto de posições/ativos/grupo correlacionado ignora posições manuais (`countedPositions`); trava de empilhamento (máx. 2 na mesma direção quando o mercado tem maioria clara). |
| `llm-active-brain/src/nyOpenTrade.ts` | Abertura de NY com a mesma trava de notícia + briefing. |
| `llm-active-brain/src/neuralBridge.ts` | `ai_reasoning` na consulta de posições; `isExternalManualPosition()`. |
| `llm-active-brain/src/marketBriefing.ts` (novo) | Briefing por ciclo: movimento 1h/4h/dia por ativo, quem sobe/cai, movimento súbito (vela 15m), agenda econômica dos EUA (`getUsEconomicCalendar`, já existente), manchetes, **macro do dia** (meio do candle de ontem, UTC) e **postura** por amplitude. Cache 5 min. |
| `llm-active-brain/src/agent.ts` | Injeta o briefing no prompt de cada ciclo (também no ciclo de gatilho do vigia). |
| `src/app/components/trading/OrderTicket.tsx` (front) | Ramo LIVE da boleta: stop/alvo de cripto convertidos da base Binance para a base do MetaTrader (bid/ask no envio), com validação de lado e entrada gravada na base Binance. **Não testado na tela.** |

Commit sugerido (rodar pelo Cleber, não pelo motor):

```bash
git add llm-active-brain/src/marketBriefing.ts llm-active-brain/src/agent.ts llm-active-brain/src/tools.ts llm-active-brain/src/news.ts llm-active-brain/src/nyOpenTrade.ts llm-active-brain/src/neuralBridge.ts llm-active-brain/src/index.ts src/app/components/trading/OrderTicket.tsx
git commit -m "fix(motor/real): adoção de posição manual, trava de notícia+briefing na abertura, macro do dia, postura e empilhamento; boleta LIVE alinha cripto ao MetaTrader"
git push origin dev
```

Atenção: `git status` no início mostrava várias mudanças fora do escopo (dist/, supabase/.temp, reports/daily.log, muitos `CONVERSA_*.md`/`SESSAO_*.md` não versionados). Não incluir esses no commit.

## 3. Problemas conhecidos (abertos)

1. **Corretora recusa ordens real:** `MetaTrader recusou: Trade is disabled (TRADE_RETCODE_TRADE_DISABLED)` apareceu para BTCUSD (boleta manual) e para NAS100 (motor, 17h58). Causa provável do lado da corretora/conta (negociação desabilitada, senha de investidor, símbolo sem permissão de negociação). **Nenhuma abertura real sai enquanto isso persistir.** Checar no terminal MT5 e com a Infinox.
2. **Feed do BTC:** log `BTCUSD devolveu o MESMO preco (45952.53) 3x seguidas -- possivel feed travado`. Se persistir, o stop/saída da posição de BTC fica sem preço confiável.
3. **Queda de DNS no Mac (~18h):** `getaddrinfo ENOTFOUND <projeto>.supabase.co`. Durante a queda, a reconciliação e o watchdog de stop/alvo falharam. Estava normal no teste seguinte. Vale monitorar se volta.
4. **Modelo local (Ollama `qwen35-trading-48k`):** timeouts de conexão nos ciclos anteriores (tentativas 1/6 a 6/6). Modelo instalado e respondendo ao `/api/tags`.
5. **US30 ignorado:** "Setup configurou 8 ativo(s), mas 1 não existe em MT5_ASSET_BASKET (US30)". Cesta efetiva menor que a do usuário.
6. **Spread collector:** timeout (`The operation was aborted due to timeout`), não bloqueia o ciclo.
7. **Restart pelo painel não recarrega o processo.** Em duas tentativas, o PID não mudou (continuou 17h18). O restart só recomeça a sessão. Para carregar código novo, é preciso `restart.sh` (terminal), que o Cleber autorizou nesta sessão. Regra de memória "só pelo painel" continua valendo para os demais casos.

## 4. Riscos que o Cleber precisa saber

- **Posições manuais de BTC adotadas:** o motor passa a gerenciar essas duas posições (stop, alvo e saída pelo motor, se decidir). Quem decide fechar é a IA. Posição sem stop na corretora fica sob a checagem do motor.
- **Macro do dia não validado:** a regra do meio do candle de ontem (acima = compra, abaixo = venda) é leitura de contexto. **Não tem vantagem comprovada** neste projeto. Usa dia UTC; para índices e forex, o corte do dia do broker pode ser outro. Precisa de backtest antes de confiar.
- **Trava de notícia/briefing depende de leituras recentes.** Se o serviço de notícia ou os candles caírem, a IA **não abre nenhuma posição** até voltar. É o comportamento pedido, mas pode parecer que "a IA não faz nada".
- **Empilhamento:** o limite de 2 posições na mesma direção quando o mercado tem maioria clara é regra de julgamento, sem validação estatística.
- **Calendário econômico:** a afirmação anterior de que o motor não tinha calendário estava errada. Ele já tinha `getUsEconomicCalendar`; agora entra no briefing.

## 5. Próximos passos sugeridos (para a outra sessão)

1. Confirmar no MT5 as duas posições de BTC adotadas (`1258330408` e `1258330410`).
2. Acompanhar o log do PID 322: primeiro ciclo completo, linhas de briefing/macro/postura, leitura de notícia e primeira tentativa de abertura (`TENTATIVA`, `open_position`, `Execucao real falhou`).
3. Verificar a recusa "Trade is disabled" com a Infinox ou no terminal (negociação automática, permissão do símbolo, tipo de senha da conta).
4. Verificar se o feed do BTC voltou a atualizar.
5. Commit e push pelo Cleber (comando acima), depois do acompanhamento.
6. Backtest da regra do meio do candle de ontem antes de tratá-la como sinal.

## 6. Como ler o estado rápido

```bash
cd /Users/clebercouto/Projects/we-expand/Neural-Day-Trader/llm-active-brain
ps -axo pid,lstart,command | grep "src/index.ts" | grep -v grep
grep -i "BRIEFING\|MACRO DO DIA\|POSTURA\|Noticias novas\|TENTATIVA\|Execucao real\|recusou\|adotad\|CICLO" llm-brain.log | tail -30
tail -n 40 llm-brain.log
```

## 7. Velocidade da IA (pendente, cancelado nesta sessão)

- Medido no log anterior (4 ciclos): 8 chamadas ao modelo, 24 tentativas de `open_position` (quase todas recusadas pelas travas), 22 consultas de cotação, 6 `log_thought` longos, 3 timeouts do Ollama. Intervalo entre ciclos: 40 s.
- Alterado no working tree, **não está rodando** (precisa de restart): o briefing de mercado passou a ser atualizado em segundo plano (`kickMarketBriefing` / `cachedMarketBriefing` em `marketBriefing.ts`, usado em `agent.ts`). A trava de abertura continua exigindo leitura recente.
- Não alterado: `LLM_MAX_TOKENS=12288` (respostas longas; reduzir pode cortar a chamada de ferramenta), intervalo de 40 s entre ciclos, e a repetição de tentativas recusadas.
- Ganho não medido (o log não tem horário por chamada).
