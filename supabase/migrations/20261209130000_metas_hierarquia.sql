-- 09/12/2026 (Rick, P0 metas): "configurei R$ 10.000 por mês, 6 dias, 8 h; o planejamento mostra
-- R$ 416,67 por dia e o DEFCON R$ 980". Proven cause: an active profit mission (R$ 10.000 of PROFIT
-- in 18 days → R$ 1.080 of revenue a day) replaced the planning goal (R$ 10.000 of REVENUE a month)
-- without the seller choosing it, capped at his ceiling (1.3 × pace R$ 750 = R$ 980).
-- New hierarchy for the day's goal (vant_meta_calcular):
--   1. today's custom goal (metas_hoje: value + hours, today only);
--   2. the mission's goal, only when the seller chose it (profiles.meta_referencia = 'missao');
--   3. the monthly planning goal.
-- metas_dia.origem says which one is shown; metas_dia.horas carries today's custom hours.
-- Nothing is deleted: missions, sales, costs and history stay as they are.

alter table public.profiles add column if not exists meta_referencia text not null default 'planejamento';
do $$ begin
  alter table public.profiles add constraint profiles_meta_referencia_ck check (meta_referencia in ('planejamento', 'missao'));
exception when duplicate_object then null; end $$;

alter table public.metas_dia add column if not exists origem text not null default 'planejamento';
alter table public.metas_dia add column if not exists horas integer;

