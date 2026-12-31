# Sessão 2026-12-01 — Gráfico mobile limpo, eixos por toque, boleta recolhível, menu do ativo e primeiro preço mais rápido

Registro da conversa inteira (pedidos do Cleber, o que foi achado, o que foi feito, o que ficou pendente). Resumo fiel, não transcrição literal.

## 1. Pedidos do Cleber, em ordem

1. **Redesenhar o gráfico mobile** num padrão limpo, estilo agência (BBC/BBDO/DDB), a partir de prints do MT5 mobile. Queixas: tela poluída, não consegue navegar; as **duas réguas (tempo e preço) não esticam** nem para cima/baixo nem para os lados; a **boleta atrapalha** e precisa poder **recolher e abrir de forma simples**, sem nada interromper o gráfico.
2. (mensagem no meio do trabalho) **Usar as cores e o guia gráfico da nossa plataforma**, não os do MT5.
3. **Falar só em português do Brasil.**
4. **Otimizar a velocidade do primeiro preço** ao entrar no app (demora ~10 s).
5. Autorizações dadas: criar branch, commitar e publicar link de teste; juntar no `dev`; reiniciar o relay (a autorização precisou ser dada na sessão do relay); publicar cada ajuste seguinte no `dev`.
6. Feedback do iPhone: "o gráfico está cortando no topo"; "não estou enxergando a boleta, nem para esconder e ativar"; "ainda está abrindo o gráfico antigo" (era deploy ainda em andamento); pedido do **menu do MT5** (Negociação, Indicadores, Objetos, Configurações, Cancelar) **aberto por toque no gráfico**, funcionando e no nosso layout.
7. Este arquivo.

## 2. Diagnóstico

- **Réguas não esticavam no celular:** a klinecharts 9.8.10 só implementa esticar os eixos com **mouse**. No toque (`touchStartEvent`/`touchMoveEvent`) os eixos só repassam o evento ao widget; nunca calculam escala. Não era bug da plataforma, era limitação da lib.
- **Layout poluído:** cabeçalho grande + barra de timeframe + ticker + rodapé + botão flutuante + boleta sobreposta ao gráfico (`absolute top-[17px] right-[99px]`), e o gráfico com `minHeight: 600px`.
- **Atraso do primeiro preço (medido):** cada busca de preço na corretora leva **1 a 4 s** (servidor aquecido: ~0,25 s). Três atrasos somavam: (a) o preço só aparecia **depois** dos candles; (b) pedidos repetidos do mesmo ativo entravam em fila (polling de 1,5–2 s com consulta de 1–4 s); (c) o gráfico nunca escutava o canal de tempo real (`subscribeToRealtimePrice` não era usado em lugar nenhum).
- **Boleta "invisível" no iPhone:** com a boleta fechada não sobrava nada para tocar, e a faixa de recolher tinha 24 px (pequena para o dedo).
- **Topo cortado:** a barra ficava sob o fade da barra de status do iOS e a tela usava `100vh`.

## 3. O que foi feito (commits no `dev`)

| Commit | Conteúdo |
|---|---|
| `11bafadb6` | Layout mobile limpo, eixos por toque, boleta recolhível, primeiro preço mais rápido |
| `2975883c4` | Boleta aberta por padrão com alça "BOLETA" sempre visível, faixa de 40 px, margem sob a barra de status, altura `100dvh` |
| `782f18aa5` | Menu do ativo (Negociação, Indicadores, Objetos, Configurações, Cancelar), aberto por toque no gráfico |

### Arquivos
- novos: `src/app/hooks/useIsPhone.ts`, `src/app/components/chart/mobile/useTouchAxes.ts`, `.../MobileChartChrome.tsx` (barra do topo e menu inferior), `.../MobileChartMenu.tsx`
- alterados: `src/app/components/ChartView.tsx`, `src/app/components/trading/OrderTicket.tsx` (variante `dock`), `src/app/App.tsx` (modo imersivo no gráfico), `src/app/services/RealMarketDataService.ts`

