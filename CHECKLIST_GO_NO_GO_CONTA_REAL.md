# Checklist go/no-go: operar com dinheiro real (Infinox 87026945)

Status em 28/12/2026, montado a partir do CLAUDE.md, da memória e das notas de sessão de 19/12 a 28/12. Não reauditado no código nem na conta ao vivo. Cada item precisa de evidência anexada antes de virar `[x]`.

**Regra:** ligar execução real só quando **todos** os itens de "Bloqueios" estiverem `[x]`. Itens de "Processo" são obrigatórios antes da primeira ordem real.

## A. Bloqueios (todos obrigatórios)

| # | Item | Status atual | Evidência necessária |
|---|------|--------------|----------------------|
| A1 | Infinox liberou o autotrading da conta 87026945 | `[ ]` Recusas 20/12 (`TRADE_RETCODE_TRADE_DISABLED`) e 28/12 (`TRADE_RETCODE_SERVER_DISABLES_AT`). E-mail de suporte enviado (id `1a2bd2f8a32ee669`), sem resposta | Resposta escrita da Infinox + ordem de teste de volume mínimo aceita e fechada |
| A2 | Critério de edge definido e aceito por você: ou edge validado out-of-sample com custo real, ou teste declarado com perda máxima e critério de aborto | `[ ]` Nenhum edge validado. Busca de sinal técnico deu zero líquido antes do custo | Documento de critério assinado por você, com número de trades, perda máxima e condição de parada |
| A3 | Stop e alvo na própria ordem do broker, confirmados em toda posição real | `[ ]` Código de SL/TP real existe (08/09), mas nunca exercitado com kill-switch ligado. Há stop pulado por gap em aberto | Ordem de teste com SL no MT5 + leitura do SL pela API da MetaAPI logo após a abertura |
| A4 | Conta MetaAPI de execução separada da de streaming, ou decisão documentada de manter a compartilhada com mitigação | `[ ]` Mesma conta `bb99f865…` serve streaming e execução. Undeploy já corrigido (`d7ce054dc`) | Decisão escrita + teste de queda do streaming sem afetar posição aberta |
| A5 | Teto duro de risco por operação e por dia ativo e testado | `[ ]` `MT5_HARD_RISK_USD` escrito, desligado. Limite diário só no real | Valor definido + `.env` conferido + log mostrando recusa de ordem acima do teto |
| A6 | Saldo compatível com o lote mínimo sem estourar o risco | `[ ]` Saldo ~US$ 11–13, plano previa US$ 50 | Tabela: lote mínimo × stop × risco por trade, mostrando que cabe no teto de A5 |
| A7 | Política de ordem manual × IA definida e aplicada | `[ ]` Tabela `manual_order_guard_log` não existe no Supabase. Entrada manual e da IA disputam margem | Migration aplicada + decisão sobre posição manual (adotar ou ignorar, com regra) |
| A8 | Origem da posição `1261282954` confirmada e fechada ou classificada | `[ ]` Não confirmada | Confirmação sua, com status na corretora |
| A9 | Código do motor commitado e revisado | `[ ]` Muitas alterações não commitadas em `llm-active-brain/src/` (`tools.ts`, `config.ts`, `agent.ts`) e `streaming-relay/src/index.ts`. Commit é seu | Hash do commit + `npm run validate` verde na raiz |
| A10 | Metas de risco e de parada definidas por escrito | `[ ]` Parcial | Número de perda máxima semanal e condição de parada total |

## B. Processo (obrigatórios antes da primeira ordem real)

| # | Item | Status | Evidência |
|---|------|--------|-----------|
| B1 | Motor rodando em máquina que não dorme nem cai com a energia (VPS ou Mac com `caffeinate` + nobreak) | `[ ]` Hoje roda no Mac. Queda de energia parou o motor por ~34 min em 07/12 | Escolha registrada + teste de reinício automático |
| B2 | Watchdog e alerta de queda do motor | `[ ]` `watchdog.sh` existe; alerta fora do motor não confirmado | Notificação recebida ao derrubar o motor de propósito |
| B3 | Rodadas de 10 entradas com critério de julgamento escrito | `[ ]` Protocolo do Cleber (21/10): provar em 10, escalar só se rentável | Modelo de planilha ou query com acerto, líquido e custo por rodada |
| B4 | Ordem de teste de volume mínimo com fechamento manual, feita por você | `[ ]` | Print ou ID da ordem aberta e fechada na corretora, com PnL conferido |
| B5 | Procedimento de parada de emergência documentado (desligar IA, fechar posições, revogar credencial) | `[ ]` | Passo a passo testado em DEMO |
| B6 | Credencial MetaAPI fora do localStorage | `[~]` Senha removida (`ce79ad5e1`). Token ainda pode estar no localStorage | Decisão sobre `metaApiToken` + teste no navegador |

## C. Itens fora do técnico (informativos, não bloqueiam)

- Revisão jurídica de custódia e de comissão por lote (há `Dossie_Juridico_Neural_Day_Trader.pdf` no repo; não lido nesta checagem).
- Regra do projeto: nenhum commit, push ou ativação de execução real feito pelo Claude sem sua aprovação.

## Decisão do dono

- [ ] Ativar execução real com o status atual: **não recomendado**.
- [ ] Aguardar A1 a A10 e B1 a B6 com `[x]`.
- [ ] Ativar um teste de volume mínimo somente após A1, A3, A5, A7 e B4 estarem `[x]`.

## Registro de eventos

- **28/12, 14:45 (preflight de leitura):** 1 posição real aberta na conta 87026945, sem registro em `ai_trades` (não adotada pelo motor). Fechada manualmente pelo Cleber no MetaTrader. Confirmado no banco: nenhuma posição real `OPEN` e nenhuma operação real nos últimos 2 dias. Relacionada a A7 (ordem manual × IA) e a A8, mas não é a posição `1261282954`, que segue sem confirmação.
- **28/12, preflight de leitura:** veredito NÃO LIBERADO. Breakeven/trailing reprovado é falso positivo do checador (o código chama `modifyLiveStopLoss`, que envia `modifyPosition` à corretora); corrigir o padrão do checador. Reprovações reais: preço REST lento (mediana 3,3 s, limite 1,5 s) e streaming instável (13 de ~39 símbolos, EURUSD com atraso mediano de 11,6 s, 21 quedas em 1 h).
- **28/12:** `MT5_LIVE_EXECUTION_ENABLED=true` segue ligado em `llm-active-brain/.env` (linha 272). Decisão de desligar pendente do dono.

*Atualize o status ao lado de cada item com a evidência real. Não marque `[x]` por estimativa.*
