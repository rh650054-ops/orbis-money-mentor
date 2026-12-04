-- ============================================================================================
-- VANT Financial Core (29/11/2026): the bank reading of 20261129260000 takes ~2-3 s per call in
-- production (the same reading the Relatório already pays for). It is now read from a small cache,
-- refreshed when the seller opens the Resumo or the Relatório (financeiro_mes / financeiro_periodo),
-- at most every 10 minutes: the first time over all days with money not received (≤ 400 days), then
-- only the last 7 days (the Pix of a day arrives before the next journey). The cap by what the day
-- did not receive is applied at read time, so an edited day is never over-counted.
-- Rollback: re-run calotes_banco_auto_de of 20261129260000 and the financeiro_mes /
-- financeiro_periodo of 20261129140000 / 20261129170000; drop the two tables and the function.
-- ============================================================================================

create table if not exists public.calote_banco_auto (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  recuperado numeric not null,
  primary key (user_id, dia)
);
create table if not exists public.calote_banco_auto_em (
  user_id uuid primary key references auth.users(id) on delete cascade,
  atualizado_em timestamptz not null
);
alter table public.calote_banco_auto enable row level security;
alter table public.calote_banco_auto_em enable row level security;
revoke all on public.calote_banco_auto, public.calote_banco_auto_em from public, anon, authenticated;

create or replace function public.calotes_banco_atualizar(p_user uuid) returns void
language plpgsql volatile security definer set search_path = public as $$
declare v_em timestamptz; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_de date;
begin
  if p_user is null or to_regprocedure('public.ranking_valor_dias(date,date,uuid)') is null then return; end if;
  select atualizado_em into v_em from public.calote_banco_auto_em where user_id = p_user;
  if v_em > now() - interval '10 minutes' then return; end if;
  if not pg_try_advisory_xact_lock(hashtext('calote_banco_auto'), hashtext(p_user::text)) then return; end if;  -- another tab is refreshing
  select greatest(min(ds.date), v_hoje - 400) into v_de from public.daily_sales ds
   where ds.user_id = p_user and coalesce(ds.total_debt, 0) > 0 and (v_em is null or ds.date >= v_hoje - 7);
  if v_de is not null then
    delete from public.calote_banco_auto where user_id = p_user and dia >= v_de;
    insert into public.calote_banco_auto (user_id, dia, recuperado)
      select p_user, b.dia, b.recuperado from public.calote_banco_de(p_user, v_de, v_hoje) b where b.recuperado > 0
      on conflict (user_id, dia) do update set recuperado = excluded.recuperado;
  end if;
  insert into public.calote_banco_auto_em (user_id, atualizado_em) values (p_user, now())
    on conflict (user_id) do update set atualizado_em = excluded.atualizado_em;
end $$;
revoke all on function public.calotes_banco_atualizar(uuid) from public, anon, authenticated;

create or replace function public.calotes_banco_auto_de(p_user uuid) returns table (dia date, auto numeric)
language sql stable security definer set search_path = public as $$
  select a.dia, round(least(a.recuperado, ds.total_debt), 2)
    from public.calote_banco_auto a
    join public.daily_sales ds on ds.user_id = a.user_id and ds.date = a.dia
   where a.user_id = p_user and coalesce(ds.total_debt, 0) > 0
$$;
revoke all on function public.calotes_banco_auto_de(uuid) from public, anon, authenticated;

-- the two screens refresh the reading before answering (same answer otherwise)
create or replace function public.financeiro_mes(p_mes date default null) returns jsonb
language plpgsql volatile security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.financeiro_core_contas c where c.user_id = auth.uid()) then return null; end if;
  perform public.calotes_banco_atualizar(auth.uid());
  return public.financeiro_mes_de(auth.uid(), coalesce(p_mes, (now() at time zone 'America/Sao_Paulo')::date));
end $$;
create or replace function public.financeiro_periodo(p_de date, p_ate date) returns jsonb
language plpgsql volatile security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.financeiro_core_contas c where c.user_id = auth.uid()) then return null; end if;
  perform public.calotes_banco_atualizar(auth.uid());
  return public.financeiro_periodo_de(auth.uid(), p_de, p_ate);
end $$;
revoke all on function public.financeiro_mes(date), public.financeiro_periodo(date, date) from public, anon;
grant execute on function public.financeiro_mes(date), public.financeiro_periodo(date, date) to authenticated;