create table if not exists public.metas_hoje (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  meta numeric not null check (meta > 0 and meta <= 100000),
  horas integer not null check (horas between 1 and 16),
  criada_em timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.metas_hoje enable row level security;
drop policy if exists metas_hoje_ler on public.metas_hoje;
create policy metas_hoje_ler on public.metas_hoje for select to authenticated using (user_id = auth.uid());
revoke insert, update, delete on public.metas_hoje from anon, authenticated;

create or replace function public.vant_meta_calcular(p_user uuid, p_dia date)
 returns metas_dia
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_meta_mensal numeric; v_horas int; v_dias text[]; v_base numeric;
  v_vendido_mes numeric; v_ritmo numeric; v_amostra int := 0; v_aprendendo boolean := false;
  v_geral numeric; v_do_dia numeric; n_trab int;
  v_hoje_trabalha boolean; v_dias_rest int; v_falta numeric; v_precisa numeric;
  v_status text; v_meta numeric; v_ticket numeric; v_curva jsonb;
  v_cap numeric; v_proj numeric; v_n int; k int; v_extras text[] := '{}'; v_cands text[];
  v_blocos_extra int; v_valor_bloco numeric; v_maximo jsonb; v_chega boolean := false;
  v_dow_nome text := lower(trim(to_char(p_dia, 'day')));
  v_adaptativa boolean := false; v_meta_adapt numeric;
  v_missao jsonb; v_faixa numeric; v_teto numeric;
  v_ref text := 'planejamento'; v_origem text := 'planejamento'; v_hoje_meta numeric; v_hoje_horas int;
  r public.metas_dia;
begin
  select coalesce(monthly_goal, 0), least(16, greatest(1, coalesce(goal_hours, 8))),
         coalesce(working_days, '{}'), coalesce(base_daily_goal, 200), coalesce(meta_adaptativa, false),
         coalesce(meta_referencia, 'planejamento')
    into v_meta_mensal, v_horas, v_dias, v_base, v_adaptativa, v_ref
    from public.profiles where user_id = p_user;
  if v_meta_mensal is null then return null; end if;
  if v_adaptativa and not public.vant_recursos_pro(p_user) then v_adaptativa := false; end if;  -- 25/10: adaptativa é do Pro
  if coalesce(array_length(v_dias, 1), 0) = 0 then v_dias := '{monday,tuesday,wednesday,thursday,friday,saturday}'; end if;

  -- 05/12 (build 46): an account released to the Financial Core sees the month's revenue of the Core
  -- (the same figure as the Dashboard, Finanças and the Relatório); the others keep the daily rows
  if public.financeiro_core_liberada(p_user) and p_dia > date_trunc('month', p_dia)::date then
    v_vendido_mes := coalesce((public.financeiro_periodo_de(p_user, date_trunc('month', p_dia)::date, p_dia - 1) ->> 'faturamento')::numeric, 0);
  else
    select coalesce(sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)), 0) into v_vendido_mes
      from public.daily_sales where user_id = p_user and date >= date_trunc('month', p_dia)::date and date < p_dia;
  end if;

  with trab as (
    select date, coalesce(total_profit, 0) + coalesce(total_debt, 0) as v
      from public.daily_sales
     where user_id = p_user and date < p_dia and date >= p_dia - 56
       and coalesce(total_profit, 0) + coalesce(total_debt, 0) > 0
     order by date desc
  ),
  geral as (select percentile_cont(0.5) within group (order by v) as m from (select v from trab limit 14) t),
  dodia as (select percentile_cont(0.5) within group (order by v) as m, count(*)::int as n
              from (select v from trab where lower(trim(to_char(date, 'day'))) = v_dow_nome limit 6) t)
  select (select count(*) from trab), (select m from geral), (select m from dodia), (select n from dodia)
    into n_trab, v_geral, v_do_dia, v_amostra;

  if coalesce(n_trab, 0) < 1 then
    v_aprendendo := true; v_ritmo := round(greatest(50, v_base) / 10) * 10; v_amostra := 0;
  else
    v_ritmo := case when v_amostra >= 3 then 0.6 * v_do_dia + 0.4 * v_geral
                    when v_amostra > 0 then 0.3 * v_do_dia + 0.7 * v_geral
                    else v_geral end;
    v_ritmo := round(greatest(50, v_ritmo) / 10) * 10;
  end if;

  v_hoje_trabalha := v_dow_nome = any (select lower(x) from unnest(v_dias) x);
  v_dias_rest := greatest(case when v_hoje_trabalha then 1 else 0 end, public.meta_dias_de_trabalho(p_dia, v_dias, v_hoje_trabalha));
  v_falta := greatest(0, v_meta_mensal - v_vendido_mes);
  v_precisa := round((v_falta / greatest(1, v_dias_rest)) / 10) * 10;

  if v_aprendendo then
    v_status := 'aprendendo';
    v_meta := case when v_precisa > 0 then least(v_precisa, round(v_ritmo * 1.3 / 10) * 10) else v_ritmo end;
  elsif v_falta <= 0 or v_precisa <= v_ritmo then v_status := 'folga'; v_meta := v_ritmo;
  elsif v_precisa <= v_ritmo * 1.1 then v_status := 'no_ritmo'; v_meta := v_precisa;
  elsif v_precisa <= v_ritmo * 1.3 then v_status := 'apertado'; v_meta := v_precisa;
  else v_status := 'inviavel'; v_meta := round(v_ritmo * 1.3 / 10) * 10;
  end if;

  -- 25/10: o status acima é a análise (dá ou não dá). A meta que ele VÊ:
  --   padrão     = o que falta do mês ÷ dias de trabalho que faltam (a meta dele, sem trava)
  --   adaptativa = a meta pelo ritmo (acima), com Mínimo · Meta · Turbo
  -- 04/11: the most a day can ask for — 1.3× what he really sells (or his base goal while learning)
  v_teto := round(greatest(50, v_ritmo) * 1.3 / 10) * 10;
  v_meta_adapt := v_meta;
  if not v_adaptativa then
    v_meta := case
      when v_precisa > 0 then least(v_precisa, v_teto)   -- 04/11: never above what he can reach
      when v_meta_mensal > 0 then greatest(10, round(v_meta_mensal
             / greatest(1, public.meta_dias_de_trabalho(date_trunc('month', p_dia)::date, v_dias, true)) / 10) * 10)
      else v_ritmo end;
  end if;

  -- 09/12 (Rick, hierarquia): 1) meta de hoje personalizada; 2) meta da missão, só quando o vendedor a
  -- escolheu como referência (profiles.meta_referencia = 'missao') e hoje é dia de trabalho dela;
  -- 3) meta do planejamento mensal. A missão nunca sobrescreve o planejamento sozinha.
  v_missao := public.objetivo_lucro_meta_dia(p_user, p_dia);
  v_faixa := v_meta_adapt;
  if v_missao is not null and v_ref = 'missao'
     and coalesce((v_missao ->> 'trabalha')::boolean, true)
     and coalesce((v_missao ->> 'faturar')::numeric, 0) > 0 then
    v_meta := least(v_teto, ceil((v_missao ->> 'faturar')::numeric / 10) * 10);
    v_faixa := v_meta;
    v_origem := 'missao';
  end if;
  select h.meta, h.horas into v_hoje_meta, v_hoje_horas from public.metas_hoje h where h.user_id = p_user and h.dia = p_dia;
  if v_hoje_meta is not null then
    v_meta := v_hoje_meta;
    v_faixa := v_meta;
    v_origem := 'personalizada';
  end if;

  select f.ticket into v_ticket from public.orbis_ficha f where f.user_id = p_user;
  if v_ticket is null or v_ticket <= 0 then
    select round((percentile_cont(0.5) within group (order by x.amount))::numeric, 2) into v_ticket
      from public.defcon_sales x join public.challenge_sessions s on s.id = x.session_id
     where x.user_id = p_user and x.amount > 0 and x.amount <= 5000 and s.date > p_dia - 30;
  end if;

  select coalesce(jsonb_agg(round(media, 2) order by hour_index), '[]'::jsonb) into v_curva
    from (select b.hour_index, avg(coalesce(b.valor_dinheiro, 0) + coalesce(b.valor_cartao, 0) + coalesce(b.valor_pix, 0) + coalesce(b.valor_calote, 0)) as media
            from public.hourly_goal_blocks b join public.daily_goal_plans p on p.id = b.plan_id
           where p.user_id = p_user and p.date >= p_dia - 45 and p.date < p_dia
           group by b.hour_index having count(*) >= 3) c;

  select coalesce(array_agg(d order by media desc nulls last, pref), '{}') into v_cands
    from (
      select n.d, n.pref,
             (select percentile_cont(0.5) within group (order by coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0))
                from public.daily_sales ds
               where ds.user_id = p_user and ds.date < p_dia and ds.date >= p_dia - 84
                 and coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0) > 0
                 and lower(trim(to_char(ds.date, 'day'))) = n.d) as media
        from (values ('saturday', 1), ('friday', 2), ('sunday', 3), ('thursday', 4), ('wednesday', 5), ('tuesday', 6), ('monday', 7)) n(d, pref)
       where not (n.d = any (select lower(x) from unnest(v_dias) x))
    ) q;
  v_blocos_extra := least(2, 14 - v_horas);
  v_valor_bloco := (v_ritmo / v_horas) * 0.6;
  v_cap := round((v_ritmo * 1.3 + v_blocos_extra * v_valor_bloco) / 10) * 10;
  v_cands := v_cands[1:greatest(0, 6 - coalesce(array_length(v_dias, 1), 0))];
  k := 0;
  loop
    v_extras := v_cands[1:k];
    v_n := public.meta_dias_de_trabalho(p_dia, v_dias || v_extras, true);
    v_proj := v_vendido_mes + v_cap * v_n;
    v_chega := v_proj >= v_meta_mensal;
    exit when v_chega or k >= coalesce(array_length(v_cands, 1), 0);
    k := k + 1;
  end loop;
  v_maximo := jsonb_build_object(
    'dias_extra', to_jsonb(v_extras),
    'blocos', v_horas + v_blocos_extra,
    'meta_dia', v_cap,
    'dias_restantes', v_n,
    'projecao', round(v_proj / 100) * 100,
    'pct', least(999, round(100 * v_proj / nullif(v_meta_mensal, 0))),
    'chega', v_chega,
    'vendas_dia', case when v_ticket > 0 then ceil(v_cap / v_ticket) else null end,
    'vendas_hora', case when v_ticket > 0 then round(v_cap / v_ticket / (v_horas + v_blocos_extra), 1) else null end,
    'vendas_dia_realista', case when v_ticket > 0 then ceil(v_ritmo * 1.2 / v_ticket) else null end
  );

  insert into public.metas_dia as m (user_id, dia, ritmo, amostra_dia, precisa_dia, dias_restantes, vendido_mes, meta_mensal, falta_mes,
                                     meta, minimo, turbo, status, mes_viavel, ticket, plano_maximo, curva, calculada_em,
                                     modo, meta_adaptativa, dias_vendidos, missao, origem, horas)
  values (p_user, p_dia, v_ritmo, v_amostra, v_precisa, v_dias_rest, v_vendido_mes, v_meta_mensal, v_falta,
          v_meta, round(v_faixa * 0.8 / 10) * 10, round(v_faixa * 1.2 / 10) * 10, v_status,
          round((v_vendido_mes + v_ritmo * 1.2 * v_dias_rest) / 100) * 100, v_ticket, v_maximo, v_curva, now(),
          case when v_adaptativa then 'adaptativo' else 'padrao' end, v_meta_adapt, coalesce(n_trab, 0), v_missao, v_origem, v_hoje_horas)
  on conflict (user_id, dia) do update
     set ritmo = excluded.ritmo, amostra_dia = excluded.amostra_dia, precisa_dia = excluded.precisa_dia,
         dias_restantes = excluded.dias_restantes, vendido_mes = excluded.vendido_mes, meta_mensal = excluded.meta_mensal,
         falta_mes = excluded.falta_mes, meta = excluded.meta, minimo = excluded.minimo, turbo = excluded.turbo,
         status = excluded.status, mes_viavel = excluded.mes_viavel, ticket = excluded.ticket,
         plano_maximo = excluded.plano_maximo, curva = excluded.curva, calculada_em = now(),
         modo = excluded.modo, meta_adaptativa = excluded.meta_adaptativa, dias_vendidos = excluded.dias_vendidos,
         missao = excluded.missao, origem = excluded.origem, horas = excluded.horas
  returning * into r;
  return r;
