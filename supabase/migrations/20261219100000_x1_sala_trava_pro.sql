-- X1 Sala (group X1, 3+ people) could not be opened since 25/10 (Rick, 19/12/2026).
-- Cause: x1_exigir_pro() runs on x1_challenges AND on x1_salas / x1_sala_participantes, but it
-- read new.opponent_id in a condition shared by all three tables. PL/pgSQL resolves every field
-- of a condition before it short-circuits, and the sala tables have no opponent_id, so every
-- insert there failed with 'record "new" has no field "opponent_id"' (42703) — for Pro users too.
-- Fix: the duel-only checks sit inside their own IF on tg_table_name, so the sala tables never
-- touch opponent_id. Same rules as before: X1 and salas are VANT Pro; a duel cannot invite a
-- seller without Pro. No data changes. Rollback: supabase/rollback/rollback_20261219100000_x1_sala_trava_pro.sql
create or replace function public.x1_exigir_pro()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return new; end if;
  -- duel only: challenging someone without Pro would send an invite they cannot accept
  if tg_table_name = 'x1_challenges' then
    if tg_op = 'INSERT' and new.opponent_id is not null and not public.vant_recursos_pro(new.opponent_id) then
      raise exception 'Esse vendedor ainda não tem o VANT Pro, então não pode entrar no X1' using errcode = 'P0001';
    end if;
  end if;
  if public.vant_recursos_pro(auth.uid()) then return new; end if;
  if tg_op = 'INSERT' then
    raise exception 'O X1 é do VANT Pro' using errcode = 'P0001';
  end if;
  if tg_table_name = 'x1_challenges' then
    if old.status in ('pending', 'open') and new.status in ('accepted', 'active') and auth.uid() = new.opponent_id then
      raise exception 'O X1 é do VANT Pro' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
