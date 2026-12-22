# Sessão 19/12 (noite) — teste de ordem real na Infinox, BTCUSD, travas e risco aberto

Resumo da conversa entre o Cleber e o Claude. Não contém tokens, senhas nem IDs de conta. Os horários são UTC, salvo onde indicado.

## Objetivo declarado pelo Cleber
Conseguir enviar e receber uma ordem pequena e barata (BNBUSD, depois BTCUSD) pela plataforma na conta real (Infinox, ~US$ 21), para provar que a execução real funciona. A IA deveria conseguir abrir posições.

## O que foi verificado
- **Corretora (MetaAPI, só leitura):** saldo entre US$ 20,21 e US$ 21,34 ao longo da sessão. Especificação do BNBUSD: lote mínimo 0,01, passo 0,01, contrato 10. BTCUSD: lote mínimo 0,01, contrato 1.
- **Ordens que a plataforma mostrou como recusadas, mas a corretora executou:** três operações de BTCUSD entre 00:44 e 00:47 UTC entraram e saíram, mesmo com o alerta de erro. Ou seja, **a mensagem da plataforma não confirma se a ordem entrou**. Conferir sempre na corretora.
- **Erro 422 em `/broker/execute`:** o servidor devolve 422 quando o MT5 recusa com código diferente de sucesso (`supabase/functions/server/index.ts`, linha ~1766). O texto da resposta não foi obtido, então o motivo real de cada recusa não foi confirmado.
- **Credencial:** o erro 502 original era 401 do MetaAPI para a credencial salva no usuário. O Cleber gerou e salvou um token novo pelo modal da plataforma; o saldo passou a ser lido corretamente.
- **Drawdown:** o `peakEquity` salvo no servidor estava em ~US$ 69,3 e nunca diminuía, o que bloqueava qualquer ordem com "Drawdown excedido: 69,21%". O Cleber autorizou e rodou o reset para US$ 21,34 na tabela `kv_store_1dbacac6` (chave `risk-config:<userId>`). Depois disso, o bloqueio por drawdown saiu.
- **Limite diário de perda do servidor:** bloqueou a ordem com "Limite diário de perda atingido: −6,00% (limite 5%)". O valor está em `maxDailyLossPercent` na mesma tabela. Não ficou confirmado se o UPDATE para 100 foi rodado.

## Travas que bloqueiam ou podem agir sobre dinheiro real
1. **Servidor, limite diário (`maxDailyLossPercent`, 5%):** bloqueia a ordem da plataforma.
2. **Servidor, drawdown (`maxDrawdownPercent`):** pelo reset, saiu do bloqueio; o limite de 35% ainda vale.
3. **Navegador, `useApexLogic.ts` (checagem a cada poucos segundos, só quando a IA está ligada):** se o drawdown, a perda diária ou a taxa de acerto passarem do limite, ativa SAFE MODE, para a IA e chama `forceCloseAllLivePositions()`, que **fecha posições reais na corretora**. Com o portfólio mostrando 63% de drawdown contra limite de 15%, isso poderia disparar. Não há evidência nos logs de que disparou, mas também não há garantia.
4. **Campo "Limite de perda diária" do Setup:** no motor, 0 significa desligado. No frontend, 0 faz qualquer perda do dia contar como excedida (`dailyLossPercent > 0`), o que dispara a trava 3. **Não usar 0 nesse campo.** Para afrouxar, usar 100.

## Estado da conta no fim da sessão (01:44 UTC)
- Uma posição: **VENDA de 0,02 BTCUSD a 46.939,04**, stop em 47.101,09, take profit em 46.573,48, resultado −0,49.
- Stop foi colocado pelo Cleber na corretora, no lado correto (acima da entrada). Antes disso, a posição estava sem stop, e o take profit tinha sido colocado no lado errado (abaixo da entrada, como alvo).
- A VENDA LIMIT pendente de 0,02 BTCUSD (inicialmente a 47.056,90, depois a 47.098,99, colocada às 00:57 UTC) não aparece mais. **Não se sabe se foi cancelada pelo Cleber ou executada e fechada.** Conferir o histórico no MetaTrader.
- Negócios de 01:05 e 01:07 UTC aparecem com origem "MOBILE" e não foi possível atribuir a quem foram enviados (motor, front-end ou outro).

## Motor (`llm-active-brain`)
- Continuou em ciclos (ciclo 33–34) depois de a IA ser "parada" no front-end. Nos logs apareceram tentativas de `open_position` em SOLUSD e avisos de feed travado (TRXUSD, ADAUSD) com posição sem proteção mecânica.
- Não se sabe se o botão "Parar IA" do painel chegou ao processo do motor. Parar o front-end não para o motor.
- Não reiniciar o motor sem autorização do Cleber (regra do projeto).

## Achados de código que não foram corrigidos
- O `dailyLossLimit = 0` no frontend é tratado como tolerância zero, ao contrário do motor. Inconsistência real.
- A trava 3 fecha posições reais sem confirmação do usuário quando dispara. Precisa de decisão do Cleber antes de qualquer teste com a IA ligada.
- O alerta "Ordem bloqueada/recusada" pode aparecer mesmo quando a corretora executou. A plataforma não confere a posição na corretora depois do envio.

## Correções feitas pelo Claude nesta sessão
- Afirmou erradamente que o 422 vinha da corretora sem ter o corpo da resposta.
- Disse que o `dailyLossLimit = 0` seria seguro; na verdade é perigoso no frontend. Corrigido na conversa.
- Quando o Cleber pediu para "desativar" o limite diário, o Claude orientou um UPDATE sem antes confirmar que a trava do frontend também estava em jogo.

## Pendências
1. Confirmar no MetaTrader se a VENDA LIMIT pendente foi cancelada ou executada.
2. Decidir o nível de proteção da VENDA aberta (stop já colocado; ajustar o take profit se necessário).
3. Obter o texto da resposta do 422 (aba Network do Chrome, linha `execute`, aba Response) para identificar a causa das recusas.
4. Rodar o SELECT de `maxDailyLossPercent` e, se autorizado, o UPDATE para 100 no servidor. Migration de `manual_order_guard_log` continua pendente (404 no console).
5. Decidir se a trava 3 (fechamento forçado pelo navegador) fica ativa com a IA ligada em LIVE.
6. Revogar o token MetaAPI que foi colado no chat e gerar outro, colando apenas no modal da plataforma.
7. Confirmar se o motor parou de enviar ordens e, se necessário, parar pelo painel e decidir sobre reinício (só com autorização).
