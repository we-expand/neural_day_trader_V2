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
| Chat no Terminal (modo limpo) | **abre**; resposta a "ok" testada por comando |
| Criar e editar arquivos pelo agente | **não confirmado** (`ola.txt` ainda não existe) |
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

### Modo limpo (recomendado, testado: abre e responde)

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

1. No chat do Terminal, pedir "Crie um arquivo ola.txt com a palavra oi" e conferir o arquivo.
2. Ativar a Proxy Authentication.

## Perguntas e respostas da conversa

| Pergunta ou situação | Resposta |
|---|---|
| Onde se abre a página de administração? | http://127.0.0.1:8082/admin |
| "OpenRouter Proxy" | deixar em branco |
| Chave recusada | valor incompleto; criar chave nova e usar o ícone de copiar |
| Lista de modelos só mostrava NVIDIA | apagar o campo antes de buscar |
| Qual modelo escolher? | o terminado em `:free` (acima) |
| Qual é a pasta separada? | `~/Projects/teste-fcc`, só para teste |
| Rodei o comando e o chat fechou | a opção marcada era "No, exit" |
| Preciso desligar o servidor? | não é obrigatório; recomendado por estar sem senha |
| Posso usar o Claude e o gratuito juntos? | sim, em pastas diferentes |
| Skills e memória vão para o Terminal? | no modo normal, em parte; usar o modo limpo |
| Conectores da conta vão para o Terminal? | não (testado) |
| Lendo este `.md`, ele terá memória de tudo? | não, só do que está escrito |
| Como sair do chat? | `/exit` (ou Control + C duas vezes) |
| Como entrar no chat? | comando do modo limpo (acima) |

## Erro encontrado e resolvido

`API Error: 400 ... sent a system message inside messages`: o chat aberto estava na versão antiga do Claude Code (2.1.283). A atualização (2.1.333) já estava instalada; bastou sair e abrir de novo.

No chat gratuito:
- o topo mostra "Opus 5.5" e "API Usage Billing", mas a configuração salva envia para o Nemotron gratuito do OpenRouter;
- o "auto mode" vem ligado e executa ações sem perguntar; usar **Shift + Tab** para voltar a pedir permissão.

## Outro item tratado na mesma sessão

O commit das lições do vídeo de análise técnica (`402b09dae`) falhou na primeira tentativa por caminho errado (faltava `llm-active-brain/`). Foi refeito e está em `origin/dev`.

## Atualização 2026-12-02: reabertura e teste

Testado de novo e **funcionando** (respondeu no chat).

1. A pasta `~/Projects/teste-fcc` não existia mais. Criar e abrir de uma vez:

```bash
mkdir -p ~/Projects/teste-fcc && cd ~/Projects/teste-fcc && fcc-claude
```

2. Na 1ª vez aparece "Quick safety check". O cursor (❯) começa em **"No, exit"**: Enter direto cancela ("Claude Code didn't start because this folder isn't trusted"). Apertar **↓** até **"Yes, I trust this folder"** (ou a tecla **2**) e só então Enter. Se a seta não funcionar no terminal do painel do app, usar o Terminal do Mac.
3. Depois disso, abrir sempre com:

```bash
cd ~/Projects/teste-fcc && fcc-claude
```

4. Teste rápido: digitar `responda apenas: ok`. Erro 429 (limite) → trocar modelo no painel para `open_router/openrouter/free`. Erro 400 "system message" → `/exit` e abrir de novo.

Mesma regra de antes: usar só em `teste-fcc`, nunca no Neural Day Trader.

Na mesma sessão de 02/12 (outro assunto): as 3 posições US30 da conta real (`1250741068`, `1250741055`, `1250736036`) ainda apareciam no DEMO porque a restauração da sessão ao abrir a página usava o filtro antigo. Corrigido em `useApexLogic.ts` (restauração passa a usar `isRealTrade`); commit pendente do Cleber; não conferido na tela.
