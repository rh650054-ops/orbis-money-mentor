-- ============================================================================================
-- Constância v2 — rebuilt (Rick, 05/12/2026, homologation build 46, P1-4). NOT applied until Rick
-- approves the migration simulation (constancia_v2_migrar(false, ...)).
--
-- Rule:
--  * a worked day = at least one valid, kept sale of that day (DEFCON / Quick / Vender; a deleted
--    sale is gone from defcon_sales, a late payment or a tip is not a sale) OR a DEFCON block of that
--    day concluded with approaches. Opening the DEFCON is not work.
--  * each worked day adds exactly one; working on a planned day off adds one;
--  * a planned day off without work neither adds nor breaks;
--  * a planned work day that ended without work ends the streak; the next worked day starts at 1;
--  * no rescue, no freezing; the personal record is kept;
--  * each closed day is written ONCE in constancia_dias with the plan of that day: a later change of
--    the planning never rewrites the past.
-- One source: constancia_minha() returns the same shape as before, built from constancia_dias +
-- constancia_estado, for the Home chip, the calendar and the end-of-day animation alike.
-- The animation: `celebrar` is true once per conquered day; constancia_celebrar() marks it on the
-- server (no replay on reopening, reconnecting or another device).
--
-- Migration (constancia_v2_migrar): one row per account in constancia_estado, never a day row:
--  * a lit streak keeps its days (minus today when today was only an opening);
--  * an account in rescue keeps its saved days + its real streak since the break, ONCE (benefit);
--  * a frozen streak: Rick decides (p_congelada: 'preserva' keeps its days once, 'zera' starts at 0);
--  * the record = max(old record, migrated streak); nothing is deleted; old months stay as they were.
-- Rollback: drop the trigger-less objects below and re-run constancia_minha from 20261105090000.
-- ============================================================================================

create table if not exists public.constancia_dias (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  valido boolean not null,
  planejado boolean not null,
  fonte text,                         -- 'venda' | 'bloco' | null
  fechado_em timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.constancia_dias enable row level security;
revoke all on public.constancia_dias from public, anon, authenticated;
grant select on public.constancia_dias to authenticated;
drop policy if exists constancia_dias_dono on public.constancia_dias;
create policy constancia_dias_dono on public.constancia_dias for select to authenticated using (user_id = auth.uid());

create table if not exists public.constancia_estado (
  user_id uuid primary key references auth.users(id) on delete cascade,
  desde date not null,                -- first day counted by the ledger (the cutover)
  bonus int not null default 0,       -- days carried over at the cutover (lost at the first break)
  recorde int not null default 0,
  celebrado_dia date,                 -- the last conquered day whose animation already played
  migracao jsonb,                     -- what the old flame said at the cutover (audit)
  migrado_em timestamptz not null default now()
);
alter table public.constancia_estado enable row level security;
revoke all on public.constancia_estado from public, anon, authenticated;
grant select on public.constancia_estado to authenticated;
drop policy if exists constancia_estado_dono on public.constancia_estado;
create policy constancia_estado_dono on public.constancia_estado for select to authenticated using (user_id = auth.uid());

-- worked day, verifiable -----------------------------------------------------------------------------
create or replace function public.constancia_dia_fonte(p_user uuid, p_dia date)
returns text language sql stable security definer set search_path to 'public' as $$
  select case
    when exists (select 1 from public.defcon_sales s
                  where s.user_id = p_user and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta' and s.amount > 0
                    and coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                                 (s.created_at at time zone 'America/Sao_Paulo')::date) = p_dia
                    and s.created_at >= (p_dia - 1)::timestamp at time zone 'America/Sao_Paulo'
                    and s.created_at <  (p_dia + 2)::timestamp at time zone 'America/Sao_Paulo') then 'venda'
    when exists (select 1 from public.daily_goal_plans p join public.hourly_goal_blocks b on b.plan_id = p.id
                  where p.user_id = p_user and p.date = p_dia and b.timer_status = 'completed'
                    and exists (select 1 from public.defcon_abordagens a join public.challenge_sessions cs on cs.id = a.session_id
                                 where cs.user_id = p_user and cs.date = p_dia and a.block_index = b.hour_index)) then 'bloco'
  end
