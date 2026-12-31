# Conversa 2026-12-11: repique no backtest, custos XP x Infinox, memória do Mac e saúde do motor

> Registro resumido da conversa. Não contém senhas, chaves nem o e-mail do usuário.
> Parte do início da conversa veio de um resumo de contexto anterior; o restante é o que aconteceu de fato nesta sessão.

## 1. Repique após cruzamento no backtest

**Pedido:** adicionar ao backtest uma regra em que, após um cruzamento de média, o algoritmo espere um repique antes de entrar. O usuário aprovou N = 10 candles.

**Feito (não commitado):**
- `src/app/types/strategy.ts`: novos operadores `PULLBACK_ALTA` e `PULLBACK_BAIXA`.
- `src/app/services/strategy/StrategyEvaluator.ts`: lógica do repique. Olha para trás até 10 candles em busca do último cruzamento. Depois espera o primeiro candle contrário e entra no primeiro candle favorável. Sem look-ahead.
- `src/app/components/backtest/StrategyBuilderPro.tsx`: opções no seletor de operador e rótulos.

**Verificação:**
- Testes sintéticos: 6 de 6 passaram.
- `npm run validate`: 37 de 37.
- Backtest real, BTCUSDT 1m, 6 meses, dados públicos da Binance (263.520 candles), com custo de 0,0145% e 0,07%: o repique não melhorou a regra base de cruzamento. Ambas ficaram negativas.
- Ponto em aberto: o payoff realizado (~1,3) é menor que o desenhado (2,0). Não investigado no motor.

**Visualização na tela:** o usuário não conseguia ver o operador no alias `dev`, porque ele só mostra código já publicado. Ele roda localmente. O login local falhou (senha não reconhecida). Eu não tentei nem alterei credenciais. A tela de login mostrou "SENHA INCORRETA" e o console teve erros 401/403/400 do Supabase. Não foi diagnosticado.

**Pendente:** commit feito pelo usuário; verificar o operador visualmente após o login.

## 2. Custos: XP (B3) x Infinox

**Escopo confirmado pelo usuário:**
- XP: mini índice (WIN) e mini dólar (WDO) na B3.
- Infinox: BTC e NAS100 (depois confirmou que a comparação é entre esses ativos, não S&P 500).

**Objetivo declarado:** pagar o mínimo possível de taxas.

**Feito:** `CUSTOS_XP_VS_INFINOX.md` na raiz do repo (não commitado), com inventário de taxas dos dois lados, comparação percentual e ranking. Pedido do usuário: incluir tudo, inclusive taxa de registro e emolumentos.

**Premissas e limites:**
- XP: corretagem zero para minicontratos só em ordens enviadas pelo cliente com RLP ativo. Desativar RLP durante o pregão cobra cerca de R$ 1 por contrato no dia. Taxa operacional de 3,9% e 5,9% (base não verificada). Emolumentos de WIN entre R$ 0,03 e R$ 0,26 por lado, conforme a fonte. Tabela oficial da B3 não encontrada.
- Infinox: custos usados são referência interna do projeto (índices US$ 2 por lote ida e volta; forex e ouro US$ 7; petróleo US$ 0,70). Não confirmados pela corretora. Spread de BTCUSD e NAS100 não medido em 2026.
- Alternativas para NAS100 (Exness, Oanda, FP Markets) têm spread menor, mas o spread em si não foi medido.

**Regulação (fontes secundárias, nada confirmado no Radar da CVM):**
- **Infinox:** Ato Declaratório CVM 18.543 (17/03/2021) manda parar a oferta a residentes no Brasil. Uma fonte secundária diz que continua em vigor e que clientes brasileiros assinam com a Infinox Global Limited (Anguilla). Não verificado.
- **Oanda:** stop order da CVM publicado em janeiro de 2022 contra a Oanda Global Markets Ltd (fonte secundária).
- **Exness:** fonte cita Ato Declaratório 19.485 (2022). Não confirmado.
- **FP Markets:** entidade que atende brasileiros não clara; sem autorização brasileira encontrada.

Conclusão: nenhuma das corretoras de CFD consultadas tem autorização da CVM ou do Banco Central para atender brasileiros, segundo as fontes encontradas. Para o índice e o dólar futuro, a XP é regulada pela CVM e pela B3.

