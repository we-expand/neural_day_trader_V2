# Sessão 2026-12-06/07: salvamento no celular, US30 e velocidade do ciclo da LLM

Registro da conversa inteira (resumo fiel por assunto, não é transcrição literal das respostas).

## 1. Configuração do gráfico no celular não persistia

**Pedido:** "a pessoa salvou uma configuração, se ela sair do aplicativo e retornar [...] tem que estar lá no celular."

**1ª correção** (`fdbf40c1d` / `38e3d8937`, `ChartView.tsx`): o salvamento automático usava a configuração de um render antigo e podia gravar vazio ao recriar o gráfico. Detalhe em `SESSAO_2026-12-06_MOBILE_SALVAMENTO_DO_GRAFICO_NAO_PERSISTIA.md`.

**Não bastou:** "quando eu saio do aplicativo e volto, tá tudo original de novo."

**Causa que faltava:** na carga dos candles, a restauração lia `favoriteSetup` do primeiro render (sempre vazio).

**2ª correção** (`79b3c30a4`): a restauração passou a ler `favoriteSetupRef.current`, e o salvamento automático fica bloqueado enquanto um setup com indicadores ainda não foi aplicado.

**Resultado, confirmado pelo Cleber no celular:** "Funcionou dessa vez. Salvei a configuração, quando retornei, estava tudo lá."

## 2. LLM não abria posições

**Pedido:** "Verifique por que a LLM não está abrindo posições."

Eram os vetos do método, não bug: contra a tendência sem 2 fatores, spread alto em alts no fim de semana, REVERSAO sem padrão de candle, ROMPIMENTO sem candle fechado, estocástico rápido em extremo e o veto `DIA_ANTERIOR_MEIO`.

**Decisão do Cleber:** "Deixar como está."

Depois o motor foi reiniciado e conferido, a pedido.

## 3. US30 na cesta

**Pedido:** "a gente precisa ter no nosso portfólio o US30 [...] faça funcionar."

O US30 existia na tela, mas faltava no motor. Entrou em `assetBasket.ts` (contrato de 1 USD por ponto, conferido na MetaAPI, lote mínimo 0,01), no coletor de spread e na tabela de comissão (`79b3c30a4`).

## 4. Conta zerada para US$ 100

O Cleber zerou a plataforma para refazer os testes. Sessão DEMO nova `ac69525f-dafd-4acd-abce-137843bfdcf6`, criada 07/12 às 14:13 (Brasília).

Até ~14:52 não havia nenhuma operação. Duas tentativas em UKOUSD foram barradas: a venda pelo estocástico rápido (3,01) e a compra pelo veto do dia anterior.

## 5. Velocidade do ciclo

**Pedido:** "cada ciclo ele precisa ser feito de uma forma muito veloz [...] Eu preciso que vocês otimizem isso."

**Onde o tempo ia:** cotações uma a uma (12 a 50 s cada), turnos do modelo local no Ollama (80 a 270 s) e pausas de 3 s.

**Mudança** (`168a11957`, `llm-active-brain/src/agent.ts`):
- cotações da cesta em paralelo, limite 4 (`MT5_QUOTE_CONCURRENCY`);
- sem a pausa de 3 s quando o provedor é Ollama;
- ferramentas que alteram posição continuam uma de cada vez.

Motor reiniciado em 07/12 às 15:34 (Brasília), 1 processo.

**Medição:** as 8 primeiras cotações caíram de 168 s para 66 s. É um ciclo de cada lado; falta medir o ciclo completo em várias rodadas.

## Em aberto

- O tempo de raciocínio do modelo local é o maior gargalo. Encurtar o prompt ou trocar de modelo é decisão do Cleber.
- Aviso no boot: `MT5_MAX_RISK_PCT_PER_TRADE=0.03` no `.env`, diferente do 0.10 esperado.
- Erro `[tuning] Cannot set property mt5LotMultiplier` (getter).
- Coletor de spread com timeout ocasional.
- `CLAUDE.md` não atualizado com esta sessão.
