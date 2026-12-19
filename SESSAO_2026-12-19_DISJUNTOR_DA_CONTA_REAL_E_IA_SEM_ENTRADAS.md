# Sessão 2026-12-18 e 19 — IA sem entradas: DEMO sem travas, teto de risco e disjuntor da conta real

A parte de 18/12 está detalhada em [CONVERSA_2026-12-18_DEMO_SEM_TRAVAS_E_TETO_DE_RISCO.md](CONVERSA_2026-12-18_DEMO_SEM_TRAVAS_E_TETO_DE_RISCO.md). Aqui vai o resumo dela e tudo o que veio depois. Horários de Brasília.

## 1. Resumo de 18/12
- **Pergunta do Cleber:** a IA não abre posição por princípio ou por problema?
- **Decisão:** no DEMO não existem travas de julgamento ("O modo demo é para treinar... tem que andar"). A regra já existia (08/12) e tinha se perdido na volta de código de 15/12. Foi recolocada.
- **"Manter as duas":** ficam R:R mínimo de 1:1 e teto de US$ 7 por operação, no DEMO e no real.
- **"SIM!":** a conta real segue as regras do DEMO durante o treino (`MT5_LIVE_SAME_AS_DEMO`).

## 2. As 22 horas sem entradas (18/12 14:43 a 19/12 12:55)
350 tentativas, nenhuma posição aberta:

| Motivo da recusa | Vezes |
|---|---|
| Disjuntor da conta real desarmado | 184 |
| R:R abaixo de 1:1 | 123 |
| Saldo real não lido | 24 |
| Mercado fechado, cotação velha e outros | 19 |

- **Causa principal:** no ciclo 34, uma chamada a `/broker/execute` passou de 15 s. Qualquer demora, até em leitura, desligava a execução real até reiniciar o motor. A IA passou a ver "DEMO" com a corretora ainda conectada, e toda entrada era recusada.
- **Correção de um diagnóstico meu:** antes eu tinha apontado a leitura do saldo como o problema. Ela respondeu por só 24 recusas.
- **R:R:** 62 das 123 recusas foram no SOLUSD (alvo médio 0,62%, stop 1,35%). Hipótese não verificada: o alvo "Poucos pontos" do Setup é o que mais barra.
- 12:55: motor reiniciado com autorização; o disjuntor rearmou.

## 3. Conserto do disjuntor (autorizado: "Pode fazer")
Arquivos: `llm-active-brain/src/liveExecution.ts` e `llm-active-brain/src/index.ts`. Commit `61de5f5b3`.

| Situação | Antes | Agora |
|---|---|---|
| Demora ao ler o saldo | Desligava até reiniciar | Usa o saldo do relay (até 90 s) ou tenta de novo |
| Demora ao ler as posições | Desligava até reiniciar | Tenta de novo; se a reconciliação falhar, segura só ordens novas e libera sozinha |
| Demora ao abrir, fechar ou mover o stop | Desligava | Continua desligando |
| Demora ao conferir uma ordem recém-enviada | Desligava | Tenta de novo; se falhar, desliga |

- A reconciliação (`index.ts`) tinha um desarme próprio, que anularia o conserto; também foi trocado.
- **Verificação:** `tsc` sem erros em `src/`; 10 cenários com corretora simulada, todos como esperado. Nenhuma ordem real enviada. O script de teste foi apagado. `npm run validate` não foi rodado.
- **Ainda não exercitado na conta real:** a corretora estava desconectada (nenhuma linha em `broker_credentials`).
- 19:03: motor reiniciado (PID 7159). Até 19:21, o disjuntor não desarmou.

## 4. Operações (todas DEMO, resultado líquido)
| Entrada | Ativo | Lado | Resultado (US$) |
|---|---|---|---|
| 18/12 11:04 | SOLUSD | Venda | −9,13 |
| 18/12 11:04 | EURUSD | Venda | −0,37 |
| 18/12 11:05 | SPX500 | Compra | +6,71 |
| 18/12 11:05 | XAGUSD | Venda | −15,45 |
| 18/12 11:50 | NAS100 | Compra | +6,33 |
| 18/12 11:52 | XETUSD | Compra | −14,13 |
| **Total 18/12** | | | **−26,04** |
| 19/12 18:17 | BTCUSD | Compra | 0,00 |
| 19/12 18:19 | XETUSD | Compra | 0,00 |
| 19/12 18:58 | BTCUSD | Compra | −5,72 |
| 19/12 19:06 | BTCUSD | Compra | aberta às 19:21 |
| **Total 19/12 (fechadas)** | | | **−5,72** |

- As de 18/12 abriram antes das duas regras. A perda de 19/12 ficou dentro do teto de US$ 7.
- Amostra pequena demais para julgar a estratégia.

## 5. Pendências
- Observar o conserto com a corretora conectada. Conectar pelo painel basta; não precisa reiniciar.
- A sessão `9891addd` estava marcada como LIVE no banco sem corretora conectada; o painel pode mostrar LIVE com ordens DEMO.
- Venda de BTCUSD de 16/12 (id `310f2878`, sessão antiga `ad99397a`) segue aberta no banco, sem stop nem alvo e sem número da corretora. Não foi mexida; conferir no MT5.
- Avaliar se o alvo "Poucos pontos" é compatível com o R:R mínimo de 1:1, sobretudo no SOLUSD.
- Limites de uso da NVIDIA: 298 avisos no log das 22 horas.
