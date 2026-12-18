# Sessão 2026-12-02 (fim da manhã): IA cega por token inválido, risco opção A, MACD e termômetro

Resumo da conversa, não é transcrição. LIVE real na Infinox (US$53,77). Continua a [SESSAO_2026-12-02_TRANSICAO_REAL_POSICOES_LATENCIA_E_PESO.md](SESSAO_2026-12-02_TRANSICAO_REAL_POSICOES_LATENCIA_E_PESO.md).

## Pedidos do Cleber, em ordem
1. Verificar e baixar ao mínimo a latência dos dados que chegam à IA (rodando com dinheiro real).
2. Rodou o comando do secret e pediu conferência.
3. "8 ativos configurados, está carregado demais?"
4. "Termômetro de risco em 68% piscando, por quê?"
5. "A questão é de risco": adequar o risco, deixar o usuário tomar um pouco mais.
6. Perfil de renda variável: aceita oscilar até perder ~US$20-25 e depois recuperar.
7. Propôs stop ~US$15,24 / alvo US$16-30 / trava 25%. Escolheu a **opção A**.
8. "O motor para com 3 stops."
9. Corrigir índices sem MACD e o termômetro.
10. Perguntou se o MACD está sendo usado; achou estranho não abrir posição.
11. Salvar esta conversa.

## Achado principal: a IA estava cega
- O secret `METAAPI_TOKEN` do Supabase (`wyvdsxtcmizettljxtbg`) dava **HTTP 401**:
  - `/mt5-candles` devolvia candles `SIMULATED` (BTC a 96.000 com o real em 59.948). O motor recusa candle simulado, então MACD/estocástico/tendência chegavam `null`.
  - `/mt5-prices` devolvia 401 para os ativos MetaAPI (só BTC vinha, via Binance). XETUSD/XAGUSD chegavam com preço US$1.
- O relay de streaming tinha um token válido. O Cleber regravou o secret com ele:
  `supabase secrets set METAAPI_TOKEN="$(grep '^METAAPI_TOKEN=' streaming-relay/.env | cut -d= -f2-)" --project-ref wyvdsxtcmizettljxtbg`
- Conferido depois: candles reais (~0,3–2,9 s), preços sem 401.
- Índices seguiram sem MACD até o restart. Testado isolado, `getMacd` funcionava. Depois do restart os 11 ativos chegam com MACD e estocástico. Era resíduo do período cego.
- Achado menor, não corrigido: o relay às vezes envia o broadcast pelo REST em vez do websocket ("falling back to REST API", 85 vezes no `relay.log`). Corrigir exige restart do relay.

## Conta real bloqueada
`live_account_state.account_info.tradeAllowed = false`. Nenhuma ordem real sai até a Infinox liberar. **Pendente do Cleber**, com a corretora.

## Cesta
- O motor lê **11 ativos**, não 8: BTCUSD, EURUSD, NAS100, SPX500, XETUSD, US2000, XAUUSD, UK100, XAGUSD, UKOUSD, SOLUSD.
- O ciclo com 11 ativos levou ~8 min.
- Recomendado salvar de novo o Setup com os 8 desejados.

## Risco: opção A aplicada
Conta: saldo US$53,77.

| | Antes | Agora (opção A) |
|---|---|---|
| Risco por entrada | ~US$4,24 | **~US$10** |
| Alvo por entrada | ~US$7,90 | **~US$18** |
| Trava diária (Setup) | 5% (~US$2,65, menor que 1 stop) | **56% (~US$30 = 3 stops)**, o Cleber coloca no Setup |

- `.env` alterado: `MT5_MAX_RISK_PCT_PER_TRADE` 0.03→**0.069**, `MT5_HARD_RISK_USD` 8→**18.6** (ref 100), `MT5_TARGET_REWARD_USD` 5.5→**12.4**.
  - Backup em `.env.bak-20261202-pre-opcaoA`.
  - Log anterior em `llm-brain.log.antes-opcaoA-0212`.
- Restart feito (~10:45 BRT), com 1 processo só. O aviso de governança no boot (0.069 ≠ 0.03) é intencional.
- "Para no 3º stop" é feito pela trava diária em US$ (56%), não por contagem. `MT5_TRIAL_ABORT_CONSECUTIVE_LOSSES` segue 0: ele conta perdas seguidas e só pausa 60 min.
- Ressalvas registradas: o motor não tem edge comprovado, e mais tamanho multiplica ganho e perda. Pior caso aceito pelo Cleber: ~US$30 no dia.

## Por que não abre posição (ciclo 4, com dados completos)
A seletividade vem do método. Nenhuma recusa foi por risco ou trava diária:
- XAUUSD, UK100, XAGUSD e UKOUSD: esticados acima da SMA200, estocástico sobrecomprado, prata em choque de volatilidade.
- BTCUSD e XETUSD: divergência curto×longo, consolidação de baixa volatilidade.
- EURUSD: 4 tentativas, barradas por:
  - validador de contradição: escreveu "BAIXA" com o dado dizendo LATERAL;
  - rompimento sem vela fechada;
  - regra do lateral, que exige 2 fatores (havia 1).
- US2000 vinha de 2 perdas seguidas no mesmo lado. SPX500 não tinha sinal novo.

Afrouxar uma regra (ex.: 2 fatores no lateral) é decisão do Cleber: troca qualidade por quantidade.

## Termômetro de risco (68% piscando)
- **Causa:** `portfolio.equity` tem dois escritores (sessão demo e MT5) e alternava. A conta real estava sem perda nenhuma (patrimônio US$53,77 ≥ US$53 alocados).
- **Correção (só frontend):**
  - `TradingContext.tsx` expõe `liveAccountEquity`, vindo de `live_account_state`/MT5.
  - `MarketScoreBoard.tsx` usa esse valor quando `isLiveConnected`.
- `tsc`: 556 erros antes e depois (pré-existentes), nenhum novo.
- **Não testado na tela.**

## Pendente
1. Cleber: resolver `tradeAllowed: false` com a Infinox.
2. Cleber: colocar a trava diária em 56% no Setup (com 1 aba aberta) e salvar a cesta de 8.
3. Cleber: commit e push do termômetro:
   `git add src/app/contexts/TradingContext.tsx src/app/components/dashboard/MarketScoreBoard.tsx SESSAO_2026-12-02_*.md && git commit -m "fix: termometro de risco usa patrimonio real da corretora quando LIVE" && git push origin dev`
4. Na 1ª entrada, conferir no `[SIZING DEBUG]` se o risco ficou ~US$10 e o alvo ~US$18.
5. Opcional: corrigir o relay para mandar pelo websocket (sem fallback REST).
