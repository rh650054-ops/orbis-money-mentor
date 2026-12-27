-- The CRM support list counts the test from the sign-up time. For whoever marked a day it must count
-- from the marked day (or a person still in the test shows as ended). Nobody else changes.
-- The function lives only in production: patched in place, and refused if its text is not the expected.
do $$
declare
  v_def text := pg_get_functiondef('public._crm_suporte_lista_interno'::regproc);
  v_velho text := '- coalesce(u.trial_started_at, u.trial_start, u.quando)::date) as elapsed';
  v_novo text := '- case when exists (select 1 from public.comeco_combinados m where ''user:''||m.user_id = u.chave)'
    || ' then least((now() at time zone ''America/Sao_Paulo'')::date, u.trial_start)'
    || ' else coalesce(u.trial_started_at, u.trial_start, u.quando)::date end) as elapsed';
begin
  if position(v_novo in v_def) > 0 then return; end if;
  if position(v_velho in v_def) = 0 then raise exception '_crm_suporte_lista_interno mudou: conferir antes de aplicar'; end if;
  execute replace(v_def, v_velho, v_novo);
end $$;
