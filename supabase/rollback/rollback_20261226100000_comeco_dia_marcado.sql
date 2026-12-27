-- FAST way back, no data touched: update public.comeco_config set ligado = false;
--   new accounts go back to the old start; whoever already marked keeps the dates they were promised.
-- FULL way back (run rollback_20261226101000 first; after the app version that calls these functions is gone):
do $$ begin perform cron.unschedule('comeco-avisos'); exception when others then null; end $$;
-- the test days go back to counting from the sign-up; trial_end is NOT cut (promised to the person)
update public.profiles p set trial_start = c.cadastro from public.comeco_combinados c where c.user_id = p.user_id;
drop function if exists public.comeco_chave_do_aviso(jsonb, text), public.comeco_aviso_morto(uuid), public.comeco_avisos_pegar(timestamptz), public.comeco_guardar_aviso(text),
  public.comeco_marcar(date, integer), public.comeco_estado(), public._comeco_pode_marcar(uuid), public.comeco_fim_do_teste(date, date);
drop table if exists public.comeco_combinados, public.comeco_chave, public.comeco_config;

