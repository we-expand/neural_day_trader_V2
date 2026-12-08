-- Jarvis, leitura restrita — PARTE 2 de 2 (fecha a leitura).
-- Só rodar DEPOIS que o GitHub Actions do we-expand/jarvis passou usando o
-- token da parte 1. Antes disso o script antigo receberia listas vazias.

begin;

do $$
begin
  if not exists (select 1 from public.jarvis_leitores) then
    raise exception 'jarvis_leitores está vazia: rode a parte 1 primeiro.';
  end if;
end $$;

drop policy if exists "read_jarvis_decisions" on public.jarvis_decisions;
drop policy if exists "read_jarvis_experiments" on public.jarvis_experiments;
drop policy if exists "read_jarvis_knowledge" on public.jarvis_knowledge;
drop policy if exists "read_jarvis_alerts" on public.jarvis_alerts;
drop policy if exists "read_jarvis_health_snapshots" on public.jarvis_health_snapshots;
drop policy if exists "read_jarvis_guardrails" on public.jarvis_guardrails;
drop policy if exists "read_jarvis_dsr_state" on public.jarvis_dsr_state;

do $$
declare t text;
begin
  foreach t in array array['jarvis_decisions','jarvis_experiments','jarvis_knowledge',
    'jarvis_alerts','jarvis_health_snapshots','jarvis_guardrails','jarvis_dsr_state']
  loop
    execute format('drop policy if exists "leitor_le" on public.%I', t);
    execute format(
      'create policy "leitor_le" on public.%I for select to authenticated
       using (exists (select 1 from public.jarvis_leitores l where l.user_id = auth.uid()))', t);
  end loop;
end $$;

-- O motor no navegador de qualquer usuário lê o redutor de tamanho do Jarvis
-- (jarvisSizeMultiplier.ts). Sem isto ele passaria a operar sem a redução.
-- Linhas aplicadas pelo próprio Jarvis não têm e-mail.
drop policy if exists "motor_le_tamanho" on public.jarvis_decisions;
create policy "motor_le_tamanho" on public.jarvis_decisions
  for select to authenticated
  using (status = 'ACTIVE' and target = 'position_size' and approved_by = 'system_auto');

-- Antes, qualquer conta logada podia aprovar ou rejeitar decisões.
drop policy if exists "authenticated_review_jarvis_decisions" on public.jarvis_decisions;
create policy "authenticated_review_jarvis_decisions" on public.jarvis_decisions
  for update to authenticated
  using (status = 'PENDING'
    and exists (select 1 from public.jarvis_leitores l where l.user_id = auth.uid()))
  with check (status in ('ACTIVE', 'REJECTED'));

commit;

-- Para desfazer a leitura (volta a ficar pública), em cada tabela:
--   create policy "read_<tabela>" on public.<tabela> for select using (true);
