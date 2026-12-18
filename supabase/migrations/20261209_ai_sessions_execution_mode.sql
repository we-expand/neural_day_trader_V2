-- 2026-12-09: modo de execução por SESSÃO (DEMO ou LIVE).
-- Antes, o motor decidia real/demo só pela corretora conectada: uma sessão demo
-- de quem tinha conta real conectada virava real quando a chave global estava
-- ligada. Padrão DEMO: nenhuma sessão existente vira real sem ser marcada LIVE.
alter table public.ai_sessions
  add column if not exists execution_mode text not null default 'DEMO'
  check (execution_mode in ('DEMO', 'LIVE'));
