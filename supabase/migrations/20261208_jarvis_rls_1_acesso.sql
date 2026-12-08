-- Jarvis, leitura restrita — PARTE 1 de 2 (só acrescenta, não fecha nada).
-- Rodar no SQL Editor. Depois configurar o GitHub Actions e só então rodar a
-- parte 2 (20261208_jarvis_rls_2_fechar.sql).
--
-- ANTES DE RODAR: troque SEU_EMAIL_AQUI pelo e-mail com que você entra no app.
-- Não commite o arquivo com o e-mail preenchido (o repositório é público).

begin;

-- Quem pode ler e revisar o Jarvis pelo app. Não usa public.users.is_admin
-- porque cada usuário pode alterar a própria linha lá.
create table if not exists public.jarvis_leitores (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.jarvis_leitores enable row level security;
revoke all on public.jarvis_leitores from anon, authenticated;
grant select on public.jarvis_leitores to authenticated;
drop policy if exists "ve_a_propria_linha" on public.jarvis_leitores;
create policy "ve_a_propria_linha" on public.jarvis_leitores
  for select to authenticated using (user_id = auth.uid());

insert into public.jarvis_leitores (user_id)
select id from auth.users where lower(email) = lower('SEU_EMAIL_AQUI')
on conflict do nothing;

do $$
begin
  if not exists (select 1 from public.jarvis_leitores) then
    raise exception 'Nenhuma conta com esse e-mail. Troque SEU_EMAIL_AQUI e rode de novo.';
  end if;
end $$;

-- Hash do token de leitura do GitHub Actions. Sem policy: ninguém lê pela API.
create table if not exists public.jarvis_token_leitura (
  id boolean primary key default true check (id),
  hash text not null
);
alter table public.jarvis_token_leitura enable row level security;
revoke all on public.jarvis_token_leitura from anon, authenticated;

-- Única porta de leitura sem login: devolve as tabelas jarvis_* e nada mais.
create or replace function public.jarvis_exportar(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.jarvis_token_leitura
    where hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex')
  ) then
    raise exception 'token de leitura inválido' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'jarvis_knowledge', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at, t.id), '[]')
      from (select * from public.jarvis_knowledge order by created_at, id limit 1000) t),
    'jarvis_decisions', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id), '[]')
      from (select * from public.jarvis_decisions order by created_at desc, id limit 1000) t),
    'jarvis_experiments', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id), '[]')
      from (select * from public.jarvis_experiments order by created_at desc, id limit 1000) t),
    'jarvis_guardrails', (select coalesce(jsonb_agg(to_jsonb(t) order by t.target), '[]')
      from public.jarvis_guardrails t),
    'jarvis_dsr_state', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]')
      from public.jarvis_dsr_state t),
    'jarvis_health_snapshots', (select coalesce(jsonb_agg(to_jsonb(t) order by t.snapshot_time desc), '[]')
      from (select * from public.jarvis_health_snapshots order by snapshot_time desc limit 1000) t),
    'jarvis_alerts', (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc, t.id), '[]')
      from (select * from public.jarvis_alerts order by created_at desc, id limit 200) t)
  );
end;
$$;
revoke all on function public.jarvis_exportar(text) from public;
grant execute on function public.jarvis_exportar(text) to anon;

-- Gera o token. Ele aparece UMA vez no resultado abaixo; só o hash é guardado.
-- Rodar este arquivo de novo troca o token (o antigo deixa de valer).
drop table if exists pg_temp._novo;
create temporary table _novo on commit preserve rows as
select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') as token;

insert into public.jarvis_token_leitura (id, hash)
select true, encode(sha256(convert_to(token, 'UTF8')), 'hex') from _novo
on conflict (id) do update set hash = excluded.hash;

commit;

select token as "COPIE: secret JARVIS_LEITURA_TOKEN" from _novo;
