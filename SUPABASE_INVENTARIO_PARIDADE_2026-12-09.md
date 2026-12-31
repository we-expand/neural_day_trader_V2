# Inventário do Supabase para paridade (2026-12-09)

Projeto: `Neural DayTrader` (ref `wyvdsxtcmizettljxtbg`, eu-west-1, Postgres 17.6.1).
Org: `We Expand` (plano Pro, cobrança por uso).

Objetivo: reproduzir em infra própria (self-host) tudo que está configurado hoje, sem perda de função nem de dado.
Este arquivo NÃO contém valores de secret. Onde aparece um secret, só o nome.

---

## 1. Schema `public` (tabelas)

Todas com RLS ligado, exceto onde indicado. Tamanho e linhas são estimativas do momento.

| Tabela | Tamanho | Linhas (aprox.) |
|---|---|---|
| ai_brain_activity_log | 452 MB | 291.771 |
| ohlcv_data | 269 MB | 883.472 |
| ai_decisions | 59 MB | 90.086 |
| ai_trades_audit_log | 93 MB | 17.999 |
| ai_decision_brain_shadow | 37 MB | 25.888 |
| ai_funnel_snapshots | 35 MB | 33.628 |
| market_spread_samples | 14 MB | 14.791 |
| jarvis_alerts | 3,2 MB | 10.966 |
| price_guard_events | 2,5 MB | 10.051 |
| desk_decisions | 2,7 MB | 470 |
| ai_trades | 3 MB | 1.937 |
| ai_portfolio_snapshots | 0,9 MB | 2.939 |
| ai_sessions | 0,35 MB | 132 |
| dev_lab_suggestions | 0,24 MB | 251 |
| ai_user_config | 0,2 MB | 4 |
| llm_tuning_profiles | 0,14 MB | 3 |
| live_account_state | 0,14 MB | 1 |
| platform_commission_ledger | 0,12 MB | 51 |
| broker_credentials | 0,15 MB | 1 |
| kv_store_1dbacac6 | 0,7 MB | 344 |
| jarvis_health_snapshots | 0,11 MB | 390 |
| jarvis_decisions | 0,22 MB | 86 |
| nexus_interactions | 0,17 MB | 113 |
| nexus_alerts | 0,19 MB | 52 |
| metaapi_region_cache | 0,09 MB | 1 |
| asset_performance_scorecard | 0,1 MB | 37 |
| chart_preferences | 0,1 MB | 28 |
| strategies | 0,11 MB | - |
| strategies_legacy_unused | 0,02 MB | - |
| webauthn_credentials / webauthn_challenges | 0,06 / 0,05 MB | - |
| push_subscriptions, users, trades, alerts, alert_history, api_metrics, asset_prices, backtest_results, broker_order_executions, chart_favorite_setup, chart_templates, dev_lab_research_runs, jarvis_dsr_state, jarvis_experiments, jarvis_guardrails, jarvis_knowledge, liquidity_events, metaapi_historical_fetch_slots, news_articles, partner_accounts, partner_commission_entries, partner_payouts, partner_referrals, performance_metrics, social_sentiment, system_logs, user_activity, ai_history_resets, ai_pending_orders, ai_signals, ai_brain_activity_log, market_spread_current/daily (views), desk_agent_scorecard (view), partner_dashboard_summary (view) | pequenos | - |

Views: `desk_agent_scorecard`, `market_spread_current`, `market_spread_daily`, `partner_dashboard_summary`.

Observação: `auth.users` tem 9 usuários; `auth.refresh_tokens` tem ~1.277 linhas. Migrar os usuários preserva login. Sessões podem ser reemitidas.

## 2. Funções SQL (schema `public`)

- Trigger/negócio: `calculate_trade_pnl`, `log_ai_trades_update`, `notify_position_opened`, `update_updated_at_column`, `set_broker_credentials_updated_at`, `partner_accounts_assign_code`, `partner_accounts_protect_privileged_fields`, `partner_commission_block_update`, `generate_referral_code`, `increment_news_views`
- RPC/lógica: `acquire_historical_fetch_slot(p_max, p_ttl_seconds)`, `release_historical_fetch_slot(p_id)`, `owns_broker_account(p_account_id)`
- Extensão pgvector (`array_to_vector`, `cosine_distance`, etc.) e pg_trgm (`similarity`, `gin_trgm_*`) são instaladas pelas extensões, não são lógica nossa.

Schemas auxiliares: `auth` (`uid`, `jwt`, `role`, `email`), `realtime` (`send`, `broadcast_changes`, `list_changes`, etc.), `storage` (funções de bucket/objeto), `vault` (`create_secret`, `update_secret`), `cron` (`schedule`, `unschedule`, `alter_job`).

