# Sessão 2026-12-01 (noite): B3 via Terra, restart da LLM e checagem de seletividade

## 1. B3 (mini índice WIN e mini dólar WDO) pela Terra Investimentos

**Estado anterior (mesma sessão, antes da pausa):**
- Genial descartada: não tem MT5 demo e diz que login/senha são "pessoais e intransferíveis" (risco para usar MetaAPI).
- Terra escolhida. A MetaAPI reconhece o servidor `TerraInvestimentos-PRD`. O site da Terra diz que o MT5 pode ser contratado em real ou demo, com futuros da B3. Zero corretagem via RLP com mínimo mensal de operações. O FAQ chama o MT5 de "sem sincronismo", o que precisa ser esclarecido.
- Já está no código (commit `96084d038`):
  - `llm-active-brain/src/b3/contracts.ts`: base de contratos WIN/WDO (valor do ponto, tick, código, vencimento, rolagem, resultado em BRL). **Falta:** a lista de feriados da B3. O Cleber disse "agora não". As regras de vencimento vieram do conhecimento do modelo e precisam ser confirmadas com a conexão real.
  - `llm-active-brain/scripts/b3-contracts.test.ts`: testes (passam).
  - `llm-active-brain/scripts/b3-connection-check.ts`: teste de conexão **somente leitura** (conta, símbolos, especificação, preço, candles). Não envia ordem e ainda não rodou contra uma conta real.

**Atualização desta noite:** o Cleber abriu e validou a conta na Terra.

**Esclarecido:** a Terra não fornece "chave de API" própria. O caminho é MT5 da Terra → MetaAPI.

**Próximos passos do Cleber:**
1. Perguntar à Terra:
   - Permite usar o login do MT5 na MetaAPI (nuvem, robô)? (Pergunta decisiva.)
   - Existe demo com WIN/WDO? Qual o servidor?
   - O que significa "sem sincronismo"?
   - Qual o custo do MT5 real e em que condições ele fica zerado?
2. Contratar o MT5 demo.
3. Adicionar a conta na MetaAPI, digitando a senha só lá.
4. Mandar o **ID da conta na MetaAPI** (nunca senha ou token no chat).

**Próximo passo do Claude:** rodar
`B3_METAAPI_ACCOUNT_ID=<id> METAAPI_TOKEN=<token> npx tsx scripts/b3-connection-check.ts`.
Depois, adaptar o motor em um módulo separado: BRL, horário de pregão, feriados, fechamento no fim do dia e rolagem. Nada disso mexe no motor DEMO atual.

**Se a Terra negar a MetaAPI:** a alternativa é rodar o MT5 num PC ou VPS do Cleber com uma ponte local.

## 2. Restart da LLM (pedido do Cleber)

- O `./restart.sh` rodou às 20:07 BRT de 01/12.
- O processo antigo (PID 68605) foi encerrado. Ficou 1 processo novo (PID 87209).
- O ciclo 1 subiu normalmente e o canal `turbo-main-channel` ficou SUBSCRIBED.
- O restart sobrescreveu o `llm-brain.log`, então o histórico longo foi perdido. Sobraram só os backups `.antes-*`.

## 3. A LLM está seletiva por falta de oportunidade ou por problema?

**Conclusão: falta de oportunidade e vetos de método, não bug.** A amostra é curta: os ciclos 1 a 3 após o restart e cerca de 11 ciclos do log `llm-brain.log.antes-po3-0112-1450`.

**Mercado no ciclo 2:**
- Sessão ROLLOVER, volume baixo e ranges estreitos.
- HMM em CONSOLIDACAO_BAIXA_VOL em 7 de 8 ativos.
- BTCUSD: a 1H indica ALTA, mas a expansão de baixa no 15m e o PO3 (DISTRIBUICAO, lado VENDA) indicam o contrário.
- XETUSD: tinha o melhor SHORT, mas a 1H estava INDEFINIDO. O ROMPIMENTO foi bloqueado porque o candle não tinha fechado além do nível.
- Índices e EURUSD: estocástico contra o lado da 1H, ou MACD perdendo força.

**Vetos mais frequentes (log anterior):**
- Alvo maior que o espaço até o suporte/resistência real (XAUUSD e SPX500, com o nível a 0,14%–0,5%).
- Estocástico rápido em exaustão contra a entrada (US2000 a 98,6; UK100 a 96,2).
- Rompimento sem candle fechado além do nível (8 ocorrências).
- Poucos fatores para entrar contra a tendência.

**Problemas reais, mas secundários:**
1. O validador semântico recusou 1 entrada: o texto dizia "tendência ALTA" e o dado dizia LATERAL. Se isso se repetir, perdemos entradas por causa da redação.
2. O `streamingTicks` alterna entre CHANNEL_ERROR e SUBSCRIBED, e o `spreadCollector` dá timeout. Os preços continuam frescos (tick de 0,5–6 s, nenhum `stale`), então isso não afetou as decisões.
3. Erros 429: 16 no log anterior e 9 no atual. Nenhum "fetch failed".

**Pendente:** contar os vetos numa janela maior (horas, incluindo o pregão de NY) via `ai_brain_activity_log`, para julgar se há excesso de seletividade.

Nenhum código foi alterado nesta parte. Não há commit a fazer, exceto este arquivo.
