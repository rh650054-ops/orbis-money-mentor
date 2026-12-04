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
-- Puts an undone sale back exactly as it was, once. Stock, flavour, loadout, recipe ingredients and
-- the day's cost come back through the defcon_sales stock trigger. The money:
--  * ledger session (totais_servidor): the recalculation trigger derives every total from the sales;
--  * older session: the app had taken the sale out of the block, the session total, the counts and
--    the day, so they are given back here by exactly the sale's amount (never re-summed).
declare
  d public.defcon_vendas_desfeitas%rowtype;
  v public.defcon_sales%rowtype;
  s record; v_bloco uuid; v_venda boolean;
begin
  if not (public.is_orbis_admin() or coalesce(auth.jwt() ->> 'role', '') = 'service_role') then
    raise exception 'apenas admin';
  end if;
  select * into d from public.defcon_vendas_desfeitas where id = p_id for update;
  if not found then return jsonb_build_object('ok', false, 'motivo', 'nao_encontrada'); end if;
  if d.restaurada_em is not null or exists (select 1 from public.defcon_sales x where x.id = p_id) then
    return jsonb_build_object('ok', true, 'motivo', 'ja_restaurada');
  end if;
  v := jsonb_populate_record(null::public.defcon_sales, d.linha);
  insert into public.defcon_sales select v.*;

  select cs.id, cs.date, coalesce(cs.totais_servidor, false) as servidor into s
    from public.challenge_sessions cs where cs.id = v.session_id for update;
  if found and not s.servidor then
    v_venda := not coalesce(v.late, false) and coalesce(v.method, '') <> 'gorjeta';
    v_bloco := public.defcon_bloco_do_plano(v.session_id, coalesce(v.block_index, 0));
    if v_bloco is not null then
      update public.hourly_goal_blocks set
        valor_dinheiro = round(coalesce(valor_dinheiro, 0) + case when coalesce(v.method, 'dinheiro') = 'dinheiro' then v.amount else 0 end, 2),
        valor_pix      = round(coalesce(valor_pix, 0) + case when v.method = 'pix' then v.amount else 0 end, 2),
        valor_cartao   = round(coalesce(valor_cartao, 0) + case when v.method = 'cartao' then v.amount else 0 end, 2),
        valor_gorjeta  = round(coalesce(valor_gorjeta, 0) + case when v.method = 'gorjeta' then v.amount else 0 end, 2),
        achieved_amount = round(coalesce(achieved_amount, 0) + case when v.method = 'gorjeta' then 0 else v.amount end, 2),
        approaches_count = coalesce(approaches_count, 0) + case when v_venda then 1 else 0 end
       where id = v_bloco;
    end if;
    update public.challenge_sessions set total_sold = round(coalesce(total_sold, 0) + v.amount, 2) where id = v.session_id;
    if v_venda then
      insert into public.challenge_blocks (session_id, user_id, block_index, approaches_count, sales_count)
      values (v.session_id, v.user_id, coalesce(v.block_index, 0), 1, 1)
      on conflict (session_id, block_index) do update
        set approaches_count = coalesce(challenge_blocks.approaches_count, 0) + 1, sales_count = coalesce(challenge_blocks.sales_count, 0) + 1;
    end if;
    update public.daily_sales set
      cash_sales = round(coalesce(cash_sales, 0) + case when coalesce(v.method, 'dinheiro') = 'dinheiro' then v.amount else 0 end, 2),
      pix_sales  = round(coalesce(pix_sales, 0) + case when v.method = 'pix' then v.amount else 0 end, 2),
      card_sales = round(coalesce(card_sales, 0) + case when v.method = 'cartao' then v.amount else 0 end, 2),
      tip_sales  = round(coalesce(tip_sales, 0) + case when v.method = 'gorjeta' then v.amount else 0 end, 2),
      total_profit = round(coalesce(total_profit, 0) + case when v.method = 'gorjeta' then 0 else v.amount end, 2)
     where user_id = v.user_id and date = s.date;
  end if;

  update public.defcon_vendas_desfeitas set restaurada_em = now(), restaurada_por = auth.uid() where id = p_id;
  return jsonb_build_object('ok', true, 'motivo', 'restaurada');
end $$;
revoke all on function public.defcon_venda_restaurar(uuid) from public, anon;
grant execute on function public.defcon_venda_restaurar(uuid) to authenticated;
