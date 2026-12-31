# Sessão 2026-12-29: por que a IA não abre no real

## Causa provada
A Infinox recusa ordem automática na conta: `TRADE_RETCODE_SERVER_DISABLES_AT` (10026, "Autotrading disabled by server").
- 29/12 12:44 BRT: compra de US30 enviada pela LLM, recusada (log do motor e function_logs).
- 28/12: 38 recusas, 14:21 a 22:37 UTC, em BTCUSD, NAS100, UKOUSD, SOLUSD, SPX500, US2000. 17 a 20/12: TRADE_DISABLED (10017).
- Já houve ordem automática aceita: 11/09 (3, da LLM) e 03-04/11 (3, boleta). `tradeAllowed=true` não prova robô liberado.
- Nenhuma trava de julgamento separa REAL de DEMO (`MT5_LIVE_SAME_AS_DEMO` padrão true).

## Infinox
- Site: aceita EA e scalping. Contrato INFINOX Global Limited (Anguilla, 27102026V2), Anexo 4: automação só com autorização
  por escrito. Não sabemos qual entidade é a contratante da conta. Pedir liberação E autorização por escrito.
- Rascunho de e-mail no Gmail do Cleber (não enviado por mim). Chat ao vivo no site.

## Mudanças
- `symbolTradeCooldown.ts` / `tools.ts`: 10026 pausa a conta inteira e testa de novo sozinho (60 min, `MT5_AUTOTRADING_BLOCKED_COOLDOWN_MS`).
- `.env`: NVIDIA `nemotron-3.5-super-vl` no lugar do Ollama; risco segue o de 12/11. Backup `.env.bak-20261229-pre-nvidia-real`.
- `METODO_OPERACIONAL.md`: 29 KB para 6 KB. Backup `METODO_OPERACIONAL.bak-20261229-pre-resumo.md`.
- Motor reiniciado 12:50 no real. Ciclo 1: menos de 5 min, 2 a 20 s por passo, sem entrada.

## Pendências
1. Infinox liberar a conta.
2. Prompt (`agent.ts`) manda recusar confiança < 75%, mas o gate do `.env` é 0. A IA citou isso para não entrar.
3. Segurança no real: timeout no envio pode deixar posição real fora do banco; stop/alvo são recalculados pelo preço de
   preenchimento só no banco (a corretora fica com os originais).
4. 12/11 não prova vantagem: 14 operações, BTCUSD = 89% do lucro. DEMO: -35,83 (28/12) e -43,28 (29/12).

---

# Parte 2 (29/12, 13h às 14h): motor, preço x MetaTrader e queda da conexão

## Motor
- Exigência de 75% de confiança saiu do texto que a IA lê (o gate do `.env` já era 0).
- Ordem real sem resposta: cada ordem leva etiqueta única; o motor procura na conta e um vigia registra a que ficou fora
  do banco. Só vale para ordem da IA, nunca para posição manual. Stop/alvo gravados são os da corretora.
  (`liveOrderRecovery.ts`, `liveExecution.ts`, `index.ts`, `tools.ts`.) Testada só a lógica, sem ordem real.
- Reiniciado 13:01 no real. A IA enviou venda de US2000: recusada pela Infinox (10026). SPX500 e NAS100 foram segurados
  pela pausa de 60 min. **Falta só a Infinox liberar**, pelo que foi encontrado.
- Commit `aa386ef8c`.

## Preço diferente do MetaTrader
- Causa principal: no BTCUSD o preço vinha da Infinox e as velas da Binance (~US$ 25 de diferença).
- Correção (`brokerPriceMode.ts`, `market-service.ts`, `ChartView.tsx`): com conta real, velas, preço e variação saem da
  Infinox. Demais criptos com CFD na Infinox: sempre. Gráficos em segundos seguem com velas da Binance.
  Compilou e passou nos testes; **não conferida na tela**.
- Atraso: a conta MetaAPI envia preço a cada 2,5 s. `RELAY_QUOTE_INTERVAL_MS` 0 e 250 não tiveram efeito (17 e 16
  atualizações em 45 s, contra 17). Voltou a -1.
- Receber cada variação (intervalo 0) exige **4 resource slots pagos**; a conta tem 1. Decisão do Cleber.
- Medir: `node streaming-relay/scripts/price-age-probe.cjs 45000` (raiz do projeto).
- XETUSD sem atualização ao vivo: causa desconhecida.

## Incidente: conexão da conta caiu
- Claude mudou o intervalo da conta de 2,5 para 1 s (valor não combinado com o Cleber). A reconexão falhou com "not able to
  connect to your broker using credentials provided". Voltar a 2,5 s deu o mesmo erro.
- Desconectada de ~13:19 até algum momento entre 13:22 e 13:40; voltou sozinha, com a mesma senha. Origem da recusa
  desconhecida (Infinox ou MetaAPI).
- **Lição: não alterar nem redeployar a conta MetaAPI com posição real aberta.** Script: `streaming-relay/scripts/set-quote-interval.cjs`.

## Infinox: mensagem para o chat (não enviada pelo Claude)
Só o e-mail de 28/12 foi enviado, sem resposta encontrada. Chat: https://infinox.com/global/en/contact (ícone no canto
inferior direito; pedir atendente humano). Ver também "Suporte" (aviso com 12) e "Mensagens" na área do cliente.

**Português**

> Olá. Minha conta MT5 real 87026945 (servidor InfinoxLimited-MT5Live) aceita ordens manuais, mas recusa todas as ordens
> automáticas com o erro 10026, "Autotrading disabled by server". Isso ocorre desde 28/12/2026, em vários ativos. Enviei um
> e-mail em 28/12 e não tive resposta.
>
> Peço, por favor:
> 1. Habilitem Expert Advisors (negociação automatizada) nesta conta.
> 2. Confirmem por escrito que a negociação automatizada, inclusive via API (MetaAPI), está autorizada na minha conta.
> 3. Se houver alguma pendência ou restrição, me digam qual é e como resolver.
> 4. Me informem o número do protocolo deste atendimento.

**Inglês**

> Hello. My live MT5 account 87026945 (server InfinoxLimited-MT5Live) accepts manual orders but rejects all automated orders
> with error 10026, "Autotrading disabled by server". This has been happening since 28 December 2026 on several symbols. I
> sent an email on 28 December and have had no reply.
>
> Please:
> 1. Enable Expert Advisors (automated trading) on this account.
> 2. Confirm in writing that automated trading, including via API (MetaAPI), is authorised on my account.
> 3. If anything is pending or restricted, tell me what it is and how to resolve it.
> 4. Give me the ticket number for this request.

Se disserem que robôs já estão liberados: "O erro 10026 vem do servidor de vocês, não do meu terminal. Verifiquem a permissão
de Expert Advisors da minha conta e do meu grupo."

## Pendências
1. Infinox liberar a conta e autorizar por escrito (o motor testa sozinho, com até 1 h entre tentativas).
2. Conferir na tela o gráfico do BTCUSD contra o MetaTrader.
3. Decidir os 4 slots da MetaAPI.
4. XETUSD sem preço ao vivo.
5. Debate dos agentes, conselho e veredito do "CEO" sobre a configuração da LLM: pedidos em 29/12, não feitos.