end $function$;

-- Today's plan (daily_goal_plans + hourly_goal_blocks, read by the DEFCON, Dashboard, Quick and widgets)
-- follows the day's goal right away, while the DEFCON has not started today. With other hours (today's
-- custom goal) the empty blocks are rebuilt; with the same hours the block targets are scaled.
create or replace function public.vant_plano_alinhar(p_user uuid)
returns public.metas_dia language plpgsql security definer set search_path to 'public' as $$
declare d date := (now() at time zone 'America/Sao_Paulo')::date; r public.metas_dia; pl record; v_h int;
begin
  r := public.vant_meta_calcular(p_user, d);
  if r.user_id is null or coalesce(r.meta, 0) <= 0 then return r; end if;
  if exists (select 1 from public.challenge_sessions cs where cs.user_id = p_user and cs.date = d and cs.started_at is not null) then
    return r;  -- a DEFCON already ran today: blocks and goals already worked are never rewritten
  end if;
  select id, daily_goal, work_hours into pl from public.daily_goal_plans where user_id = p_user and date = d;
  if pl.id is null then return r; end if;  -- no plan yet: the app creates it from metas_dia
  v_h := coalesce(r.horas, (select least(16, greatest(1, coalesce(goal_hours, 8))) from public.profiles where user_id = p_user), pl.work_hours, 8);
  if v_h is distinct from pl.work_hours then
    delete from public.hourly_goal_blocks where plan_id = pl.id;
    insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount)
    select pl.id, p_user, i, 'H' || (i + 1), round(r.meta / v_h, 2) from generate_series(0, v_h - 1) i;
  elsif coalesce(pl.daily_goal, 0) > 0 then
    update public.hourly_goal_blocks set target_amount = round(target_amount * r.meta / pl.daily_goal, 2) where plan_id = pl.id;
  else
    update public.hourly_goal_blocks set target_amount = round(r.meta / v_h, 2) where plan_id = pl.id;
  end if;
  update public.daily_goal_plans set daily_goal = r.meta, work_hours = v_h, hourly_goal = r.meta / v_h where id = pl.id;
  return r;
