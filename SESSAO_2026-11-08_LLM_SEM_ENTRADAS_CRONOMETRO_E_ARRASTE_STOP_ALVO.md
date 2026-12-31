# Sessão 2026-11-08 — LLM sem entradas, cronômetro do candle e arraste que cria stop/alvo

Resumo da conversa inteira, na ordem em que aconteceu. Tudo em português, pedidos do Cleber em itálico.

## 1. Posições congeladas (NAS100/SPX500) interferem no risco do modo fim de semana?
*"Existem duas operações abertas que o mercado fechou e só abre no domingo às 19h (Nasdaq e S&P 500). Fiz a configuração do modo final de semana. Elas interferem na escolha de fazer outras operações, no que diz respeito à gestão de risco?"*

Resposta dada (só leitura, nada alterado): **não bloqueiam entradas de cripto**.
- Em modo fim de semana só cripto é operável (`isSymbolTradable`, `WEEKEND_CLOSED_SYMBOLS` em `llm-active-brain/src/assetBasket.ts`).
- `TETO_POSICOES_ABERTAS` e `TETO_ATIVOS_SIMULTANEOS` (Setup) contam TODAS as posições da sessão, inclusive as congeladas.
- O teto de exposição correlacionada é por grupo (índices x cripto) e por lado, então índices não consomem o teto de cripto (`MT5_MAX_CORRELATED_NOTIONAL_USD=15000`).
- `LIMITE_PERDA_DIARIA` usa só PnL realizado. Sizing usa saldo (inicial + net_pnl fechado), não equity.
- Efeito colateral: as duas posições geram aviso "SEM PROTECAO MECANICA" (tick parado) a cada ciclo.

## 2. Por que a LLM não abria posições
*"Verifique por que a nossa LLM não está abrindo posições agora."*

Diagnóstico no `llm-brain.log` (ciclo ~117), nada alterado e motor **não reiniciado**:
1. **Conexão intermitente com a NVIDIA**: 19 ciclos com `Connection error`; no ciclo 117 a cadeia de failover (super-vl → lightning-30b → gpt-oss-20b) esgotou. Testes de rede no shell estavam OK na hora; antes houve `ENOTFOUND` do Supabase (DNS/rede do Mac, mesmo padrão de 06/11).
2. **Vetos legítimos de método**: última tentativa real foi BTCUSD SHORT (ciclo 68), barrada por estocástico rápido em 0,25 (exaustão de queda). Ciclo 116 descartou o gatilho do UNIUSD por falta de confluência. É o veto de estocástico extremo que o Cleber decidiu manter em 16/10.

## 3. Cronômetro do candle de 1H do BTC "dessincronizado"
*"São 9 horas agora, ele está mostrando 59 minutos, 12 segundos, não está funcionando."*

Investigado, **sem mudança de código**. O cálculo (`ChartView.tsx` ~4817) ancora no horário de abertura da última vela da Binance (UTC, alinhada à hora cheia = hora cheia de Brasília) e conta `intervalo − (agora − abertura)`. Às 21:00:48 mostrar 59:12 é correto pela grade da Binance. Suspeitas restantes: relógio do aparelho (`Date.now()` do navegador/iPhone) errado, ou contagem parada.

**Pendente**: Cleber informar a hora real vista, o dispositivo (Mac/iPhone) e se o número parou. Se for relógio do aparelho, corrigir usando a hora do servidor.

## 4. Arrastar o preço no gráfico cria stop ou alvo
*"Faça com que eu arrastar o preço no gráfico eu consiga criar ou um alvo ou um stop."*

Arquivo: `src/app/components/ChartView.tsx`.
- A linha de **entrada** da posição (overlay `positionLabelLine`) ficou arrastável (`onPressedMoveStart/End`). Soltar do lado da perda cria o **stop** (`setOpenPositionStop`); do lado do ganho cria o **alvo** (`setOpenPositionTarget`).
- Mesmas validações do arraste de stop/alvo que já existia: compra com stop abaixo e alvo acima do preço; venda o inverso.
- Posição real manda o nível ao MT5 (`modifyLivePositionLevels` → `POSITION_MODIFY`). DEMO grava em `ai_trades` (auditado).
- A linha de entrada volta ao lugar depois do arraste (re-render). O redesenho por tick pula a linha enquanto ela é arrastada (`isLineBeingDragged`).

## 5. Opção de cancelar, com um "xizinho" na linha (evoluiu em 3 rodadas)
1. *"Precisa existir uma opção para fechar essa posição... seria cancelar."* e *"Coloque um xizinho em cima da linha."* → 1ª versão: ✕ vermelho na linha de ENTRADA que fechava a posição (com `window.confirm`).
2. *(com print)* *"O X tem que ser mais delicado e de tamanho um pouquinho menor. E tem que ser em cima da linha do stop, não da linha do preço."* → versão final abaixo.

**Comportamento final (no disco, não testado na tela):**
- O ✕ saiu da linha de entrada. O "fechar posição" pela linha de entrada foi **removido**.
- O ✕ agora fica no canto direito da linha do **stop** (⛔ / 🔒 breakeven) e da linha do **alvo** (🎯). Template `PositionLabelLineOverlay`: figura de texto `key:'closeX'`, 9 px, traço fino, fundo escuro discreto, só quando o rótulo começa com ⛔/🔒/🎯.
- Clicar no ✕ remove aquele nível, **sem confirmação**: `clearOpenPositionLevelRef.current(order.id, 'stop'|'target')` (toast "Stop removido"/"Alvo removido").
- `useApexLogic.ts`: nova `clearOpenPositionLevel(tradeId, which)`. Em DEMO zera `sl/originalSl/slIsReal` (ou `tp/tpIsReal`) e grava `null` via `updateTradeStopLoss/TakeProfit` (reverte se falhar, com log).
- `useAIPersistence.ts`: `updateTradeStopLoss` e `updateTradeTakeProfit` aceitam `number | null`.
- `TradingContext.tsx`: tipo, valor do contexto e deps do memo.
- **Limite**: em posição **real (MT5)** a remoção é recusada com a mensagem "remova o stop/alvo direto no MetaTrader 5". O caminho de modificação do broker preserva o nível existente, então remover pela plataforma exigiria mudar o servidor.
- `tsc --noEmit`: nenhum erro novo (restam os pré-existentes de tipagem, confirmados com `git stash`).

## 6. Commit, restart e documentação
- Commits entregues ao Cleber (ele roda). Os 2 commits anteriores já estão em `dev` (`081567b5b`, `8ca0c5787`). Falta commitar o `.md` e o `CLAUDE.md` atualizados.
- *"Precisa fazer restart da LLM?"* → **Não.** É só frontend (Vercel); o `llm-active-brain` é outro processo e não foi tocado.
- Pedido de salvar a sessão no `.md` → este arquivo + entrada no topo de "COMECE AQUI" do `CLAUDE.md`.

## Pendências
- Confirmar na tela (alias `dev`): arrastar a entrada cria stop/alvo; ✕ pequeno aparece só nas linhas de stop/alvo; clique no ✕ remove o nível; o clique no ✕ não dispara um arraste indevido.
- Decidir se quer uma opção de **fechar posição** em outro lugar (foi retirada da linha de entrada).
- Decidir se quer remover stop/alvo de posição **real** pela plataforma (exige mexer no servidor/`modifyPosition`).
- Resposta do Cleber sobre o cronômetro (item 3).
- Rede do Mac / DNS e carga de chamadas à NVIDIA seguem como causa dominante de ciclos perdidos.