## 3. Triggers (público)

- `ai_sessions`: update_ai_sessions_updated_at
- `ai_trades`: ai_trades_audit_trigger (AFTER UPDATE, auditoria), trg_notify_position_opened (AFTER INSERT), update_ai_trades_updated_at
- `broker_credentials`: broker_credentials_set_updated_at
- `partner_accounts`: partner_accounts_assign_code (BEFORE INSERT), partner_accounts_protect_privileged_fields (BEFORE UPDATE)
- `partner_commission_entries`: partner_commission_block_update
- `strategies_legacy_unused`: update_strategies_updated_at
- `trades`: calculate_pnl_on_trade_close, update_trades_updated_at
- `users`: update_users_updated_at
- Internos do Supabase (não recriar à mão, vêm com a imagem): `cron_job_cache_invalidate`, `tr_check_filters` (realtime), e os de `storage`.

## 4. Policies RLS (público)

Padrão dominante: `auth.uid() = user_id`. Pontos que exigem atenção na migração:

- `service_role` com `auth.role() = 'service_role'`: policies em `ai_sessions`, `ai_trades_audit_log` (leitura), `asset_performance_scorecard`, `nexus_alerts`, `nexus_interactions`, `price_guard_events`, `jarvis_*` (escrita).
- **Admin por e-mail fixo** em `llm_tuning_profiles` (`clbrcouto@gmail.com`). Para o self-host, decidir se mantém (funciona igual, desde que o JWT traga `email`) ou troca por flag `is_admin` (tabela `users`, já existe).
- Admin por `users.is_admin` em `api_metrics` e `system_logs`.
- `market_spread_samples` e `social_sentiment` com leitura pública (`anon`).
- `partner_payouts_insert_own` tem regra de valor mínimo US$100 e teto por saldo, dentro da policy.

## 5. Cron jobs (`cron.job`)

| jobid | nome | agenda | ativo | alvo |
|---|---|---|---|---|
| 5 | ai-runner-tick | `* * * * *` | **NÃO** | POST `/functions/v1/ai-runner` (com header `x-runner-secret`) |
| 6 | asset-performance-scorecard-recalc | `*/30 * * * *` | sim | POST `/functions/v1/asset-performance-scorecard` (com `x-runner-secret`) |
| 8 | jarvis-analysis-6h | `0 */6 * * *` | sim | POST `/functions/v1/jarvis` |
| 9 | decision-brain-outcome-30min | `*/30 * * * *` | sim | POST `/functions/v1/decision-brain-outcome` |

Os jobs usam `net.http_post` (extensão `pg_net`) e apontam para a URL pública do Supabase. No self-host, a URL muda para a interna ou para o domínio novo, e tudo precisa ser reapontado.

**Achado de segurança:** os comandos dos jobs 5 e 6 têm o valor do `x-runner-secret` em texto puro dentro de `cron.job`. Recomendação: depois da migração, mover o secret para `vault` ou para variável de ambiente, e rotacionar o valor. Não copiar esses valores para docs ou chat.

**Ponto a checar:** o job 5 (`ai-runner-tick`) está desativado de propósito (ver memória do projeto: o motor passou a ser o `llm-active-brain` local). Não reativar por engano na migração.

## 6. Realtime

- Publicação `supabase_realtime` (ativa) inclui: `asset_prices`, `liquidity_events`, `ai_signals`, `trades`, `alerts`, `social_sentiment`, `ai_brain_activity_log`, `live_account_state`.
- `supabase_realtime_messages_publication` existe, sem tabelas próprias.
- Canal usado pelo app: `turbo-main-channel` (broadcast/presence, não depende de tabela).
- Schema `realtime` com `messages` particionada por dia. Partições antigas podem ser descartadas na migração.

## 7. Storage

- **Nenhum bucket** configurado. Nada a migrar em objetos.
- Tabelas do schema `storage` existem (vazias), vêm com a imagem.

## 8. Vault

- `vault.secrets`: **vazio**. Nenhum secret guardado no vault hoje.

## 9. Extensões instaladas

`pgcrypto` (schema extensions), `pg_stat_statements` (extensions), `uuid-ossp` (extensions), `vector` 0.8.0 (public), `pg_trgm` 1.6 (public), `pg_net` 0.19.5 (public), `pg_cron` 1.6.4 (pg_catalog), `supabase_vault` 0.3.1 (vault), `plpgsql`.

As outras ~100 extensões disponíveis não estão instaladas. Não precisa instalar nenhuma delas.

## 10. Edge Functions (13 no remoto)

Fonte local (`supabase/functions/`): 12 pastas. Única sem fonte no repo: `rapid-processor`.