end $$;
revoke all on function public.vant_plano_alinhar(uuid) from public, anon, authenticated;

-- Today's custom goal. Only before the DEFCON starts today (blocks already run are never rewritten).
create or replace function public.meta_hoje_definir(p_meta numeric, p_horas integer)
returns public.metas_dia language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); d date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if u is null then raise exception 'nao_autenticado'; end if;
  if p_meta is null or p_meta <= 0 or p_meta > 100000 then raise exception 'meta_invalida'; end if;
  if p_horas is null or p_horas < 1 or p_horas > 16 then raise exception 'horas_invalidas'; end if;
  if exists (select 1 from public.challenge_sessions s where s.user_id = u and s.date = d and s.started_at is not null) then
    raise exception 'defcon_iniciado';
  end if;
  insert into public.metas_hoje (user_id, dia, meta, horas) values (u, d, round(p_meta, 2), p_horas)
  on conflict (user_id, dia) do update set meta = excluded.meta, horas = excluded.horas, criada_em = now();
  return public.vant_plano_alinhar(u);
end $$;
revoke all on function public.meta_hoje_definir(numeric, integer) from public, anon;
grant execute on function public.meta_hoje_definir(numeric, integer) to authenticated;

-- Back to the original goal (mission or planning). Same rule: only before the DEFCON starts.
create or replace function public.meta_hoje_restaurar()
returns public.metas_dia language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); d date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if u is null then raise exception 'nao_autenticado'; end if;
  if exists (select 1 from public.challenge_sessions s where s.user_id = u and s.date = d and s.started_at is not null) then
    raise exception 'defcon_iniciado';
  end if;
  delete from public.metas_hoje where user_id = u and dia = d;
  return public.vant_plano_alinhar(u);
