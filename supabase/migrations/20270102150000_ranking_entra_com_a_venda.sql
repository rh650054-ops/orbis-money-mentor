-- The sale itself puts the seller in the month's ranking (02/01/2027).
--
-- Bug: "I am selling and I am not in the ranking". The month's row in leaderboard_stats was only ever
-- CREATED by the app (syncLeaderboardRevenue). In a VANT Quick session (challenge_sessions.
-- totais_servidor) the app no longer writes the day: defcon_recalcular does, in the server, and it never
-- touched the ranking. ranking_atualizar and ranking_virada only update a row that already exists. So on
-- the 1st of each month every Quick seller left the ranking until some other screen happened to sync it,
-- and once in, the row did not follow the sales of whoever has no bank connected.
--
-- Fix: whoever writes the money of the day (daily_sales) puts the seller in, whatever the app version.
--   ranking_linha_garantir  one seller, one month: creates or updates the row. Respects ranking_hidden and
--                           ranking_oculto, never touches a month whose prize is already closed.
--   ranking_venda_entrou    trigger of daily_sales. Creates the row when it is missing (any path). Updates
--                           an existing row only where the app does not: Quick sessions and days of last
--                           month (the app only knows the current month). A problem here NEVER undoes a sale.
--   ranking_virada          (hourly, already existed) also catches whoever is still missing.
-- The amount of past days comes from ranking_dia_cache, like the ranking screen: reading the bank again
-- (ranking_total_mes) takes up to ~0.8 s per seller and cannot run inside a sale.
-- Redoing everyone's positions inside a sale happens for who just entered, and otherwise at most once
-- every 2 minutes for the whole ranking (the pace each phone already had, ranking-recalc.ts).
-- Test: supabase/tests/casos/113_ranking_entra_com_a_venda.sql
-- Rollback: supabase/rollback/rollback_20270102150000_ranking_entra_com_a_venda.sql

-- when each month's positions were last redone by a sale (nobody reads it from the app)
create table if not exists public.ranking_recalculo (mes_referencia text primary key, em timestamptz not null default now());
alter table public.ranking_recalculo enable row level security;
revoke all on table public.ranking_recalculo from public, anon, authenticated;

-- Returns true when the order of the month has to be redone.
create or replace function public.ranking_linha_garantir(p_user uuid, p_mes text)
 returns boolean
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_de date := (p_mes || '-01')::date;
  v_ate date := ((p_mes || '-01')::date + interval '1 month' - interval '1 day')::date;
  v_congelado date := coalesce(public.ranking_congelado_ate(), date '1900-01-01');
  v_nome text; v_foto text; v_total numeric; v_dias integer;
  l public.leaderboard_stats%rowtype;
begin
  if v_ate <= v_congelado then return false; end if;
  select coalesce(nullif(p.nickname, ''), nullif(split_part(coalesce(p.email, ''), '@', 1), ''), 'Usuário'), p.avatar_url
    into v_nome, v_foto
    from public.profiles p
   where p.user_id = p_user and not coalesce(p.ranking_hidden, false) and not coalesce(p.ranking_oculto, false);
  if not found then return false; end if;

  select coalesce(round(sum(case when c.dia <= v_congelado or (c.pelo_banco and c.dia < hoje) then c.valor
                                 else coalesce(d.total_profit, 0) end), 2), 0),
         count(*) filter (where coalesce(d.card_sales, 0) + coalesce(d.pix_sales, 0) + coalesce(d.cash_sales, 0) > 0
                             or coalesce(d.total_profit, 0) > 0)
    into v_total, v_dias
    from public.daily_sales d
    left join public.ranking_dia_cache c on c.user_id = d.user_id and c.dia = d.date
   where d.user_id = p_user and d.date between v_de and least(v_ate, hoje);

  update public.leaderboard_stats ls
     set faturamento_total_mes = v_total, dias_trabalhados_mes = greatest(ls.dias_trabalhados_mes, v_dias)
   where ls.user_id = p_user and ls.mes_referencia = p_mes
     and (ls.faturamento_total_mes is distinct from v_total or ls.dias_trabalhados_mes < v_dias);
  if not found and v_total > 0 then
    insert into public.leaderboard_stats (user_id, nome_usuario, avatar_url, mes_referencia, faturamento_total_mes,
                                          dias_trabalhados_mes, constancia_streak_atual, constancia_maior_streak)
    values (p_user, v_nome, v_foto, p_mes, v_total, v_dias, 1, 1)
    on conflict (user_id, mes_referencia) do nothing;
  end if;

  -- the order only needs redoing when this seller's own place changed
  select * into l from public.leaderboard_stats where user_id = p_user and mes_referencia = p_mes;
  if not found or l.dias_trabalhados_mes <= 0 then return false; end if;
  return l.posicao_faturamento is distinct from (
    select count(*)::int + 1 from public.leaderboard_stats o
     where o.mes_referencia = p_mes and o.dias_trabalhados_mes > 0
       and (o.faturamento_total_mes > l.faturamento_total_mes or (o.faturamento_total_mes = l.faturamento_total_mes and o.id < l.id)));
