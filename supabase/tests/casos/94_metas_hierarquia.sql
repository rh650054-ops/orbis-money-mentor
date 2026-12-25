-- 09/12/2026 (Rick, P0 metas): the day's goal follows 1) today's custom goal, 2) the mission only when
-- the seller chose it, 3) the monthly planning. Fictional data.
\set ON_ERROR_STOP on
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
\ir ../../migrations/20261204180000_vendas_desfeitas_auditoria.sql
create table if not exists public.objetivos_lucro (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, alvo numeric not null, inicio date not null, fim date not null,
  dias_trabalho int not null, custo_unid numeric not null default 0, lucro_unid numeric not null default 0,
  status text not null default 'ativo', analise jsonb not null default '{}'::jsonb, criado_em timestamptz not null default now(),
  plano jsonb, calote_fonte text);
-- the DEFCON month card (metas_dia) and its inputs, as in production
create table if not exists public.metas_dia (
  user_id uuid not null, dia date not null, ritmo numeric not null, amostra_dia integer not null default 0, precisa_dia numeric not null,
  dias_restantes integer not null, vendido_mes numeric not null, meta_mensal numeric not null, falta_mes numeric not null, meta numeric not null,
  minimo numeric not null, turbo numeric not null, status text not null, mes_viavel numeric not null, ticket numeric, plano_maximo jsonb, curva jsonb,
  calculada_em timestamptz not null default now(), modo text not null default 'padrao', meta_adaptativa numeric, dias_vendidos integer not null default 0,
  missao jsonb, primary key (user_id, dia));
create or replace function public.meta_dias_de_trabalho(p_de date, p_dias text[], p_incluir_hoje boolean default true)
returns integer language sql immutable set search_path to 'public' as $$
  select count(*)::int from generate_series(case when p_incluir_hoje then p_de else p_de + 1 end,
                         (date_trunc('month', p_de) + interval '1 month - 1 day')::date, '1 day') d
   where lower(trim(to_char(d, 'day'))) = any (select lower(x) from unnest(coalesce(p_dias, '{}')) x) $$;
create or replace function public.vant_recursos_pro(p uuid) returns boolean language sql as $$ select true $$;
alter table public.profiles add column if not exists monthly_goal numeric, add column if not exists goal_hours int,
  add column if not exists working_days text[], add column if not exists base_daily_goal numeric, add column if not exists meta_adaptativa boolean;
\ir ../../migrations/20261205120000_regra_unica_faturamento_lucro.sql
\ir ../../migrations/20261208090000_meta_recalcula_ao_editar.sql
\ir ../../migrations/20261208100000_meta_maior_missao_ou_planejamento.sql
\ir ../../migrations/20261209130000_metas_hierarquia.sql

-- the mission's revenue for today is driven by a fake objetivo_lucro_meta_dia (its own math is case 86)
create table pg_temp.missao (faturar numeric, trabalha boolean);
create or replace function public.objetivo_lucro_meta_dia(p_user uuid, p_dia date) returns jsonb language sql as $$
  select case when faturar is null then null
              -- like the real one: a seller whose only mission was cancelled has no mission today
              when exists (select 1 from public.objetivos_lucro o where o.user_id = p_user and o.status = 'cancelado')
               and not exists (select 1 from public.objetivos_lucro o where o.user_id = p_user and o.status = 'ativo') then null
              else jsonb_build_object('faturar', faturar, 'trabalha', trabalha) end from pg_temp.missao $$;

begin;
select t.vendedor('Meta H') as a \gset
select t.vendedor('Outro H') as b \gset
-- Rick's case: up to R$ 10.000 a month, 8 h; no sales yet → pace = base goal 750, ceiling 980.
-- In the last days of the month 10.000 alone asks more than the ceiling a day, so the goal follows the days left.
select least(10000, 700 * (extract(day from date_trunc('month', t.dia(0)::timestamp) + interval '1 month - 1 day') - extract(day from t.dia(0)) + 1))::int as mensal \gset
update public.profiles set monthly_goal = :mensal, base_daily_goal = 750, goal_hours = 8, meta_adaptativa = false,
  working_days = '{monday,tuesday,wednesday,thursday,friday,saturday,sunday}' where user_id in (:'a', :'b');
insert into pg_temp.missao values (null, null);
select (public.vant_meta_calcular(:'a', t.dia(0))).meta as plano \gset
select t.verdade('H0 setup: planning goal under the ceiling', :'plano'::numeric between 100 and 970);

update pg_temp.missao set faturar = 1080.07, trabalha = true;
select t.igual('H1 a mission the seller did not choose never replaces the planning goal',
  (public.vant_meta_calcular(:'a', t.dia(0))).meta, :'plano'::numeric);
select t.verdade('H2 ... and the origin says planning', ((select origem from public.metas_dia where user_id = :'a' and dia = t.dia(0))) = 'planejamento');

