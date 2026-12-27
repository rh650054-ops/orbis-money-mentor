-- The API of the database refuses an UPDATE without WHERE ("UPDATE requires a WHERE clause"), so the
-- first round of comeco-avisos could not store the notice key. Same function, now with the WHERE.
create or replace function public.comeco_chave_do_aviso(p_privada jsonb default null, p_publica text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if p_privada is not null and p_publica is not null then
    insert into public.comeco_chave (privada) values (p_privada) on conflict do nothing;
    if found then update public.comeco_config set vapid_publica = p_publica where id; end if;
  end if;
  return (select privada from public.comeco_chave);
end $$;