end $function$;

create or replace function public.ranking_venda_entrou()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
 set lock_timeout to '300ms'  -- a sale never waits in line for the ranking; the hourly net catches up
as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_mes text := to_char(new.date, 'YYYY-MM');
  v_mes_atual boolean := to_char(new.date, 'YYYY-MM') = to_char(hoje, 'YYYY-MM');
  v_livro boolean := coalesce(current_setting('vant.recalculando', true), '') = '1';  -- defcon_recalcular is writing
  v_mudou boolean := false;
begin
  if tg_op = 'UPDATE' then
    if (new.total_profit, new.cash_sales, new.pix_sales, new.card_sales)
       is not distinct from (old.total_profit, old.cash_sales, old.pix_sales, old.card_sales) then return null; end if;
  elsif coalesce(new.total_profit, 0) = 0 then return null;  -- a day opened with cost only
  end if;
  -- last month is still open for a late send; older edits never reopen a past ranking
  if new.date > hoje or not (v_mes_atual or new.date >= hoje - 6) then return null; end if;
  if v_mes_atual and not v_livro
     and exists (select 1 from public.leaderboard_stats where user_id = new.user_id and mes_referencia = v_mes) then
    return null;  -- the app itself updates it, as always
  end if;
  begin v_mudou := public.ranking_linha_garantir(new.user_id, v_mes);
  exception when others then raise warning 'ranking_venda_entrou: linha: %', sqlerrm; end;
  if v_mudou and (
       exists (select 1 from public.leaderboard_stats where user_id = new.user_id and mes_referencia = v_mes and posicao_faturamento is null)
       or not exists (select 1 from public.ranking_recalculo where mes_referencia = v_mes and em > now() - interval '2 minutes')) then
    begin
      insert into public.ranking_recalculo (mes_referencia, em) values (v_mes, now())
      on conflict (mes_referencia) do update set em = excluded.em;
      perform public.recalculate_ranking_positions(v_mes);
    exception when others then raise warning 'ranking_venda_entrou: posicoes: %', sqlerrm; end;
  end if;
  return null;
end $function$;

revoke all on function public.ranking_linha_garantir(uuid, text) from public, anon, authenticated;
revoke all on function public.ranking_venda_entrou() from public, anon, authenticated;
grant execute on function public.ranking_linha_garantir(uuid, text) to service_role;

drop trigger if exists trg_ranking_venda_entrou on public.daily_sales;
create trigger trg_ranking_venda_entrou after insert or update of total_profit, cash_sales, pix_sales, card_sales
  on public.daily_sales for each row execute function public.ranking_venda_entrou();

CREATE OR REPLACE FUNCTION public.ranking_virada()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  m text;
  u uuid;
  n integer := 0;
begin
  begin perform public.banco_revisao_registrar(); exception when others then raise notice 'revisao: %', sqlerrm; end;
  foreach m in array array[to_char(hoje - 1, 'YYYY-MM'), to_char(hoje, 'YYYY-MM')] loop
    -- 02/01/2027: safety net. Whoever sold in the month and has no row enters; whoever has no bank
    -- connected (the loop below never looked at them) gets the row's amount checked against the days.
    for u in
      select s.user_id
        from (select d.user_id, round(sum(coalesce(d.total_profit, 0)), 2) as total
                from public.daily_sales d
               where d.date between (m || '-01')::date and least(hoje, ((m || '-01')::date + interval '1 month' - interval '1 day')::date)
               group by d.user_id) s
        join public.profiles p on p.user_id = s.user_id
        left join public.leaderboard_stats ls on ls.user_id = s.user_id and ls.mes_referencia = m
       where not coalesce(p.ranking_hidden, false) and not coalesce(p.ranking_oculto, false)
         and ((ls.id is null and s.total > 0)
           or (ls.faturamento_total_mes is distinct from s.total and ls.id is not null and not exists (
                 select 1 from public.bank_connections bc where bc.user_id = s.user_id and coalesce(bc.status, '') <> 'deleted')))
    loop
      begin perform public.ranking_linha_garantir(u, m);
      exception when others then raise warning 'ranking_virada: % %: %', u, m, sqlerrm; end;
    end loop;
    for u in
      select distinct bc.user_id from public.bank_connections bc
        join public.leaderboard_stats ls on ls.user_id = bc.user_id and ls.mes_referencia = m
       where coalesce(bc.status, '') <> 'deleted'
    loop
      perform public.ranking_atualizar(u, m);
      n := n + 1;
    end loop;
    perform public.recalculate_ranking_positions(m);
  end loop;
  return n;
end $function$;
