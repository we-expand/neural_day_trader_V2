# Conversa 2026-12-17 — IA na conta real (US$50), feed, latência e US2000

Registro resumido da sessão de 17/12/2026 (Claude Code, branch `dev`). Conta MetaTrader mascarada (login começa com 8702). Nenhuma credencial foi registrada.

## 1. Pedido inicial

Cleber conectou a conta real da Infinox no MetaTrader (US$ 50) e pediu que a IA operasse o dinheiro real "exatamente como no demo", sem mudança de comportamento. Pediu acompanhamento total.

## 2. Diagnóstico principal: a IA não estava operando o real

- Consulta no Supabase (projeto `wyvdsxtcmizettljxtbg`, "Neural DayTrader"):
  - A única sessão `RUNNING` do `LLM_ACTIVE_BRAIN_MT5` tinha `execution_mode = DEMO`, saldo inicial US$ 100, criada 04:46 UTC.
  - Nenhuma das 70 sessões do motor tinha `execution_mode = LIVE`.
  - Existia linha em `broker_credentials` para o usuário (conexão com a corretora ativa).
  - As 4 posições abertas (SPX500, NAS100, GER40, SOLUSD) tinham `broker_position_id = null`, ou seja, eram simuladas. Nenhuma ordem chegou à corretora.
- Regra do código: ordem real só sai quando a sessão em uso é LIVE (`isLiveExecutionActive`, `liveExecution.ts`). Conectar na tela não troca a sessão.
- A tela mostrava "MODO LIVE" e "Saldo real MT5 US$ 52,57" (conexão real), mas "MODO DA SESSÃO: DEMO" e o botão "OPERAR COM DINHEIRO REAL" ainda visível. O indicador LIVE vem do estado de conexão e de estado no navegador; a sessão no banco continuava DEMO.
- Não foi encontrado o código do botão "OPERAR COM DINHEIRO REAL" no fonte atual. Não se sabe o que ele grava.

## 3. Decisões tomadas

- Não trocar a sessão para LIVE sem confirmação explícita (troca mexe com dinheiro real).
- Não reiniciar o motor sem confirmação (regra do projeto).
- Não remover travas do real para "operar igual ao demo". No DEMO não há travas de entrada (`[DEMO-SEM-TRAVA]`); no REAL valem limite diário (10%), veto da dança dos tempos e demais vetos. Igualar exigiria remover proteções, o que não foi autorizado.
- Preparação da sequência em 6 etapas: (1) estabilizar feed; (2) calibrar lote para o saldo; (3) confirmar travas do real; (4) trocar sessão para LIVE; (5) reiniciar motor com OK; (6) acompanhar cada entrada no MT5 e no banco.
- Etapa 1 (feed) começou, mas o critério (sem preço repetido por mais de 3 leituras) não foi atendido.

## 4. Feed e latência

- Log do motor com 133 avisos de preço travado em 300 linhas (SPX500 58x, GER40 40x, SOLUSD 16x, NAS100 5x). Ticks com 7 s a 146 s de idade.
- Relay (`streaming-relay`, launchd `com.neuralday.streaming-relay`):
  - Socket da Binance derrubado a cada 15 s sem mensagem, em loop.
  - Sem ticks da MetaAPI; o processo sai após 10 min sem tick e o launchd religa. Registrado ao menos 30 vezes no log.
  - Rede do Mac OK (API REST da Binance respondeu em ~0,3 s).
- Medição de latência (`streaming-relay/scripts/latency-probe.cjs 120000`): canal SUBSCRIBED, mas sem nenhum dado em 120 s. Não houve medição válida.
- Último número registrado no projeto (16/12): mediana MetaAPI→plataforma ~540 ms, p90 ~1,9 s. BTC direto da Binance ~156 ms.
- Conclusão: com MetaAPI no caminho de preço, latência quase zero não é alcançável só com ajuste de código. Caminho para isso: bridge direto no terminal MT5 com streaming (decisão de infraestrutura).
- O Cleber pediu explicitamente latência "quase zero" para preço e sinal vindos do MetaTrader. Ficou como requisito, não resolvido.

## 5. Posições reais na conta 87026945 (API e MT5)

- Consulta só leitura (`getLivePositions`), nenhuma ordem enviada:
  - US2000 compra, 1 lote, entrada 2667,15, stop 2660,28, alvo 2708,83 (protegida).
  - US2000 compra, 5 lotes, entrada 2667,27, sem stop e sem alvo (desprotegida).
- Primeira leitura (sem stop para a de 1 lote) estava defasada: o stop foi colocado depois. Correção registrada.
- O Cleber explicou: os "alvos" da posição de 5 lotes eram ordens de venda pendentes, não o campo T/P. Na conta em hedging (bilhetes separados), uma venda pendente acima do preço abre uma venda nova em vez de fechar a compra. Isso é risco de posição descoberta. Não foi possível confirmar as ordens pendentes pela API.
- Depois, o Cleber informou que não há mais posição aberta e que "quebrou a conta". Consulta confirmou 0 posições reais. Orientado a checar e cancelar ordens pendentes remanescentes.
- Cleber depositou mais US$ 50 (histórico MT5: depósitos de 52,02 em 16/12, 52,56 e 52,62 em 17/12). Saldo informado: 51,19.

