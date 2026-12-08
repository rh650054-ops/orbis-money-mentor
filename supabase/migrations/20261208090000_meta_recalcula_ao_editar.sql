-- 08/12 (Rick): "por mais que ele edite a meta no DEFCON ele fica com a meta desatualizada".
-- Root cause 1 (proven): meta_do_dia() returns today's cached metas_dia row unless it is older
-- than 12 h. Editing the planning (profiles: monthly_goal, days, hours, base goal, adaptive mode)
-- or creating / changing / ending a profit mission (objetivos_lucro, from "Lucro no bolso" or the
-- Planejar tab) did not touch that row, so the DEFCON kept the old goal until the night recalc.
-- Fix: those changes mark today's (and any future) cached rows as stale, so the next read
-- recalculates them. Nothing else changes: same formula, past days untouched (only the
-- calculada_em of the cache rows from today on is set back), no row deleted.

create or replace function public.vant_meta_marcar_velha(p_user uuid)
returns void language sql security definer set search_path to 'public' as $$
  update public.metas_dia set calculada_em = '-infinity'
   where user_id = p_user and dia >= (now() at time zone 'America/Sao_Paulo')::date;
$$;
revoke all on function public.vant_meta_marcar_velha(uuid) from public, anon, authenticated;

create or replace function public.tg_vant_meta_perfil() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.monthly_goal is distinct from old.monthly_goal or new.goal_hours is distinct from old.goal_hours
     or new.working_days is distinct from old.working_days or new.base_daily_goal is distinct from old.base_daily_goal
     or new.meta_adaptativa is distinct from old.meta_adaptativa then
    perform public.vant_meta_marcar_velha(new.user_id);
  end if;
  return new;
end $$;
revoke all on function public.tg_vant_meta_perfil() from public, anon, authenticated;

create or replace function public.tg_vant_meta_missao() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  perform public.vant_meta_marcar_velha(coalesce(new.user_id, old.user_id));
  return coalesce(new, old);
end $$;
revoke all on function public.tg_vant_meta_missao() from public, anon, authenticated;

drop trigger if exists vant_meta_perfil on public.profiles;
create trigger vant_meta_perfil after update on public.profiles
  for each row execute function public.tg_vant_meta_perfil();

drop trigger if exists vant_meta_missao on public.objetivos_lucro;
create trigger vant_meta_missao after insert or update or delete on public.objetivos_lucro
  for each row execute function public.tg_vant_meta_missao();
