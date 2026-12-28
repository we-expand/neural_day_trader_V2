# Roteiro: Supabase self-hosted em VPS (Neural DayTrader)

Status: **rascunho para execução.** Nada disto foi rodado. Não toca produção até a seção 9.

Premissas (ver [SUPABASE_INVENTARIO_PARIDADE_2026-12-09.md](SUPABASE_INVENTARIO_PARIDADE_2026-12-09.md)):
- VPS: 4 vCPU, 8 GB RAM, 80 GB SSD, Ubuntu 24.04 LTS (recomendado: Hetzner CX33; alternativa OVH VPS-2). Confirmar requisitos atuais na [documentação oficial](https://supabase.com/docs/guides/self-hosting/docker).
- Domínio próprio com DNS gerenciado (ex.: `api.SEUDOMINIO.com` para a API, `studio.SEUDOMINIO.com` só se precisar de painel).
- Projeto remoto atual continua intacto até o corte (seção 9).

Convenção: `⚠️` marca o que depende de confirmação na documentação vigente no dia da execução.

---

## 1. Comprar e criar o servidor (ação sua)

1. Criar conta no provedor. Pagamento e dados pessoais são seus.
2. Criar o servidor: Ubuntu 24.04, 4 vCPU / 8 GB / 80 GB, região na Europa (mais perto da Vercel e da MetaAPI; confirmar a latência depois).
3. Adicionar sua **chave SSH pública** na criação. Não usar senha de root.
4. Anotar o IP público.
5. No DNS, criar registro `A`: `api` → IP do servidor. Sem proxy (nuvem laranja desligada) se usar Caddy com Let's Encrypt.

## 2. Acesso e endurecimento inicial (no servidor, via SSH)

```bash
ssh root@IP_DO_SERVIDOR
adduser deploy && usermod -aG sudo deploy
rsync --archive --chown=deploy:deploy ~/.ssh /home/deploy   # copia sua chave
```

Depois, em **outro terminal**, teste `ssh deploy@IP_DO_SERVIDOR` antes de continuar. Só então desative login de root e senha:

```bash
sudo sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/; s/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo systemctl restart ssh
```

Firewall: liberar só SSH, HTTP e HTTPS.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
```

Atualizações automáticas e proteção contra força bruta:

```bash
sudo apt update && sudo apt -y upgrade
sudo apt -y install unattended-upgrades fail2ban
sudo dpkg-reconfigure -plow unattended-upgrades
```

**Não** expor 5432 (Postgres), 8000 (Kong direto) nem o Studio na internet. Só 80/443 passam pelo Caddy (passo 4).

## 3. Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker deploy
# sair e entrar de novo na sessão SSH, depois:
docker version && docker compose version
```

Confirmar que o Compose V2 está presente (`docker compose version`).

## 4. Stack Supabase self-hosted

```bash
mkdir -p ~/supabase && cd ~/supabase
git clone --depth 1 https://github.com/supabase/supabase tmp
cp -rf tmp/docker/* .
rm -rf tmp
cp .env.example .env
```

⚠️ Gerar as chaves (JWT, anon, service_role, senha do Postgres, chaves do Realtime). Seguir o script oficial do repositório (`utils/generate-keys.sh` ou equivalente). **Guardar os valores no seu cofre de senhas, não no git.**

Editar `.env` com, no mínimo:
- `POSTGRES_PASSWORD`, `JWT_SECRET`, `ANON_KEY`, `SERVICE_ROLE_KEY`
- `API_EXTERNAL_URL=https://api.SEUDOMINIO.com`
- `SUPABASE_PUBLIC_URL=https://api.SEUDOMINIO.com`
- `SITE_URL` = URL do frontend (Vercel/produção)
- `ADDITIONAL_REDIRECT_URLS` com os aliases `dev` e produção
- SMTP real (ver seção 8)

Subir:

```bash
docker compose pull
docker compose up -d
docker compose ps    # todos healthy
```

Se algum container cair em loop, `docker compose logs <servico>` antes de qualquer outra mudança.

## 5. HTTPS com Caddy (entrada pública)

Instalar Caddy no host e apontar `api.SEUDOMINIO.com` para o Kong do Supabase (porta local 8000, conferir no compose):

```
api.SEUDOMINIO.com {
    reverse_proxy localhost:8000
}
```

```bash
sudo apt -y install caddy
sudo systemctl reload caddy
curl -I https://api.SEUDOMINIO.com/rest/v1/   # deve responder, não 502
```

⚠️ Confirmar a porta do gateway no `docker-compose.yml` da versão baixada.

## 6. Dados e schema (ensaio, sem produção)

Fazer **no servidor novo**, com o remoto só para leitura.

1. Exportar do remoto (na sua máquina, com a senha do banco):
   ```bash
   supabase link --project-ref wyvdsxtcmizettljxtbg
   supabase db dump -f schema.sql
   supabase db dump --data-only -f data.sql
   ```
   ⚠️ Confirmar flags com `supabase db dump --help`. Exportar também o schema `auth` (usuários).
2. Copiar os dumps para o servidor (`scp`).
3. Restaurar no Postgres do container (`docker compose exec db psql -U postgres -f ...`), começando pelo schema.
4. Conferir **contagens e somas** tabela por tabela contra o remoto. Qualquer diferença: parar e investigar.
5. Anotar todos os erros de restauração. Esperado: alguns "already exists" de schemas gerenciados.

## 7. Funções, cron, realtime

**Edge Functions:** copiar `supabase/functions/*` para `~/supabase/volumes/functions/`. Recriar os secrets em `.env` (valores do cofre). Reiniciar com `docker compose restart functions`. ⚠️ Conferir o comando de restart da versão atual.

Checar `verify_jwt` de cada função contra o inventário (seção 10). Dois terços das funções têm `verify_jwt=false`, por isso a configuração precisa ser refeita.

**pg_cron e pg_net:** ⚠️ a documentação oficial de self-host não cita essas extensões. Confirmar que a imagem do Postgres do compose os inclui:

```bash
docker compose exec db psql -U postgres -c "select extname from pg_extension;"
```

Se faltarem, parar e resolver antes do corte (é o item de maior risco desta etapa).

**Cron:** recriar os jobs apontando para a URL interna do gateway (não a pública), exceto `ai-runner-tick`, que segue desativado.

**Realtime:** conferir a publicação `supabase_realtime` com as 8 tabelas do inventário. Testar com um cliente de exemplo.

**Secret em texto puro:** os jobs antigos guardavam `x-runner-secret` no `cron.job`. Recriar com o valor do cofre e **rotacionar** o secret depois do corte.

## 8. Auth e e-mail

- Usuários restaurados do dump de `auth`. Testar login por e-mail e por passkey no alias `dev`.
- SMTP: sem e-mail real, recuperação de senha e confirmação não chegam. Configurar um provedor transacional (ex.: Resend, Postmark, Brevo) em `SMTP_*` no `.env`.
- Passkeys: o RP_ID é o domínio do **frontend**, que não muda. As passkeys cadastradas continuam válidas.

## 9. Backup (obrigatório antes do corte)

O Supabase gerenciado faz backup automático. Aqui quem faz é você.

Dump diário do Postgres com retenção, enviado para armazenamento **fora do servidor**:

```bash
sudo apt -y install rclone
# configurar um remoto (ex.: Backblaze B2 ou S3) com: rclone config
```

Script `~/supabase/backup.sh`:

```bash
#!/usr/bin/env bash
set -euo pipefail
STAMP=$(date +%Y%m%d-%H%M)
DIR=~/supabase/backups; mkdir -p "$DIR"
cd ~/supabase
docker compose exec -T db pg_dump -U postgres -Fc postgres > "$DIR/db-$STAMP.dump"
rclone copy "$DIR/db-$STAMP.dump" REMOTO:supabase-backups/
find "$DIR" -name 'db-*.dump' -mtime +7 -delete
```

Agendar: `crontab -e` → `30 3 * * * ~/supabase/backup.sh >> ~/supabase/backup.log 2>&1`

**Teste de restauração obrigatório:** restaurar um dump em um container temporário e conferir contagens. Backup que nunca foi restaurado não conta.

Também copiar o **log de auditoria** (`ai_trades_audit_log`) no mesmo esquema, porque é registro financeiro.

## 10. Referência: configuração das Edge Functions

| Função | verify_jwt (remoto) |
|---|---|
| ai-runner | false |
| server | true |
| jarvis | false |
| nexus-brain | false |
| nexus-voice | false |
| webauthn | false |
| dev-lab-ai-suggestions | true |
| push-notify | true |
| decision-brain-outcome | false |
| asset-performance-scorecard | false |
| partner-commission-accrual | false |
| fomc-captions | false |
| rapid-processor | true (template, sem uso) |

## 11. Monitoramento

- Uptime externo (ex.: UptimeRobot gratuito) em `https://api.SEUDOMINIO.com/rest/v1/` e no motor.
- Disco: alerta acima de 70%. `ai_brain_activity_log` cresce rápido; definir retenção (ex.: 90 dias) antes de encher o disco.
- Memória e CPU: `docker stats` na primeira semana.
- Logs: `docker compose logs -f` para diagnóstico. Ativar o módulo de logs só se precisar.

## 12. Corte (só com sua aprovação explícita)

Pré-requisitos, todos marcados:
- [ ] Seção 6 conferida (contagens e somas batendo)
- [ ] Seção 7 conferida, incluindo pg_cron e pg_net
- [ ] Seção 8 testada: login e passkey no alias `dev`, e-mail chegando
- [ ] Seção 9: backup diário rodando **e** um teste de restauração feito
- [ ] Motor parado (regra do projeto: só reinicia com sua confirmação)

Sequência:
1. Congelar escrita: motor parado, cron antigo desativado.
2. Dump final do remoto (dados que mudaram desde o ensaio).
3. Restaurar no VPS e conferir contagens de novo.
4. Trocar a URL do Supabase na Vercel (ambiente `dev` primeiro, depois produção).
5. Trocar a URL e as chaves no `llm-active-brain/.env` e subir o motor.
6. Validar: login, leitura de posições, escrita de trade (em DEMO), cron rodando, realtime entregando.
7. Observar 24 a 48 horas antes de qualquer desativação.

**Plano de volta:** o projeto remoto continua intacto. Para voltar, reapontar as URLs para o remoto. Só desativar o remoto depois de dias de operação estável.

## 13. Custos

| Item | Mensal |
|---|---|
| VPS (CX33, se disponível) | ~€9 |
| Domínio (anual dividido) | ~US$1–2 |
| Armazenamento de backup (B2/S3, poucos GB) | ~US$1 |
| SMTP transacional (plano gratuito cobre o volume inicial) | US$0 |
| **Total aproximado** | **~US$12–13** |

Supabase Pro (US$25 + uso) continua até o projeto ser rebaixado ou pausado, **após** a validação.

## 14. Riscos que não somem com o VPS

- Um único servidor: se ele cair, o sistema para. Mitigação: monitoramento e backup testado. Alta disponibilidade real exige segundo servidor, outro projeto.
- Operação: você passa a ser o responsável por atualizações do Supabase, segurança do SO e restauração.
- Posições reais: se o motor cair, nada fecha posição. Recomendação: stop no corretor (já existe no MT5) para proteção independente do motor.