## 6. Plataforma × MetaTrader: divergência de lucro

- Captura de tela no mesmo momento: plataforma −6,78; MT5 −1,20.
- Conciliação exata: −1,20 (MT5) + 0,42 (diferença de preço: MT5 2667,05 × bid da plataforma 2667,12, em 6 lotes) − 6,00 (comissão estimada de US$ 1 por lote por posição, modelo da plataforma) = −6,78.
- Entradas batem (2667,15 e 2667,27).
- Comissão: modelo do motor (`commissionModel.ts`) usa US$ 0,50 por lote por negócio, US$ 1,00 ida e volta, "medido no histórico da conta". Não foi possível confirmar contra a tabela oficial da Infinox (busca web não encontrou). Verificação definitiva: comissão de um negócio fechado de US2000 no histórico MT5.

## 7. Especificação do US2000 errada (corrigida)

- Duas fichas conflitantes:
  - `src/config/infinoxContractSpecs.ts`: tickValue 5, pointValue 50, minLotSize 0,1 (E-mini CME). Erro de ~50x em PnL e risco.
  - `assetDatabase.ts`: lotSize 1, minLot 0,01.
- MT5 mostra US$ 1 por ponto por lote (5 lotes × 0,22 pt = US$ 1,10).
- Correção aplicada: tickValue 0,1, pointValue 1, minLotSize 0,01. Commit `789417e8d` (push feito).

## 8. Tamanho de lote

- Posições reais tinham 1 e 5 lotes; a intenção era 0,01 / 0,02.
- `llm-active-brain/.env`: `MT5_MAX_LOTS` de 0,1 para 0,02 (arquivo não versionado, com credenciais; fora de commit).

## 9. Reinício do motor (autorizado pelo Cleber)

- Backup do log: `llm-active-brain/llm-brain.pre-restart-20261217_152506.log`.
- `./restart.sh` às 15:25. Única instância: PID 54410 (tsx), lock 54411.
- Sessão continua DEMO. Troca para LIVE NÃO foi feita.
- Log: US30 ignorado silenciosamente da cesta (não existe em `MT5_ASSET_BASKET`).
- Feed continua repetindo preço (GER40, NAS100) logo após o reinício.

## 10. Commits de hoje (branch `dev`)

- `d335ec27d` — som de abertura de posição mais alto e aviso do sistema quando a janela não tem foco (feito pelo Cleber, push ok).
- `789417e8d` — `fix(us2000): ficha calibrada pelo MetaTrader (1 pt = US$1/lote, lote min 0,01)` (push ok).
- Anteriores de contexto: `22a8aac9f` (som no Mac via afplay).

## 11. Pendências em aberto

1. **Feed e latência (prioridade).** Relay sem ticks da MetaAPI, socket Binance em loop. Diagnosticar por que a conta MetaAPI não entrega ticks. Decidir arquitetura para latência quase zero (bridge direto MT5 com streaming).
2. **Probe de latência.** Cleber rodou `latency-probe.cjs 120000`; saída ainda não recebida (terminal sem saída registrada na última leitura).
3. **Ordens pendentes na conta real.** Confirmar que não há vendas pendentes soltas (risco de abrir vendidas sozinhas). Cancelar se houver.
4. **Comissão do US2000.** Comparar com a comissão real de um negócio fechado no histórico MT5 e com a tabela oficial da Infinox.
5. **Ficha de lote e comissão nos demais índices.** Revisar se o mesmo tipo de erro existe em outros ativos.
6. **Troca para LIVE.** Só depois de feed estável e comissão confirmada, e com confirmação explícita do Cleber (troca de sessão e reinício).
7. **Botão "OPERAR COM DINHEIRO REAL".** Localizar o código e entender o que grava antes de usá-lo.
8. **Histórico MT5.** Totais acumulados (recarregar ~US$ 27.280, lucro ~−US$ 22.834) não batem com conta iniciada em US$ 50. Explicação pendente do Cleber.
9. **Testes de tipo do motor.** 20 erros de TypeScript mostrados na checagem; não confirmado se são pré-existentes.
10. **Esta conversa.** Salva neste arquivo, não commitado.

## 12. Regras reafirmadas

- Não commitar nem dar push sem pedido explícito. Cleber fez os commits por conta própria.
- Não reiniciar o motor nem trocar sessão para real sem confirmação explícita.
- Não enviar ordem na corretora. Só leitura.
- Dado financeiro não se corrige com UPDATE silencioso; registro de auditoria.
- Nenhum número é apresentado como validado sem fonte.