$$;
revoke all on function public.constancia_dia_fonte(uuid, date) from public, anon, authenticated;

-- closing a day: written once, with that day's plan ----------------------------------------------------
create or replace function public.constancia_fechar_dia(p_user uuid, p_dia date)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_fonte text;
begin
  if p_dia >= (now() at time zone 'America/Sao_Paulo')::date then return; end if;   -- only closed days
  if not exists (select 1 from public.constancia_estado e where e.user_id = p_user and p_dia >= e.desde) then return; end if;
  v_fonte := public.constancia_dia_fonte(p_user, p_dia);
  insert into public.constancia_dias (user_id, dia, valido, planejado, fonte)
  values (p_user, p_dia, v_fonte is not null, public.constancia_dia_trabalho(p_user, p_dia), v_fonte)
  on conflict (user_id, dia) do nothing;
end $$;
revoke all on function public.constancia_fechar_dia(uuid, date) from public, anon, authenticated;

-- every migrated account, every day not closed yet up to yesterday (catches up after an outage)
create or replace function public.constancia_fechar_dias() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare e record; d date; n int := 0; ontem date := (now() at time zone 'America/Sao_Paulo')::date - 1;
begin
  for e in select * from public.constancia_estado loop
    d := greatest(e.desde, coalesce((select max(cd.dia) + 1 from public.constancia_dias cd where cd.user_id = e.user_id), e.desde), ontem - 7);
    while d <= ontem loop
      perform public.constancia_fechar_dia(e.user_id, d);
      n := n + 1; d := d + 1;
    end loop;
    -- the sync window: the last 2 closed days are re-read (worked only; their plan stays as closed)
    update public.constancia_dias cd set valido = f.fonte is not null, fonte = f.fonte
      from (select dd.dia, public.constancia_dia_fonte(e.user_id, dd.dia) as fonte
              from public.constancia_dias dd where dd.user_id = e.user_id and dd.dia >= ontem - 1) f
     where cd.user_id = e.user_id and cd.dia = f.dia and cd.valido is distinct from (f.fonte is not null);
    update public.constancia_estado x set recorde = greatest(x.recorde, (public.constancia_v2_de(e.user_id, null) ->> 'dias')::int)
     where x.user_id = e.user_id;
  end loop;
  return n;
end $$;
revoke all on function public.constancia_fechar_dias() from public, anon, authenticated;

-- the flame, from the ledger (same shape as constancia_calcular) ---------------------------------------
create or replace function public.constancia_v2_de(p_user uuid, p_mes date default null)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  e record; v_quebra date; v_contados int; v_hoje boolean; v_dias int; v_recorde int; v_estado text;
  v_ultimo date; v_mes jsonb := '[]'; m_ini date; m_fim date; d date; dl record; v_antigo jsonb; v_hist int;
