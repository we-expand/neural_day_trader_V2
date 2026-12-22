# Conversa 2026-12-18 — LLM sem entradas no DEMO, volta do "DEMO sem travas" e teto de risco

## 1. Pergunta
Cleber: a LLM não está abrindo posição por ser restritiva pelos princípios, ou há algum problema?

## 2. Diagnóstico (somente leitura, ~09:57)
- Motor vivo (reiniciado 09:47 por outra sessão), sem erro de rede/cotação/banco. Ciclo de ~10 min.
- No 1º ciclo, 2 tentativas (SPX500 LONG, XAGUSD SHORT) barradas pela trava `LATERAL_POUCOS_FATORES` (lateral exige 2 fatores).
- Madrugada até 01:31: 34 tentativas, 0 abertas; 16 barradas por "notícias não lidas" (falha técnica, consertada em `8aa6dd947`), o resto por travas de regra.
- 01:31 a 09:10: Mac sem internet (70× `ENOTFOUND` do Supabase), só 10 ciclos.
- Última entrada fechada por stop: SOLUSD de 17/12 14:11; BTCUSD da noite de 17/12 fechadas à mão.
- **Causa de fundo:** a seção 0-B do `METODO_OPERACIONAL.md` mandava operar livre no DEMO, mas o código que fazia isso (`77a38b54f`, 08/12) foi apagado pela volta ao código de 17/11 em 15/12 (`e6568cd8d`). A cotação nem mandava `modoConta`. O modelo propunha entradas fracas e o código recusava.
- Lentidão à parte: parte fixa do prompt (~35,5 mil tokens) acima do orçamento do histórico (35,4 mil).

## 3. Decisão do Cleber
"As travas não devem existir no modo demo. O modo demo é para treinar, tem que andar."

## 4. O que foi feito (`llm-active-brain/src/tools.ts`)
- `gateResult`: no DEMO (`!liveExecActive`) toda trava de julgamento é pulada com log `[DEMO-SEM-TRAVA]`. Ficam: `TETO_POSICOES_ABERTAS`, `TETO_ATIVOS_SIMULTANEOS`, `FEED_TRAVADO`.
- Também pulados no DEMO: notícias não lidas, aborto automático do teste, empilhamento no mesmo lado, spread alto (3 pontos), stop estrutural largo, piso de valor; lote abaixo do mínimo vira lote mínimo.
- Continuam no DEMO: Setup do usuário (IA desligada, direção, cadência, limites), preço obsoleto/indicador nulo, 1 posição por ativo, preço duplicado.
- Cotação passa a mandar `modoConta: "DEMO" | "REAL"`; seção 0-B do método alinhada ao código.
- Real: nada mudou.
- Memória: `feedback_demo_sem_travas.md` (conferir após qualquer rollback do `tools.ts`).

## 5. Reinício e acompanhamento
- O painel não recarrega o processo; com autorização do Cleber ("Pode reiniciar"), `./restart.sh` às 10:43 (log anterior salvo como `llm-brain.pre-restart-*.log`). Processo único, PID 38219.
- Cotações com `"modoConta":"DEMO"` confirmadas.
- 11:04–11:06: 4 posições abertas no DEMO (`live_execution:false`), confirmadas OPEN no banco:

| Ativo | Lado | Risco até o stop | Ganho até o alvo | R:R |
|---|---|---|---|---|
| SOLUSD | venda forte | US$ 8,74 | US$ 1,78 | 1 : 0,2 |
| EURUSD | venda forte | US$ 6,95 | US$ 13,90 | 1 : 2 |
| SPX500 | compra | US$ 8,70 | US$ 15,00 | 1 : 1,7 |
| XAGUSD | venda forte | US$ 14,99 | US$ 29,97 | 1 : 2 |

- Problemas vistos: SOLUSD com R:R 0,2 (o R:R mínimo tinha saído junto); risco por operação acima dos US$ 7 do método (prata US$ 15; ~US$ 39 somados de US$ 141); preço do SOLUSD repetido 3× (aviso de feed travado).

## 6. Segunda decisão do Cleber: "Manter as duas"
- **R:R mínimo 1:1 vale também no DEMO**: `RR_MINIMO` volta a recusar antes do desvio do DEMO.
- **Teto de US$ 7 por operação, DEMO e real**: `MT5_HARD_RISK_USD` 9 → 7 no `.env`; se nem o lote mínimo cabe no teto, a entrada é recusada (`[TETO-PERDA]`). Antes o lote mínimo passava por cima do teto.
- `tsc --noEmit`: 0 erros em `src/`.
- **Pendente:** reiniciar o motor para valer (as 4 posições já abertas seguem com stop/alvo atuais; o teto não as altera); commit.

## Commits
- O código desta sessão já foi commitado pela outra sessão que trabalhava na mesma pasta: `8a1948980` (DEMO sem travas, R:R 1:1, teto US$ 7, `modoConta`) e `2b567d893` (real segue o DEMO no treino).
- `MT5_HARD_RISK_USD=7` fica no `.env` (não versionado).

## 7. Reinício com as duas regras e decisão sobre o real
- 14:22: motor reiniciado com R:R 1:1 e teto de US$ 7 (PID 46683). 14:31: outra sessão commitou (`8a1948980`, `2b567d893`) e reiniciou de novo (PID 50025); as duas regras seguem no código.
- Resultado das ~3h sem as duas regras (abertas 11:04–11:52): SOLUSD −9,13, EURUSD −0,37, SPX500 +6,71, XAGUSD −15,45, XETUSD −14,13 (stop em 1 min 23 s); NAS100 aberta. Líquido das fechadas: −US$ 32,37.
- `2b567d893` criou `MT5_LIVE_SAME_AS_DEMO` (ligada por padrão): durante o treino a conta real segue as regras do DEMO. **Cleber confirmou: SIM.**
- Memória atualizada (`feedback_demo_sem_travas.md`): DEMO e real (durante o treino) sem travas de julgamento; só R:R 1:1, teto de US$ 7, limites do Setup e feed travado.

## 8. Pendências
- Confirmar no log a primeira entrada sob as duas regras (tamanho dentro de US$ 7, R:R ≥ 1:1, ou recusa `[TETO-PERDA]`). Vigia ligada no PID 50025.
- Com a Infinox conectada, o motor opera dinheiro real com essas mesmas regras.
- Feed do SOLUSD repetiu preço 3× às 11:04 (aviso de feed travado), observar.
- Ciclos lentos (~10 min) porque a parte fixa do prompt passa do orçamento; outra sessão está atacando.
- Cuidado com duas sessões reiniciando o motor na mesma pasta: o `restart.sh` apaga o log; a segunda reinicialização (14:31) levou 9 min de log sem cópia.
