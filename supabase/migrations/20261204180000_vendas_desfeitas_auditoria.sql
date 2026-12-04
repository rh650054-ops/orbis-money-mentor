-- Undo a sale without losing it (Rick, 04/12/2026).
-- Every sale removed from defcon_sales — "Desfazer" pill, delete in the list, the burst card, the
-- server ledger, old app builds — is first copied whole into defcon_vendas_desfeitas (who, when).
-- Undo is never a definitive deletion: an admin can put the sale back exactly as it was
-- (defcon_venda_restaurar). Undoing twice records once. The stock trigger already returns the stock
-- on delete and takes it again on restore; bank entries (auto_detected_sales) are never touched.
-- When an account is deleted (LGPD), its audit rows go with it and nothing is copied during that
-- deletion.
-- Rollback: drop trigger defcon_sales_desfeita on public.defcon_sales; the table can stay.

create table if not exists public.defcon_vendas_desfeitas (
  id uuid primary key,                       -- the sale's own id
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid,
  linha jsonb not null,                      -- the whole row as it was
  desfeita_em timestamptz not null default now(),
  desfeita_por uuid default auth.uid(),
  restaurada_em timestamptz,
  restaurada_por uuid
);
create index if not exists defcon_vendas_desfeitas_user on public.defcon_vendas_desfeitas (user_id, desfeita_em desc);
alter table public.defcon_vendas_desfeitas enable row level security;
revoke all on public.defcon_vendas_desfeitas from public, anon, authenticated;
grant select on public.defcon_vendas_desfeitas to authenticated;
drop policy if exists defcon_vendas_desfeitas_dono on public.defcon_vendas_desfeitas;
create policy defcon_vendas_desfeitas_dono on public.defcon_vendas_desfeitas for select to authenticated using (user_id = auth.uid());

create or replace function public.defcon_venda_guardar_desfeita() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- account being deleted: nothing to keep
  if old.user_id is null or not exists (select 1 from auth.users u where u.id = old.user_id) then
    return old;
  end if;
  insert into public.defcon_vendas_desfeitas (id, user_id, session_id, linha)
  values (old.id, old.user_id, old.session_id, to_jsonb(old))
  on conflict (id) do update
     set linha = excluded.linha, session_id = excluded.session_id, desfeita_em = now(), desfeita_por = auth.uid(),
         restaurada_em = null, restaurada_por = null
   where defcon_vendas_desfeitas.restaurada_em is not null;  -- deleted again after a restore
  return old;
end $$;
revoke all on function public.defcon_venda_guardar_desfeita() from public, anon, authenticated;

drop trigger if exists defcon_sales_desfeita on public.defcon_sales;
create trigger defcon_sales_desfeita before delete on public.defcon_sales
  for each row execute function public.defcon_venda_guardar_desfeita();

create or replace function public.defcon_venda_restaurar(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d public.defcon_vendas_desfeitas%rowtype;
begin
  if not (public.is_orbis_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception 'apenas admin';
  end if;
  select * into d from public.defcon_vendas_desfeitas where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'nao_encontrada'); end if;
  if d.restaurada_em is not null or exists (select 1 from public.defcon_sales s where s.id = p_id) then
    return jsonb_build_object('ok', true, 'motivo', 'ja_restaurada');
  end if;
  insert into public.defcon_sales select * from jsonb_populate_record(null::public.defcon_sales, d.linha);
  update public.defcon_vendas_desfeitas set restaurada_em = now(), restaurada_por = auth.uid() where id = p_id;
  return jsonb_build_object('ok', true, 'motivo', 'restaurada');
end $$;
revoke all on function public.defcon_venda_restaurar(uuid) from public, anon;
grant execute on function public.defcon_venda_restaurar(uuid) to authenticated;
