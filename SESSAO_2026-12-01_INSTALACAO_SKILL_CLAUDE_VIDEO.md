# Sessão 2026-12-01: skill claude-video (`/watch`)

## Conversa

**Cleber:** instale esta skill para mim, que está no GitHub: `bradautomates/claude-video`.

**Claude:** conferiu antes de instalar e viu que a skill `watch` já existia em `~/.claude/skills/watch`
(data de 30/11). Clonou o repositório numa pasta temporária (commit `03ceb42`, release 0.3.2) e comparou:
arquivos idênticos. Nada foi reinstalado.

Checagem com `setup.py --json`:

- `ffmpeg` 8.1, `ffprobe` 8.1 e `yt-dlp` 2026.11.23 instalados.
- Pronta para uso, em modo local.
- Configuração inicial (primeira execução) ainda não feita.
- Sem chave Gemini, sem WhisperX e sem chave de transcrição: vídeo sem legenda fica sem transcrição.

Uso: `/watch <link ou caminho do vídeo> <pergunta>`.

Opções apresentadas para cobrir vídeos sem legenda:

- **Gemini:** o modelo do Google assiste o vídeo inteiro, com áudio. Chave gratuita em
  https://aistudio.google.com/apikey, colocada pelo próprio Cleber em `~/.config/watch/.env`
  (`GEMINI_API_KEY=`). O vídeo é enviado ao Google.
- **Local:** o vídeo fica na máquina e o WhisperX faz a transcrição (precisa ser instalado).

**Cleber:** manter como está.

**Claude:** a `/watch` fica em modo local. Com legenda, lê imagem e texto; sem legenda, só os quadros,
e não dá para saber o que foi falado.

**Cleber:** salve toda essa conversa em um arquivo .md.

## Estado final

Nenhuma instalação, configuração, código do projeto ou commit foi alterado. O único arquivo novo no
projeto é este.