**Pendente:** confirmar a situação da Infinox no Radar e no Cadastro da CVM; atualizar o arquivo com NAS100 e as informações regulatórias, se o usuário pedir; obter o spread do NAS100 no MT5 da Infinox.

## 3. Memória do Mac

**Diagnóstico:**
- RAM total: 16 GB.
- Swap: ~14,5 GB usados de 15 GB. Memória livre praticamente zerada.
- Memória travada pelo sistema (wired): ~8 GB. Em parte, o modelo local do motor (`qwen35-trading-48k`, 3,9 GB na GPU, com contexto de 48k).
- Maiores consumidores de RSS: Chrome (~1,3 GB, com uma instância de 2 dias), Claude desktop (~0,8 GB, 16 h), chroma-mcp do claude-mem (~194 MB, 9 h), MetaTrader 5 via Wine (~204 MB), motor e Vite (~150 MB).

**Ação:** o usuário autorizou encerrar o Chrome. Encerrei pelo AppleScript (saída limpa). A memória livre subiu para ~1,3 GB e o swap caiu de 14,5 GB para 14,0 GB. O swap não esvazia de imediato.

**Recomendações não executadas:**
- Reiniciar o Mac libera o swap e a memória travada. Mas o motor de trading roda aqui e precisa ser parado e religado. Aguardando decisão do usuário.
- Fechar e reabrir o Chrome, reiniciar o Claude desktop, desativar o chroma-mcp se não for usado, reduzir o contexto do Ollama (exige mudança de config).
- Conferir espaço livre em disco (não verificado).

## 4. Saúde do motor LLM

**Pedido:** garantir que a LLM esteja operando saudável e sem problemas.

**Estado observado (não reiniciei nada):**
- Processo rodando: `tsx src/index.ts` (PID 95592), no ar há ~3h35, sob `watchdog.sh`. Log atualizado às 17:39 BRT.
- Supabase: falha transitória de DNS (`ENOTFOUND`) durante a varredura da dança dos tempos. Agora resolve e responde (HTTP 401 esperado sem chave).
- Ollama: responde, mas lento (12,7 s para 8 tokens no teste). O modelo gasta o limite de saída pensando e volta com resposta vazia (`done_reason: length`). O log tem 84 ocorrências de timeout ou erro de conexão no total. Não foi possível isolar com segurança a última hora.
- Feed: NAS100 com tick obsoleto, esperado com o mercado fechado (sexta à noite). SOLUSD com timeouts nas velas de 1 minuto.
- Posição aberta: **NAS100 LONG**, −US$ 14 (−0,54%), com stop e alvo definidos. Mercado fechado.
- Decisão recente: tentativa de **SOLUSD SHORT** bloqueada pelo R:R mínimo (alvo 0,27% contra stop 1,42%). Nada foi aberto.
- Configuração: `LLM_PROVIDER=ollama`, modelo `qwen35-trading-48k`, `MT5_LIVE_EXECUTION_ENABLED=false`, `MT5_DESK_MODE=off`.

**Modo confirmado pelo usuário: DEMO.** `MT5_LIVE_EXECUTION_ENABLED=false` está correto para hoje: o motor não envia ordens reais ao broker. Um reinício não tem risco de posição real. Ainda assim, a posição NAS100 LONG aberta é um registro de DEMO e deve ser acompanhada.

## Pendências consolidadas

1. Decisão sobre reinício do Mac (o motor precisa ser parado e religado).
2. ~~Confirmar DEMO ou LIVE para o motor.~~ Resolvido: o usuário confirmou DEMO.
3. Verificar a situação da Infinox no Radar e no Cadastro da CVM.
4. Login local e verificação visual do operador de repique.
5. Investigar payoff realizado (~1,3) versus desenhado (2,0) no backtest.
6. Medir o spread do NAS100 no MT5 da Infinox.
7. Acompanhar o comportamento de timeouts do Ollama e a pressão de memória.

## Arquivos tocados nesta conversa

- `src/app/types/strategy.ts`, `src/app/services/strategy/StrategyEvaluator.ts`, `src/app/components/backtest/StrategyBuilderPro.tsx` (repique, não commitado).
- `CUSTOS_XP_VS_INFINOX.md` (não commitado).
- Este arquivo (`CONVERSA_2026-12-11_PULLBACK_CUSTOS_MEMORIA_E_MOTOR.md`, não commitado).
- Nenhum arquivo do motor (`llm-active-brain/`) foi alterado.
