# Congelamento da IA em conta real — 2026-12-17

## Ponto de congelamento
- Data/hora: 2026-12-17, ~21:40 BRT (motor reiniciado às 21:33 BRT).
- Commit de referência: `2aeda8233` (`feat(motor): IA opera independente de posicoes manuais do Cleber`).
- Alterações **não commitadas** presentes no motor congelado:
  - `llm-active-brain/src/symbolTradeCooldown.ts` (novo): pausa de 15 min por símbolo após recusa `TRADE_RETCODE_TRADE_DISABLED` (só ordem real).
  - `llm-active-brain/src/tools.ts`: pula símbolo em pausa no ramo LIVE de `open_position` e marca a pausa na recusa.
- Sessão: `9891addd-7c2e-470d-a954-784b4fa7c198`, `RUNNING`, `execution_mode = LIVE`.

## Configuração congelada (`.env`, sem segredos)
- Execução real: `MT5_LIVE_EXECUTION_ENABLED=true`, `MT5_TRADING_ENABLED=true`.
- Modelo: `LLM_PROVIDER=ollama`, `LLM_MODEL=qwen35-trading-48k`, `LLM_MAX_TOKENS=12288`.
- Risco: `MT5_MAX_RISK_PCT_PER_TRADE=0.10`, `MT5_HARD_RISK_USD=9`, `MT5_MAX_LOTS=0.02`, `MT5_LOT_MULTIPLIER=2.7`.
- Confiança mínima: `MT5_MIN_CONFIDENCE=75.01`.
- Saídas: `MT5_BREAKEVEN_TRIGGER_R=0.5`, `MT5_TRAIL_ATR_MULTIPLIER=1.6`, `MT5_MIN_RR_AFTER_SR_CAP=1.0`.
- Mesa e expansão: `MT5_DESK_MODE=off`, `MT5_LLM_ONLY_TEST=false`, `MT5_EXPANSION_LIVE=false`.
- Cesta e sessão: 7 ativos (SOLUSD, XETUSD, EURUSD, NAS100, SPX500, GER40, XAGUSD), `allocatedCapitalUsd=50`, `riskPerTradePct=10`, `dailyLossLimitPct=5`, `cadence=AGRESSIVA`, `timeframe=15m`, `targetPoints=POUCOS`.

## Janela de teste
- Conta: a conta real conectada (Infinox), US$ 50 alocados.
- Conta apenas trades **da IA em real** com `broker_position_id` não nulo, sem operações manuais (`ai_reasoning` começando com "Ordem aberta fora da plataforma") e sem demo.
- Começa no ponto de congelamento. Nada antes dele conta.

## Regras, escritas antes dos dados
1. **Nada muda** na entrada, saída, modelo, cesta ou configuração durante a janela. Exceção única: correção de falha de infraestrutura (feed, crash, ordem fantasma), que é registrada com data, causa e commit.
2. **Rodada de 10:** ao fechar 10 trades reais da IA, avaliar líquido e acerto. Passa se o líquido for positivo **e** o acerto ≥ 60%. Não passar significa revisar, não ajustar sozinho.
3. **Nenhuma afirmação de desempenho com menos de 40 trades reais fechados.** Antes disso, o dado é indício.
4. **Parada de perda:** se a soma líquida da janela chegar a −US$ 5 (10% dos US$ 50 alocados) ou houver 5 perdas seguidas, a IA é pausada pelo painel e o caso volta para revisão.
5. **Vigilância de entrada:** se não houver nenhuma tentativa ou entrada real em 15 minutos dentro do horário de operação, o caso é investigado e registrado.
6. **Controle só pelo painel:** ligar, desligar ou reiniciar a IA é feito pelo painel do usuário, não por shell.

## Registro
- Cada entrada real da IA: horário, símbolo, lado, motivo, resultado líquido e se bateu stop, alvo ou foi fechada.
- Relatório separado: IA real × IA demo × manual real. Só IA real conta para o desempenho da IA.

## Status
- Congelado em 2026-12-17. Nada foi commitado. Os commits e a revisão dos critérios dependem da sua decisão.