select t.logar(:'a');
select t.igual('H3 choosing the mission makes it lead (capped at the ceiling 980)', (public.meta_referencia_definir('missao')).meta, 980::numeric);
select t.verdade('H4 origin = missao', ((select origem from public.metas_dia where user_id = :'a' and dia = t.dia(0))) = 'missao');
update pg_temp.missao set trabalha = false;
select t.igual('H5 on a mission day off, the planning goal is back', (public.vant_meta_calcular(:'a', t.dia(0))).meta, :'plano'::numeric);
update pg_temp.missao set trabalha = true;

-- today's plan as the app creates it (8 blocks of the planning goal)
insert into public.daily_goal_plans (user_id, date, daily_goal, work_hours, mood, hourly_goal) values (:'a', t.dia(0), 980, 8, 'normal', 122.5) returning id as plano_id \gset
insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount) select :'plano_id', :'a', i, 'H' || (i + 1), 122.5 from generate_series(0, 7) i;
select t.igual('H6 today''s custom goal wins over the mission', (public.meta_hoje_definir(600, 4)).meta, 600::numeric);
select t.igual('H6b today''s plan follows at once: R$ 600', (select daily_goal from public.daily_goal_plans where id = :'plano_id'), 600::numeric);
select t.igual('H6c ... in 4 blocks (Quick and widgets read this plan)', (select count(*) from public.hourly_goal_blocks where plan_id = :'plano_id'), 4::numeric);
select t.igual('H6d ... of R$ 150 an hour', (select max(target_amount) from public.hourly_goal_blocks where plan_id = :'plano_id'), 150::numeric);
select t.verdade('H7 origin = personalizada, with its 4 hours', ((select origem || ':' || horas from public.metas_dia where user_id = :'a' and dia = t.dia(0))) = 'personalizada:4');
select t.verdade('H8 the custom goal is today only', ((public.vant_meta_calcular(:'a', t.dia(-1))).origem) = 'missao');
select t.igual('H9 the monthly goal is untouched', (select monthly_goal from public.profiles where user_id = :'a'), :mensal::numeric);
select t.igual('H10 restoring brings back the original (mission, chosen)', (public.meta_hoje_restaurar()).meta, 980::numeric);
select t.igual('H11 back to planning', (public.meta_referencia_definir('planejamento')).meta, :'plano'::numeric);
select t.igual('H11b the plan is back to 8 blocks', (select count(*) from public.hourly_goal_blocks where plan_id = :'plano_id'), 8::numeric);

-- cancel the mission: deactivated, never deleted; sales stay
select public.meta_referencia_definir('missao');
insert into public.objetivos_lucro (user_id, alvo, inicio, fim, dias_trabalho) values (:'a', 10000, t.dia(3), t.dia(-15), 18) returning id as obj \gset
insert into public.daily_sales (user_id, date, cash_sales, total_profit) values (:'a', t.dia(1), 300, 300);
select public.objetivo_lucro_cancelar(:'obj');
select t.igual('H16 cancelling deactivates the mission', (select count(*) from public.objetivos_lucro where id = :'obj' and status = 'cancelado'), 1::numeric);
select t.igual('H17 ... the mission record is kept (history)', (select count(*) from public.objetivos_lucro where id = :'obj'), 1::numeric);
select t.igual('H18 ... the sales are kept', (select coalesce(sum(total_profit), 0) from public.daily_sales where user_id = :'a' and date = t.dia(1)), 300::numeric);
select t.verdade('H18b ... and the goal is back to the planning', (select origem from public.metas_dia where user_id = :'a' and dia = t.dia(0)) = 'planejamento');
insert into public.objetivos_lucro (user_id, alvo, inicio, fim, dias_trabalho) values (:'a', 5000, t.dia(0), t.dia(-10), 8) returning id as obj2 \gset
select t.logar(:'b');
select public.objetivo_lucro_cancelar(:'obj2');
select t.igual('H19 nobody cancels someone else''s mission', (select count(*) from public.objetivos_lucro where id = :'obj2' and status = 'ativo'), 1::numeric);
select t.logar(:'a');

select t.verdade('H12 another seller is untouched', ((public.vant_meta_calcular(:'b', t.dia(0))).origem) = 'planejamento');

-- invalid values and a DEFCON already running
-- H13: zero, or more than 16 hours, is refused
do $$ begin perform public.meta_hoje_definir(0, 4); raise exception 'aceitou'; exception when others then if sqlerrm <> 'meta_invalida' then raise; end if; end $$;
do $$ begin perform public.meta_hoje_definir(500, 17); raise exception 'aceitou'; exception when others then if sqlerrm <> 'horas_invalidas' then raise; end if; end $$;
insert into public.challenge_sessions (user_id, date, daily_goal, started_at) values (:'a', t.dia(0), 500, now());
do $$ begin perform public.meta_hoje_definir(700, 6); raise exception 'aceitou'; exception when others then if sqlerrm <> 'defcon_iniciado' then raise; end if; end $$;
select t.verdade('H14 with the DEFCON started, the custom goal cannot be set (blocks are never rewritten)', not exists (select 1 from public.metas_hoje where user_id = :'a' and dia = t.dia(0)));
select t.verdade('H15 nobody writes metas_hoje directly', not has_table_privilege('authenticated', 'public.metas_hoje', 'INSERT'));
commit;
