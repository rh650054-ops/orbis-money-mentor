-- FAST way back: update public.comeco_config set ligado = false, ranking_animado = false;
-- FULL way back (after the app version that calls these functions is gone; run before rollback_20261226100000):
drop function if exists public.ranking_corrida(), public.comeco_dia_extra(integer), public.comeco_perguntar(text, integer),
  public.comeco_agora(integer), public.comeco_resumo();
-- comeco_estado() of 20261226100000 comes back without the new fields
create or replace function public.comeco_estado()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('pode_marcar', false, 'combinado', null) $$;
drop function if exists public._comeco_pode_dia_extra(uuid), public._comeco_dias_vendidos(uuid), public._comeco_conta_nova(uuid);
drop table if exists public.comeco_dia_extra_usado, public.ranking_fechamentos;
alter table if exists public.comeco_config drop column if exists ranking_animado;