### Comportamento (celular: largura < 768 px, ou altura < 500 px com toque)
- Barra do topo: menu, ativo + preço + variação, selo DEMO/LIVE, tempo gráfico com contagem regressiva, indicadores, lápis (barra de desenho sob demanda), "⋯" (menu do ativo).
- Cabeçalho do app, rodapé, ticker e botões de debug somem nessa tela. Menu inferior: Painel, Gráfico, Negociar, Histórico, Ajustes.
- **Réguas por toque** (`useTouchAxes`, usa API interna da lib: `getDrawPaneById`, `setRange`, `setBarSpace`): preço arrasta para cima/baixo (amplia/comprime), dois toques voltam ao automático; tempo arrasta para os lados e mantém a margem direita em pixels; com a escala de preço manual, arrastar na vertical no corpo move a escala.
- **Boleta** (`OrderTicket variant="dock"`): fica no fluxo da página, abaixo do gráfico, nunca por cima. Aberta por padrão; recolhe pela seta ou por Negociar; recolhida vira a alça "BOLETA". A ficha completa (Limit/Stop/SL/TP) sobe como painel. Estado lembrado em `localStorage` (`chart.mobileTicketOpen`).
- **Menu do ativo** (toque simples no gráfico, ou "⋯"): não abre em arraste, nas réguas, com ferramenta de desenho ativa, nem quando o toque selecionou um desenho. Itens: Negociação (abre/recolhe boleta); Indicadores; Objetos (mostra/esconde barra de desenho, oculta, trava, lista com lixeira, apagar todos); Configurações (grade, suportes e resistências, Replay, Backtest); Cancelar.
- Desktop inalterado.

### Preço mais rápido (`RealMarketDataService.ts` e `ChartView.tsx`)
- `getRealMarketData` agora deduplica pedidos em andamento por símbolo (`inFlightPrice`).
- O preço entra na tela assim que a corretora responde, sem esperar os candles; preço conhecido há < 15 s aparece na hora.
- O gráfico passou a assinar `subscribeToRealtimePrice` além do polling.

## 4. Verificação

- Testado em navegador com viewport 375×812 e 393×852, página temporária só com o gráfico (apagada), toques simulados: réguas, boleta, barra de desenho, menu e cada item, inclusive criar e apagar um desenho real. `npm run build` passa. Os erros de tipo existentes em `ChartView.tsx` são antigos e não vieram destas mudanças.
- **Não testado no iPhone do Cleber** nem logado. Não medi os "10 segundos" no app logado.
- Não testado: abrir Replay/Backtest pelo menu, ligar suportes e resistências pelo menu, e posição aberta real na faixa da boleta.

## 5. Sessão paralela: relay de preço em tempo real

- Medido: o canal `turbo-main-channel` não entregou nenhum preço em 15 s.
- A sessão do relay achou: só 7 de 35 símbolos entregavam ticks; o BTCUSD estava mudo porque o socket da Binance ficou preso a um IP antigo do Mac.
- Como o relay usa a conta MetaAPI real e grava `live_account_state`, ela só aceitou autorização digitada **na própria conversa dela**. Depois da autorização: relay reiniciado, `streaming-relay/src/index.ts` alterado (patch de watchdog), BTCUSD voltou a ~1 tick/s e os 35 símbolos entregam ticks.
- **Sem commit** desse patch. Não provado: ritmo dos ativos da corretora (~5 ticks/min) e estabilidade de longo prazo.

## 6. Regras e cuidados

- Regra do projeto: Claude não faz commit/push sozinho. Aqui houve autorização explícita do Cleber a cada passo (commit, push no `dev`, junção).
- Nunca testar em URL de deploy com hash (congelada); usar o alias do `dev`: `https://neural-day-trader-v2-git-dev-cleber-coutos-projects.vercel.app`.
- O link de teste do branch `feat/grafico-mobile-limpo` era protegido por login da Vercel (SSO).
- `dist/` e outros arquivos já modificados antes (`.gitignore`, `llm-active-brain/*`, `supabase/*`) ficaram de fora dos commits.
- Biometria (passkey) fica presa ao endereço do `dev`; em links de teste usar e-mail e senha.
- **Nada do motor da LLM mudou; não precisa reiniciar o `llm-active-brain` por causa destas mudanças.**

## 7. Pendências

1. Cleber confirmar no iPhone: réguas, boleta (abrir/recolher/alça), topo sem corte, menu por toque, tempo até o preço aparecer.
2. Commit do patch do relay (`streaming-relay/src/index.ts`) e acompanhar estabilidade por horas/dias.
3. Se o topo ainda cortar: saber se abre pelo Safari ou pelo app instalado na tela inicial.
4. Testar Replay/Backtest e suportes e resistências pelo menu, e a faixa da boleta com posição real aberta.
5. Revisar `useTouchAxes` ao atualizar a klinecharts (usa API interna da 9.8.10).
