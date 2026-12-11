# Sessão 2026-11-10 — Entrada BNBUSD LONG, 9 stops seguidos da LLM e teste de breakeven 0,5R

> Registro da conversa. Nada foi commitado (o `.env` do motor não é versionado).

## 1. Pergunta do Cleber

A LLM entrou comprada em BNBUSD. O Cleber lia MACD e estocástico **vendidos** no 1H e no 5m, e não entendeu o motivo da compra.

## 2. Por que a IA comprou (log `llm-active-brain/llm-brain.log`)

Entrada: **BNBUSD LONG a 689,56** às 11:50Z (08:50 BRT), stop 686,70, alvo 693,04, risco US$9,99, DEMO (`live_execution:false`), trade `305303ab`.

- **O lado veio do MACD 1H** (`marketDirection` = ALTA, 4H neutro). A regra vigente desde 16/10 é "a 1H decide o lado, 5m/15m só consulta".
- **Gatilho:** preço cruzou a SMA20 para cima (688,68 → 688,73).
- **Fatores citados:** Engolfo de Alta + Marubozu de Alta, histograma do MACD 5m "virando para cima", volume "elevado", preço perto do suporte 686,91.

O que o motor também viu e que contradiz o gráfico do Cleber:
- MACD 5m em BAIXA (histograma −0,127, só encolhendo) e tendência de 3h em BAIXA (−0,34%).
- Estocástico 5m neutro (K 58,9 / D 54,4) e 1H neutro (K 42 / D 52). Nenhum em zona extrema, então o veto duro de estocástico não disparou.
- Volume "elevado" com razão 0,64 (limiar baixado para 0,6).

Como passou nas travas: foi barrada duas vezes (confiança 72% < mínimo 75%; validador apontou contradição "alta" vs tendência de 3h em BAIXA). Na 3ª tentativa subiu a confiança para 75% e reescreveu o texto citando a "divergência de tendência". Passou.

**Conclusão:** não é bug. É a regra "1H pelo MACD decide o lado" funcionando como desenhada. O problema de fundo é que o MACD 1H sozinho impõe o lado mesmo quando o estocástico do Cleber diz o contrário. O estocástico do motor é 5,3,3; vale comparar números com o MT5 dele.

## 3. "Faz 3 dias que ela está com 0% de acerto"

Sessão `8efd7de6-a73a-4b8c-b9a5-9fd0f533b5f5` (ai_trades, fechadas):

| Dia | Fechadas | Ganhas | Líquido |
|---|---|---|---|
| 05/11 | 2 | 2 | +97,28 |
| 06/11 | 2 | 2 | +29,39 |
| 07/11 | 2 | 1 | +30,20 |
| 08/11 | 5 | 0 | −99,51 |
| 09/11 | 5 | 0 | −45,82 |
| 10/11 | 1 | 0 | −9,98 |

11 stops seguidos desde 08/11 (−155,31).

**Correção minha na análise (SQL):** o −155 misturava origens diferentes.
- **LLM:** 9 entradas, 0 ganhos, **−US$66**.
- **BTCUSD manual do Cleber** (08/11 20:51, `ai_reasoning` = "Ordem manual do usuário"): **−71,44**.
- **BTCUSD da abertura de NY** (09/11 11:32, módulo `nyOpenTrade`): **−17,91**.

### As 9 perdas da LLM
- 4 chegaram a estar no lucro e devolveram tudo até o stop (MFE): LNKUSD US$11,39, XETUSD US$10,78, UNIUSD US$6,87, BNBUSD US$0,91. Problema de **saída**.
- 4 estavam erradas desde o início (MFE 0): XETUSD, LNKUSD, SOLUSD e LNKUSD LONG. Problema de **entrada**.
- 7 das 9 eram SHORT, todas pela regra da 1H (`5m-1h-sem-dia-v2`).
- Duas saíram quase no zero (−0,58 e −0,82).

## 4. Pausa e diagnóstico

- A sessão foi colocada em `STOPPED` (mesmo efeito do botão "Desligar IA"): o motor continua monitorando stop/alvo das posições abertas, mas não abre entradas novas. Confirmado no código de `neuralBridge.ts` (sessões RUNNING e STOPPED ficam elegíveis para monitoramento).
- Cleber delegou a decisão ("faz o que você achar melhor"). Escolhi pausar só até a análise ficar pronta.

## 5. Mudança feita: breakeven 0,5R

Achado: o parâmetro que mandava **não era** `MT5_BREAKEVEN_TRIGGER_R=1.0`. Desde 03/11 a "gestão do Cleber" (`MT5_CLEBER_MGMT=true`) usa `MT5_CLEBER_BREAKEVEN_R`, que estava em **2R** (`neuralBridge.ts:1605`). Com stops de 0,3–0,7%, o preço quase nunca chegava a 2R antes de voltar.

Alteração em `llm-active-brain/.env`:
```
# MT5_CLEBER_BREAKEVEN_R=2  (ate 10/11: ...)
# TESTE 10/11 (pedido do Cleber): breakeven em 0,5R. Julgar em 10 entradas. Rollback: voltar a 2.
MT5_CLEBER_BREAKEVEN_R=0.5
```

Com autorização do Cleber ("Sim, reiniciar"): `./restart.sh` (1 única instância, ciclo 1 sem erro) e sessão religada para `RUNNING`.

## 6. Estado ao fim da sessão

- Motor ligado, 1 instância, sessão `RUNNING`, sem erro de conexão/modelo desde o reinício.
- Posições abertas: BNBUSD LONG (305303ab) e BTCUSD SHORT (c24f4cba), com stop/alvo inalterados.
- Aviso no log: BNBUSD devolveu o mesmo preço (687,63) 6x seguidas (possível feed travado). Se persistir, bloqueia entradas nesse ativo. Sem relação com a mudança.
- Nenhuma entrada nova ainda, então o efeito do breakeven **não foi testado**.

## 7. Critério do teste

Julgar nas **próximas 10 entradas da LLM** (manuais do Cleber e abertura de NY não contam).
- Manter se aparecerem ganhos, ou se stops no breakeven (saída perto de zero) pararem de virar perda cheia de ~US$10.
- Reverter (`MT5_CLEBER_BREAKEVEN_R=2` + restart) se continuar 0 ganhos, ou se quase tudo sair no breakeven sem lucro.

## 8. Pendências / próximos passos

- Esse ajuste só mexe na **saída**. Se as perdas de entrada errada continuarem, revisar a regra "MACD 1H sozinho impõe o lado" (considerar o estocástico 5m/1H quando discordam). Mudança de regra de entrada = decisão do Cleber, e fere o congelamento de mecânica vigente.
- Comparar parâmetros de MACD/estocástico do MT5 do Cleber com os do motor.
- Se não houver entrada em algumas horas: separar seletividade normal de feed travado.
- Observação: o claude-mem estava sem autenticação (observer recusado há ~13h); rodar `/login` para voltar a salvar memórias.
