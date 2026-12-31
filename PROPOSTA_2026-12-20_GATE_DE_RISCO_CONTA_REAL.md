# Proposta para decisão: gate de risco da conta real (2026-12-20)

**Status: somente proposta. Nada foi alterado no banco, no servidor, no `.env` nem no motor.**
Horários em UTC, salvo indicação.

## 1. O que aconteceu

A ordem manual de BNBUSD foi bloqueada pela plataforma com a mensagem:

> Ordem bloqueada pelo gate de risco da plataforma. Limite diário de perda atingido: −58,58% (limite 5%).

A conta é real (Infinox, login 87026945). O bloqueio está certo pelo que a regra diz. O número também confere com o saldo que a corretora informa:

| Item | Valor | Origem |
|---|---|---|
| Saldo da corretora agora | US$ 8,84 | `live_account_state`, 12:54 |
| Patrimônio agora | US$ 8,15 | idem |
| Margem livre | US$ 5,83 | idem |
| Âncora do dia (saldo no início do dia UTC) | US$ 21,34 | `risk-config:aeb3ec15-…`, `dailyStartBalance` |
| Perda do dia | (21,34 − 8,84) / 21,34 = **58,58%** | calculado |
| Limite diário | **5%** | `maxDailyLossPercent` |
| Pico de equity (base do drawdown) | US$ 21,34 | `peakEquity` |
| Drawdown atual | (21,34 − 8,84) / 21,34 = **58,6%** | calculado |
| Limite de drawdown | **35%** | `maxDrawdownPercent` |

A regra fica em `supabase/functions/server/index.ts`, função `validateTradeRisk` (linhas 76–126). A ordem é: perda diária, depois drawdown. O saldo vem da MetaAPI, não do navegador (linha 1724).

## 2. O que isso significa

- **Hoje:** nenhuma ordem que abra posição passa (manual, motor ou pirâmide). Stops contrários à posição passam, por decisão de 20/12.
- **Virar o dia não libera a conta.** À meia-noite UTC a âncora passa a ser US$ 8,84 e a perda diária zera. Mas o drawdown continua 58,6% contra o pico de US$ 21,34, acima do limite de 35%. Então a abertura continua bloqueada, com a mensagem "Drawdown excedido".
- **A IA também está bloqueada** nas aberturas reais, porque usa o mesmo endpoint. Isso é uma causa a mais das entradas reais que não aconteceram. Ainda não confirmei no log quantas tentativas foram barradas por este motivo.
- **Posição aberta sem registro claro de origem:** BTCUSD SELL 0,01, ticket 1258899816, aberta às 12:42 UTC, prejuízo flutuante de −US$ 0,69. Os dados que consultei não mostram stop nem alvo, e não sei quem a abriu. Precisa de conferência no MT5 antes de qualquer decisão.

## 3. Opções

Nenhuma delas é recomendação de valor. Cada uma é uma decisão de risco sobre dinheiro real.

**Opção A: manter o bloqueio.** Nada muda. A conta não abre posição nova até alguém decidir uma das outras opções. É a opção de menor risco, e a que vale se a decisão for parar a conta real.

**Opção B: subir os limites no KV.** Mudar `maxDailyLossPercent` e/ou `maxDrawdownPercent` do usuário para valores acima da perda atual (58,6%). Para liberar a conta agora, o limite de drawdown teria de passar de 58,6%. Isso desliga, na prática, a proteção que o número foi criado para dar. Se for escolhida, o valor precisa ser decidido por você e registrado com motivo.

**Opção C: reancorar o pico em US$ 8,84.** Zera o drawdown contra a base nova. O efeito é apagar do controle a perda de US$ 12,50 já sofrida hoje. Não está de acordo com a regra já registrada no projeto: o pico só é reancorado após aporte confirmado (memória `feedback_reancorar_pico_no_aporte`, de 16/12). Sem aporte, essa opção conflita com a regra.

**Opção D: aporte e reancoragem.** Se você aportar capital na corretora e confirmar o aporte, a regra existente permite reancorar o pico no novo patrimônio. É a única opção que segue o que já foi decidido.

## 4. Como cada opção seria aplicada (NÃO EXECUTAR sem autorização)

Todas as alterações de risco precisam de rastro. O projeto proíbe `UPDATE` silencioso em dado financeiro: a alteração deve gravar motivo e valor anterior. Modelo, para uso só depois de autorização:

```sql
-- 1. Guardar o valor atual antes de qualquer mudança
select key, value from kv_store_1dbacac6 where key = 'risk-config:aeb3ec15-f660-4775-856b-2a04b20f4592';

-- 2. Para a opção C (somente se for decidida): novo pico, com motivo registrado
-- update kv_store_1dbacac6
--    set value = jsonb_set(value, '{peakEquity}', '8.84')
--  where key = 'risk-config:aeb3ec15-f660-4775-856b-2a04b20f4592';
-- insert no log de auditoria com: valor antigo, valor novo, motivo, data.
```

A tabela `kv_store_1dbacac6` não tem log próprio. Antes de qualquer `update`, é preciso criar esse registro de auditoria. Essa parte é trabalho de implementação e fica fora desta proposta.

## 5. Pergunta que precisa de resposta

1. Qual opção (A, B, C ou D)?
2. A posição BTCUSD SELL 0,01 (1258899816): quem a abriu, e ela tem stop?
3. Você quer continuar com dinheiro real nesta conta depois do prejuízo de hoje, ou pausar?

## 6. Confirmações pendentes

- Não confirmei no log quantas tentativas do motor foram barradas por `riskBlocked` hoje.
- Não confirmei a origem da posição BTCUSD de 12:42.
- Não confirmei se a âncora de 21,34 foi gravada à meia-noite ou no primeiro pedido do dia.
