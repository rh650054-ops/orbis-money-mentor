-- Run BEFORE dropping comeco_combinados.
do $$
declare
  v_def text := pg_get_functiondef('public._crm_suporte_lista_interno'::regproc);
  v_velho text := '- coalesce(u.trial_started_at, u.trial_start, u.quando)::date) as elapsed';
  v_novo text := '- case when exists (select 1 from public.comeco_combinados m where ''user:''||m.user_id = u.chave)'
    || ' then least((now() at time zone ''America/Sao_Paulo'')::date, u.trial_start)'
    || ' else coalesce(u.trial_started_at, u.trial_start, u.quando)::date end) as elapsed';
begin
  execute replace(v_def, v_novo, v_velho);
end $$;
