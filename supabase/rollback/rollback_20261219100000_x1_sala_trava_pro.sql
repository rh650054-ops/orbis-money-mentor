-- Rollback of 20261219100000_x1_sala_trava_pro.sql: restores the 25/10 body (which breaks salas again).
create or replace function public.x1_exigir_pro()
returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_table_name = 'x1_challenges' and tg_op = 'INSERT' and new.opponent_id is not null
     and not public.vant_recursos_pro(new.opponent_id) then
    raise exception 'Esse vendedor ainda não tem o VANT Pro, então não pode entrar no X1' using errcode = 'P0001';
  end if;
  if public.vant_recursos_pro(auth.uid()) then return new; end if;
  if tg_op = 'INSERT'
     or (tg_table_name = 'x1_challenges' and old.status in ('pending', 'open')
         and new.status in ('accepted', 'active') and auth.uid() = new.opponent_id) then
    raise exception 'O X1 é do VANT Pro' using errcode = 'P0001';
  end if;
  return new;
end $$;