| slug | versão | verify_jwt | fonte no repo | observação |
|---|---|---|---|---|
| ai-runner | 103 | **false** | sim | motor; cron 5 (desativado). Header `x-runner-secret` |
| server | 150 | true | sim | proxy MetaAPI (`/mt5-prices`, `/broker/*` etc.) |
| jarvis | 45 | false | sim | cron 8 |
| nexus-brain | 43 | false | sim | assistente NEXUS |
| nexus-voice | 30 | false | sim | voz |
| webauthn | 13 | false | sim | login biométrico (RP_ID e ORIGIN vêm de secret) |
| dev-lab-ai-suggestions | 16 | true | sim | sugestões da IA no Dev Lab |
| push-notify | 9 | true | sim | notificações push |
| decision-brain-outcome | 15 | false | sim | cron 9 |
| asset-performance-scorecard | 39 | false | sim | cron 6 |
| partner-commission-accrual | 40 | false | sim | apuração de comissão de parceiros (B4) |
| fomc-captions | 9 | false | sim | legendas do FOMC |
| rapid-processor | 52 | true | **não** | template "Hello" do Supabase (recebe `name`, devolve `Hello <name>!`). Sem uso aparente. Está no remoto, guardar o código do painel |

Pontos para a migração:
- `verify_jwt` precisa ser recriado por função (não existe `config.toml` no repo). A tabela acima é a referência.
- Os nomes dos secrets que as funções usam não aparecem na lista de funções. Obter com `supabase secrets list` (só nomes) e conferir o código de cada função.
- Há `import_map` em `ai-runner` e `decision-brain-outcome`, e `import_map` ausente nas outras.

## 11. Migrations

- Registro do Supabase (`supabase_migrations`) mostra só 5 entradas, porque a maioria foi aplicada pelo SQL Editor.
- Repositório: 58 arquivos em `supabase/migrations/`.
- **Conclusão:** as migrations do repo NÃO garantem o schema remoto. Para paridade real, a fonte de verdade é um `pg_dump --schema-only` do banco remoto, não só as migrations.

## 12. Auth (configuração)

- 9 usuários em `auth.users`, 56 sessões ativas, ~1.277 refresh tokens.
- Identidades, MFA (`mfa_factors` com 0 fatores ativos por padrão), SSO/SAML (`sso_providers` vazio), OAuth clients (`oauth_clients`, vazio).
- Tabela `webauthn_*` no schema `auth` e no `public`: duplicadas. Verificar qual é usada pelo código antes de migrar (o código atual usa `public`).
- **Não consegui ler pela ferramenta:** provedores habilitados (e-mail, Google etc.), URLs de redirect, templates de e-mail, SMTP e políticas de senha. Ver no painel: Authentication → Providers / URL Configuration / Email Templates / SMTP.

## 13. Lacunas que precisam de acesso ao painel ou à CLI

| Item | Como obter |
|---|---|
| Provedores de auth, URLs, SMTP, templates | Painel → Authentication (ou API de management) |
| Secrets das Edge Functions (só nomes) | `supabase secrets list` |
| Configurações do projeto (API keys, JWT secret) | Painel → Settings → API. **Não colar no chat.** |
| Custom domains, network restrictions, backups | Painel → Settings |
| Uso real da fatura | Painel → Settings → Usage / Billing |

## 14. Plano de paridade (resumo)

1. Dump completo: `pg_dump --schema-only` + `pg_dump --data-only` (ou `--format=custom`) do banco remoto, mais `auth` e `storage`.
2. Código das funções: baixar as 13 do remoto (incluindo `rapid-processor`) e comparar com `supabase/functions/` do repo.
3. Secrets: listar nomes, guardar valores no cofre local. Rotacionar os que estão em `cron.job`.
4. Subir a stack self-host (Docker Compose oficial do Supabase) em VPS ou no Mac.
5. Restaurar o dump, recriar `verify_jwt` por função, recriar os 4 jobs de cron apontando para a URL nova.
6. Reconfigurar a publicação `supabase_realtime` com as 8 tabelas.
7. Migrar usuários de auth e validar login (e-mail + WebAuthn).
8. Apontar o frontend (Vercel) e o motor (`llm-active-brain`) para a URL nova.
9. Congelar escrita no Supabase antigo durante o corte e fazer dump final.
10. Manter o projeto antigo intacto por um período de segurança antes de desativar.

## 15. Riscos registrados

- Secret `x-runner-secret` em texto puro em `cron.job` (ver seção 5).
- `ai-runner-tick` desativado: não reativar na migração sem decisão.
- Auditoria financeira (`ai_trades_audit_log`) vive no mesmo banco: o backup precisa ser off-site.
- Dados de trade são registros financeiros. Não há "UPDATE silencioso" na migração: copiar linha por linha e conferir contagem e soma antes e depois.