end $$;
revoke all on function public.meta_hoje_restaurar() from public, anon;
grant execute on function public.meta_hoje_restaurar() to authenticated;

-- Which goal leads the DEFCON: the monthly planning or the active mission (the seller's choice).
create or replace function public.meta_referencia_definir(p_ref text)
returns public.metas_dia language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'nao_autenticado'; end if;
  if p_ref not in ('planejamento', 'missao') then raise exception 'referencia_invalida'; end if;
  update public.profiles set meta_referencia = p_ref where user_id = u;
  return public.vant_plano_alinhar(u);
end $$;
revoke all on function public.meta_referencia_definir(text) from public, anon;
grant execute on function public.meta_referencia_definir(text) to authenticated;

-- After saving the planning: today's plan follows the day's goal (unless the DEFCON already started).
create or replace function public.meta_alinhar_hoje()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); d date := (now() at time zone 'America/Sao_Paulo')::date; r public.metas_dia;
begin
  if u is null then raise exception 'nao_autenticado'; end if;
  r := public.vant_plano_alinhar(u);
  return jsonb_build_object('meta', r.meta, 'origem', r.origem,
    'defcon_iniciado', exists (select 1 from public.challenge_sessions s where s.user_id = u and s.date = d and s.started_at is not null));
end $$;
revoke all on function public.meta_alinhar_hoje() from public, anon;
grant execute on function public.meta_alinhar_hoje() to authenticated;

-- "Cancelar missão" (09/12): the mission is deactivated, never deleted. Sales, costs, revenue, rankings
-- and prizes are not touched (they never belonged to the mission). The day's goal goes back to the
-- planning (or today's custom goal) and today's plan follows it at once.
alter table public.objetivos_lucro drop constraint if exists objetivos_lucro_status_check;
alter table public.objetivos_lucro add constraint objetivos_lucro_status_check check (status in ('ativo', 'concluido', 'encerrado', 'cancelado'));

create or replace function public.objetivo_lucro_cancelar(p_id uuid)
returns public.metas_dia language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'nao_autenticado'; end if;
  update public.objetivos_lucro set status = 'cancelado' where id = p_id and user_id = u and status = 'ativo';
  return public.vant_plano_alinhar(u);
end $$;
revoke all on function public.objetivo_lucro_cancelar(uuid) from public, anon;
grant execute on function public.objetivo_lucro_cancelar(uuid) to authenticated;

-- The reference choice also refreshes the cached goal (trigger of 08/12 watches the goal fields).
create or replace function public.tg_vant_meta_perfil() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.monthly_goal is distinct from old.monthly_goal or new.goal_hours is distinct from old.goal_hours
     or new.working_days is distinct from old.working_days or new.base_daily_goal is distinct from old.base_daily_goal
     or new.meta_adaptativa is distinct from old.meta_adaptativa or new.meta_referencia is distinct from old.meta_referencia then
    perform public.vant_meta_marcar_velha(new.user_id);
  end if;
  return new;
end $$;
revoke all on function public.tg_vant_meta_perfil() from public, anon, authenticated;

-- Goals already cached from today on follow the new hierarchy at the next read.
update public.metas_dia set calculada_em = '-infinity'
 where dia >= (now() at time zone 'America/Sao_Paulo')::date;