begin
  select * into e from public.constancia_estado where user_id = p_user;
  if not found then return public.constancia_calcular(p_user, p_mes); end if;   -- not migrated: the old flame

  -- closed days from the ledger; days not closed yet (the nightly close did not run) read live, never written here
  -- 05/12 (Rick): a quick sale kept offline can arrive up to 48 h later, and the last sale of a day can be
  -- undone: the last 2 closed days keep THEIR plan but their "worked" is read live (a legitimate late sale
  -- never costs the streak; an undone sale never keeps it). Older days are final.
  with fechados as (select x.dia,
                           case when x.dia >= hoje - 2 then public.constancia_dia_fonte(p_user, x.dia) is not null else x.valido end as valido,
                           x.planejado
                      from public.constancia_dias x where x.user_id = p_user),
  abertos as (select g::date as dia, public.constancia_dia_fonte(p_user, g::date) is not null as valido, public.constancia_dia_trabalho(p_user, g::date) as planejado
                from generate_series(greatest(e.desde, coalesce((select max(f.dia) + 1 from fechados f), e.desde), hoje - 7), hoje - 1, interval '1 day') g),
  todos as (select * from fechados union all select * from abertos)
  select max(dia) filter (where planejado and not valido),
         count(*) filter (where valido and dia > coalesce((select max(t2.dia) from todos t2 where t2.planejado and not t2.valido), e.desde - 1))
    into v_quebra, v_contados from todos;
  v_hoje := public.constancia_dia_fonte(p_user, hoje) is not null;
  v_dias := case when v_quebra is null then e.bonus else 0 end + v_contados + case when v_hoje then 1 else 0 end;
  -- the record: the stored one (old record and every closed day) or today's streak if higher
  v_recorde := greatest(e.recorde, v_dias);
  select max(dia) into v_ultimo from public.constancia_dias where user_id = p_user and valido;
  if v_hoje then v_ultimo := hoje; end if;
  select count(*) into v_hist from public.constancia_dias where user_id = p_user and valido;
  v_estado := case when v_dias > 0 then 'acesa' when e.bonus > 0 or v_hist > 0 or e.recorde > 0 then 'perdeu' else 'nunca' end;

  if p_mes is not null then
    m_ini := date_trunc('month', p_mes)::date; m_fim := (m_ini + interval '1 month - 1 day')::date;
    -- months before the cutover stay exactly as they were shown
    if m_ini < e.desde then v_antigo := public.constancia_calcular(p_user, p_mes) -> 'mes'; end if;
    d := m_ini;
    while d <= m_fim loop
      if d < e.desde then
        v_mes := v_mes || coalesce((select x from jsonb_array_elements(coalesce(v_antigo, '[]')) x where x ->> 'd' = d::text limit 1),
                                   jsonb_build_object('d', d, 's', 'folga'));
      else
        select * into dl from public.constancia_dias where user_id = p_user and dia = d;
        v_mes := v_mes || jsonb_build_object('d', d, 's',
          case when d = hoje then case when v_hoje then 'trabalhou' else 'hoje' end
               when d > hoje then case when public.constancia_dia_trabalho(p_user, d) then 'futuro' else 'folga' end
               when dl.dia is null then case when public.constancia_dia_fonte(p_user, d) is not null then 'trabalhou'
                                             when public.constancia_dia_trabalho(p_user, d) then 'faltou' else 'folga' end
               when (case when d >= hoje - 2 then public.constancia_dia_fonte(p_user, d) is not null else dl.valido end) then 'trabalhou'
               when dl.planejado then 'faltou' else 'folga' end);
      end if;
      d := d + 1;
    end loop;
  end if;

  return jsonb_build_object(
    'dias', v_dias, 'recorde', v_recorde, 'recorde_fim', null, 'estado', v_estado,
    'faltas', 0, 'guardados', 0, 'resgate', 0,
    'ultimo_trabalho', v_ultimo, 'hoje_trabalhou', v_hoje, 'hoje_trabalha', public.constancia_dia_trabalho(p_user, hoje),
    'antes', jsonb_build_object('dias', v_dias - case when v_hoje then 1 else 0 end, 'estado', case when v_dias - case when v_hoje then 1 else 0 end > 0 then 'acesa' else v_estado end, 'resgate', 0, 'guardados', 0),
    'celebrar', v_hoje and coalesce(e.celebrado_dia, date '1900-01-01') < hoje,
    'versao', 2, 'mes', v_mes);
end $$;
revoke all on function public.constancia_v2_de(uuid, date) from public, anon, authenticated;

create or replace function public.constancia_minha(p_mes date default null)
returns jsonb language sql stable security definer set search_path = public as $$
  select public.constancia_v2_de(auth.uid(), p_mes);
$$;
revoke all on function public.constancia_minha(date) from public, anon;
grant execute on function public.constancia_minha(date) to authenticated;

-- the animation of a conquered day plays once, on any device
create or replace function public.constancia_celebrar() returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if auth.uid() is null then return false; end if;
  update public.constancia_estado set celebrado_dia = hoje
   where user_id = auth.uid() and coalesce(celebrado_dia, date '1900-01-01') < hoje
     and public.constancia_dia_fonte(auth.uid(), hoje) is not null;
  return found;
end $$;
revoke all on function public.constancia_celebrar() from public, anon;
grant execute on function public.constancia_celebrar() to authenticated;

