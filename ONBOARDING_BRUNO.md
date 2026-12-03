# Onboarding técnico — Neural Day Trader

Bem-vindo, Bruno. Este guia é o caminho curto. O `CLAUDE.md` tem o histórico completo de decisões (longo, consulte só quando precisar de detalhe).

## O que é
SaaS de trading quantitativo: React 18 + TypeScript + Vite + Supabase + MetaAPI (MT5). Corretora de referência: Infinox. Modo DEMO (dados reais, execução virtual) e LIVE (conta do usuário via MetaAPI).

## Arquitetura (onde cada coisa roda)
| Parte | Pasta | Onde roda |
|---|---|---|
| Frontend | `src/` | Vercel (deploy automático por push) |
| Backend / Edge Functions | `supabase/functions/` | Supabase (projeto `wyvdsxtcmizettljxtbg`) |
| Motor de decisão da IA (LLM Brain) | `llm-active-brain/` | Processo Node, hoje na máquina do Cleber |
| Relay de preços em streaming | `streaming-relay/` | Processo Node, hoje na máquina do Cleber |
| Pesquisa / backtests | `research/` | Local |

Obs.: Edge Functions NÃO sobem com `git push`: `supabase functions deploy <nome>`.

## Branches
- Trabalho e testes: **`dev`** (alias Vercel `neural-day-trader-v2-git-dev-cleber-coutos-projects.vercel.app`).
- `main`: produção, **em manutenção de propósito** (serve página "Em construção"). Não mergear sem decisão do Cleber.
- Nunca testar em URL de deploy com hash: é congelada.

## Rodar o frontend
```bash
npm install
npm run dev        # Vite
npm run validate   # gate obrigatório antes de mexer no motor de decisão
```

## Variáveis de ambiente
Peça os valores ao Cleber (nunca pelo repo). Modelos em `.env.example`, `llm-active-brain/.env.example` e `streaming-relay/.env.example`.

## Regras do projeto
- Nunca fabricar dado (preço, indicador, backtest). Sem fonte real = erro explícito.
- Nenhuma alegação de "edge" sem validação estatística (amostra, walk-forward, custo real).
- Corrigir registro financeiro nunca por `UPDATE` silencioso em `ai_trades` (há trilha de auditoria).
- Motor de IA: não reiniciar nem mudar parâmetros de stop/alvo sem alinhar com o Cleber (há protocolo de teste em andamento).
- Comunicação em português do Brasil.

## Por onde começar
1. Ler `research/AI_BRAIN_SPEC.md` (fonte de verdade do cérebro de decisão).
2. Ler a seção "COMEÇE AQUI" do `CLAUDE.md` (estado atual).
3. Ler o `SESSAO_*.md` mais recente (handoff).
