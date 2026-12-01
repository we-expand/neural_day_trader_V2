# Sessão: instalação do Free Claude Code (30/11 e 01/12/2026)

Registro resumido da sessão. Nenhuma chave de API aparece aqui. Nenhum código do Neural Day Trader foi alterado para esta instalação.

## O pedido

Instalar a "Skill" Free Claude Code do GitHub, com passo a passo para executar no Terminal.

## O que é

- **Não é uma Skill.** É um proxy local em Python (instalado com `uv tool`) que direciona o Claude Code e outros agentes de código para provedores de terceiros.
- Não tem vínculo com a Anthropic. **O código não foi auditado.**
- Repositório correto: `github.com/Alishahryar1/free-claude-code` (termina em **1**; com a letra "l" dá erro 404).
- Versão instalada: 6.19.65. Comandos em `~/.local/bin/fcc-*`.

## O que foi feito

1. Instalação confirmada com `uv tool list`.
2. Servidor iniciado (`fcc-server`); painel em http://127.0.0.1:8082/admin.
3. Chave criada no OpenRouter, sem cobrança.
4. Primeira tentativa de salvar a chave recusada: o valor colado estava incompleto (provavelmente a versão abreviada). Com uma chave nova, salvou.
5. Modelo escolhido e salvo em **Model Config**:
   `open_router/nvidia/nemotron-3-ultra-550b-a55b:free`
6. Pasta de teste criada: `~/Projects/teste-fcc`.

## Estado ao salvar este arquivo

| Item | Estado |
|---|---|
| Servidor | no ar (porta 8082) |
| Chave do OpenRouter | salva em `~/.fcc/.env` |
| Modelo | salvo, o gratuito |
| Teste do modelo pelo servidor | **funcionou** (respondeu em cerca de 2 s) |
| Chat completo no Terminal (ler e editar arquivos) | **não confirmado** |
| Proxy Authentication | **não ativada** (o teste passou sem credencial) |

O `claude` normal não foi afetado: não há `ANTHROPIC_BASE_URL` em `~/.claude/settings.json` nem em `~/.zshrc`.

## Como usar (quando acabarem os créditos do Claude)

O chat gratuito fica no **Terminal**, não no aplicativo do Claude. Os dois podem ficar abertos ao mesmo tempo, com créditos separados, mas não devem mexer na mesma pasta juntos.

1. Abrir o Terminal e rodar (modo normal):

```bash
cd ~/Projects/teste-fcc && fcc-claude
```

2. Na pergunta de confiança, a opção marcada é **"No, exit"**. Usar a seta para baixo até **"Yes, I trust this folder"** e apertar Enter.
3. Escrever o pedido ali mesmo.
4. Para sair do chat: `/exit`.
5. Desligar o servidor (não fecha a janela):

```bash
kill $(lsof -t -iTCP:8082 -sTCP:LISTEN)
```

O `fcc-claude` liga o servidor sozinho, e ele **continua rodando** depois do `/exit`. Rodar `fcc-server` com o servidor já ligado só mostra "FCC is already running", o que não é problema.

Painel (com o servidor ligado):

```bash
open http://127.0.0.1:8082/admin
```

Outros comandos: `fcc-doctor` (diagnóstico) e `fcc-update` (atualização).

## O que vai do Claude para o Terminal

| O que | Vai junto? |
|---|---|
| `CLAUDE.md` global, skills e plugins do Mac (`~/.claude`) | sim (pelo código do programa) |
| Memória e instruções do Neural Day Trader | só se abrir na pasta do projeto |
| Plugin claude-mem (busca em memórias de sessões) | **sim, conectado** (testado) |
| Plugin Vercel | aparece, pede login (testado) |
| Conectores da conta claude.ai (HubSpot, Supabase, Canva etc.) | **não, desativados** (testado) |
| Demais conectores de plugins | não apareceram na lista (testado) |
| Conversas anteriores | não |

O teste foi com `mcp list` na pasta `teste-fcc`. O que o modelo carregar ou consultar é enviado ao provedor.

### Modo limpo (recomendado, ainda não testado)

Abre sem as skills, plugins e memórias do Claude normal:

```bash
cd ~/Projects/teste-fcc && CLAUDE_CONFIG_DIR="$HOME/.claude-fcc" fcc-claude
```

### Dar contexto ao agente gratuito

Ele só sabe o que ler. Para este arquivo (é um resumo, não a memória completa):

```bash
cp /Users/clebercouto/Projects/we-expand/Neural-Day-Trader/SESSAO_2026-12-01_INSTALACAO_FREE_CLAUDE_CODE.md ~/Projects/teste-fcc/
```

Depois pedir no chat: `Leia o arquivo SESSAO_2026-12-01_INSTALACAO_FREE_CLAUDE_CODE.md`.

## Modelo e custo

| Nome | Custo |
|---|---|
| `open_router/nvidia/nemotron-3-ultra-550b-a55b:free` | gratuito, com limite de uso |
| `open_router/nvidia/nemotron-3-ultra-550b-a55b` | pago |
| `nvidia_nim/nvidia/nemotron-3-ultra-550b-a55b` | padrão do programa; usa a conta da NVIDIA |

Preço zero da versão `:free` conferido no catálogo público do OpenRouter em 01/12/2026. Isso pode mudar.

Alternativa se houver erro de limite: `open_router/openrouter/free`.

## Cuidados

- O código que o agente lê é enviado ao provedor do modelo, e modelos gratuitos podem registrar o conteúdo. **Não usar no projeto Neural Day Trader**, que tem chaves em `.env`.
- O servidor escuta em todas as interfaces de rede (`*:8082`). Recomendado ativar **Proxy Authentication** (o local no painel ainda não foi localizado) ou desligar o servidor quando não estiver em uso.
- O modelo escolhido usa a conta do OpenRouter, separada da chave NVIDIA do motor de trading.

## Pendências

1. Testar o chat no Terminal: pedir "Crie um arquivo ola.txt com a palavra oi".
2. Testar o modo limpo.
3. Ativar a Proxy Authentication.

## Outro item tratado na mesma sessão

O commit das lições do vídeo de análise técnica (`402b09dae`) falhou na primeira tentativa por caminho errado (faltava `llm-active-brain/`). Foi refeito e está em `origin/dev`.
