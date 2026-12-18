# Sessão 2026-12-03 — Volta à configuração de 01/12 e meta de 70% de acerto

## Pedido do Cleber
"A LLM saiu do prumo." Pediu para voltar à configuração de um dia bom e evoluir a partir dela. Meta: **acerto médio de 70%** (60–65% já aceitável), perdendo pouco quando perde.

## Caminho da decisão (3 candidatos avaliados, mesma sessão DEMO `6dd86e32`)
| Dia | Entradas | Acertos | Acerto | Líquido | Observação |
|---|---|---|---|---|---|
| 26/11 | 11 | 9 | 82% | +6,07 | 7 "acertos" eram stops com US$1–6; 1 ouro −28,84 levou quase tudo. 27/11 (56%) e 28/11 (37%) com a mesma config. |
| 12–15/11 | 33 | 25 | 76% | +106 | 15/11 = sábado, só cripto, 6 entradas (amostra pequena). |
| **01/12 (escolhido)** | 16 | 9 | **56%** | **+25,37** | Lucro porque ganho > perda (BTC +21,60, NAS +12,31, ouro +8,97; maior perda −9,30). |

Decisão final do Cleber: **01/12**. "Deixar ela performar de novo igual e trabalhar em cima dessa performance."

## O que foi feito
- `llm-active-brain/.env` = cópia de `.env.bak-20261202-pre-risco15` (último estado antes das mudanças de 02/12):
  - NVIDIA `nemotron-3-ultra-550b-a55b`, risco 3%/entrada, `MT5_HARD_RISK_USD=8`, expansão off, FOMC off.
  - **`MT5_LIVE_EXECUTION_ENABLED=false`** (só DEMO).
  - Saíram as mudanças de 02/12: risco 6,9%, alvo US$12,4, peso ~US$4,25, teto US$18,6, LIVE ligado.
- `.env` anterior salvo em `.env.bak-20261203-pre-volta-26-11` (está com esse nome porque foi salvo na 1ª tentativa, de 26/11).
- Código **não** foi revertido (segue HEAD; lições de vídeo, 1 posição/ativo e correções do LIVE continuam).
- Motor reiniciado (~12h20 BRT), 1 processo, ciclo 1 normal. Adotou 2 posições abertas na config anterior: UK100 LONG e UKOUSD SHORT (fora da contagem). Aviso: UK100/UKOUSD repetindo preço (possível feed travado) — vigiar.
- Memória: `project_meta_70_acerto_volta_26-11.md`.

## Como julgar daqui pra frente
- Rodadas de 10 entradas, contadas a partir do restart de 03/12, por entrada (não por parcial).
- Acerto **e** líquido juntos. Referência: 01/12 = 56% / +US$25. Meta: 70%.
- Primeira suspeita se perder dinheiro com acerto alto: tamanho do ouro (~5x o nocional dos outros).

## Pendências
- Confirmar 1ª rodada de 10.
- LIVE proibido com esta config; para voltar ao real, rever risco/peso de 02/12 antes.
- CLAUDE.md: incluir linha no "COMECE AQUI" apontando para este arquivo.
