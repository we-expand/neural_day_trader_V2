# Sessão 2026-12-02: tamanho das entradas da LLM (risco e alvo em US$)

Resumo da conversa, não é transcrição. Tudo em DEMO. Só o `llm-active-brain/.env` mudou, nenhum código. Motor reiniciado 3 vezes com `./restart.sh`.

## Pedidos do Cleber, em ordem
1. As entradas da LLM estavam saindo com US$ 8 a 10. Ele já tinha pedido por volta de US$ 15 e pediu para ajustar.
2. Perguntou se precisava de restart ou commit. Restart eu já tinha feito. Commit não precisa, porque o `.env` não vai para o git.
3. Disse que ela "já está pronta para capturar mais receita". Respondi que o tamanho maior multiplica ganho e perda na mesma proporção e que não melhora o acerto. No dia anterior foram 7 fechadas, líquido -US$ 3,91.
4. Perguntou se dava para usar metade do valor. Entendi errado: achei que fosse metade do risco (~US$ 7,50).
5. Corrigiu: queria **capturar US$ 11 a 12 no máximo** por entrada, ou seja, o ganho no alvo.
6. Depois decidiu **testar capturando US$ 15 só hoje**. O argumento dele: acerto alto, 2º dia seguido de vitória, 5 dias de vitória antes do reajuste e "ela está com mais conhecimento".
7. Não quis lembrete agendado para voltar amanhã.

## Como o tamanho é calculado (`tools.ts`, ~linhas 3147-3245)
- O lote sai do **ganho-alvo**: `MT5_TARGET_REWARD_USD` (padrão 5,5) × saldo/referência × `MT5_LOT_MULTIPLIER` (2,7) × `MT5_HEAVY_MULTIPLIER` (2,0 se a entrada for "forte"). Com o padrão, dá US$ 14,85, e US$ 29,70 na "forte".
- Depois disso entram os tetos de perda no stop:
  - `saldo × MT5_MAX_RISK_PCT_PER_TRADE × 2,7`
  - `MT5_HARD_RISK_USD`
  - O piso de lote (`MIN_LOTS` × 2,7) é aplicado antes do teto em US$.
- A causa dos US$ 8 a 10: `MT5_HARD_RISK_USD=8` (posto em 01/12) e `0.03 × 2,7 × ~US$ 100 ≈ US$ 8,10` cortavam o lote.

## Estado final do `.env` (vale para o teste de hoje)
| Variável | Antes | Agora |
|---|---|---|
| `MT5_HARD_RISK_USD` | 8 | **15** |
| `MT5_MAX_RISK_PCT_PER_TRADE` | 0.03 | **0.056** (~US$ 15,10 com US$ 100) |
| `MT5_TARGET_REWARD_USD` | (padrão 5,5) | **5.5** explícito: alvo ~US$ 14,85 |
| `MT5_HEAVY_MULTIPLIER` | (padrão 2,0) | **1.0**: "forte" não dobra mais, o máximo é ~US$ 15 |

Na partida, o motor avisa que 0.056 é diferente do padrão esperado (0.03). Foi intencional.

## Para amanhã (decisão do Cleber)
Para voltar ao teto de ~US$ 11,60: trocar `MT5_TARGET_REWARD_USD=5.5` por `4.3` e rodar `./restart.sh`. Há um comentário no `.env` lembrando disso.

## Backups e logs
- `.env.bak-20261202-pre-risco15`: antes de tudo (risco 8 / 0.03).
- `.env.bak-20261202-pre-alvo12`: antes de pôr o alvo em 4.3.
- Logs anteriores: `llm-brain.log.antes-risco15-0212`, `llm-brain.log.antes-alvo12-0212`, `llm-brain.log.antes-teste15-0212`.

## Ressalvas que deixei registradas
- Um tamanho maior multiplica o resultado que o motor já tem. Não cria vantagem.
- Com ~US$ 100 de saldo, 3 stops seguidos levam ~US$ 45. O limite de perda diária só vale na conta real.
- A sequência de vitórias ainda é pouca amostra.
- O modelo não aprende sozinho entre os dias. O que muda é o contexto que ele recebe (método, histórico de trades, travas).
- Para avaliar o teste: líquido depois do custo e número de stops tomados com o tamanho de ~US$ 15.
- O ganho planejado só aparece se a operação bater o alvo. Stop protegido ou trailing podem fechar antes.

## Pendente
- Conferir no log (`[SIZING DEBUG]`) se a próxima entrada saiu com alvo de ~US$ 14,85.
- No fim do dia, balanço do teste e decisão sobre voltar para 4.3.
- Commit: só deste `.md` (opcional).