-- the migration: simulate (p_aplicar false) or apply once (true) ----------------------------------------
-- p_congelada: 'preserva' | 'zera' (Rick decides; there is no default on purpose)
create or replace function public.constancia_v2_migrar(p_aplicar boolean, p_congelada text)
returns table(user_id uuid, estado_antigo text, dias_antigo int, guardados int, resgate int, recorde_antigo int,
              real_novo int, hoje_so_abriu boolean, migrado int, recorde_novo int)
language plpgsql security definer set search_path to 'public' as $$
declare hoje date := (now() at time zone 'America/Sao_Paulo')::date; r record; v jsonb; v_real int; v_quebra date;
        v_abriu boolean; v_mig int; d date; v_fonte text;
begin
  if p_congelada not in ('preserva', 'zera') then raise exception 'escolha_congelada'; end if;
  for r in select distinct cs.user_id as u from public.challenge_sessions cs
            where cs.started_at is not null and cs.date >= hoje - 120
              and exists (select 1 from auth.users a where a.id = cs.user_id) loop
    if exists (select 1 from public.constancia_estado x where x.user_id = r.u) then continue; end if;
    v := public.constancia_calcular(r.u, null) - 'mes';
    -- the real streak under the new rule (today does not break; the last 120 days)
    v_quebra := null; v_real := 0; d := hoje;
    while d >= hoje - 120 loop
      v_fonte := public.constancia_dia_fonte(r.u, d);
      if v_fonte is not null then v_real := v_real + 1;
      elsif d < hoje and public.constancia_dia_trabalho(r.u, d) then exit;
      end if;
      d := d - 1;
    end loop;
    v_abriu := coalesce((v ->> 'hoje_trabalhou')::boolean, false) and public.constancia_dia_fonte(r.u, hoje) is null;
    v_mig := case v ->> 'estado'
               when 'resgate' then coalesce((v ->> 'guardados')::int, 0) + v_real
               when 'acesa' then greatest(v_real, coalesce((v ->> 'dias')::int, 0) - case when v_abriu then 1 else 0 end)
               when 'congelada' then case when p_congelada = 'preserva' then greatest(v_real, coalesce((v ->> 'dias')::int, 0)) else v_real end
               else v_real end;
    user_id := r.u; estado_antigo := v ->> 'estado'; dias_antigo := coalesce((v ->> 'dias')::int, 0);
    guardados := coalesce((v ->> 'guardados')::int, 0); resgate := coalesce((v ->> 'resgate')::int, 0);
    recorde_antigo := coalesce((v ->> 'recorde')::int, 0); real_novo := v_real; hoje_so_abriu := v_abriu;
    migrado := v_mig; recorde_novo := greatest(recorde_antigo, v_mig);
    if p_aplicar then
      -- the carried days count as of the cutover (today); today's own work adds on top in the ledger rule,
      -- so the bonus excludes today when today is already a valid day
      insert into public.constancia_estado (user_id, desde, bonus, recorde, celebrado_dia, migracao)
      values (r.u, hoje, greatest(0, v_mig - case when public.constancia_dia_fonte(r.u, hoje) is not null then 1 else 0 end),
              recorde_novo, case when public.constancia_dia_fonte(r.u, hoje) is not null then hoje end, v)
      on conflict do nothing;
    end if;
    return next;
  end loop;
end $$;
revoke all on function public.constancia_v2_migrar(boolean, text) from public, anon, authenticated;

-- a new account (or one without a session in 120 days) starts on the new rule the first time it is read
create or replace function public.constancia_v2_novo() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from public.constancia_estado limit 1) then   -- only after the migration was applied
    insert into public.constancia_estado (user_id, desde, bonus, recorde)
    values (new.user_id, new.date, 0, 0) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.constancia_v2_novo() from public, anon, authenticated;
drop trigger if exists constancia_v2_novo on public.challenge_sessions;
create trigger constancia_v2_novo after insert on public.challenge_sessions for each row execute function public.constancia_v2_novo();

-- 03:20 UTC = 00:20 Brasília: yesterday is closed for every migrated account
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'constancia-fechar-dias';
    perform cron.schedule('constancia-fechar-dias', '20 3 * * *', $c$ select public.constancia_fechar_dias(); $c$);
  end if;
end $$;
