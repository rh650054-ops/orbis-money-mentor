-- 08/12/2026 (Rick, option A): with an active profit mission the DEFCON goal is the larger of the
-- mission's revenue for today and the planning goal, both under the 04/11 ceiling. Fictional data.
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
\ir ../../migrations/20261208100000_meta_maior_missao_ou_planejamento.sql

-- the mission's revenue for today is driven by a fake objetivo_lucro_meta_dia (its own math is case 86)
create table pg_temp.missao_faturar (v numeric);
create or replace function public.objetivo_lucro_meta_dia(p_user uuid, p_dia date) returns jsonb language sql as $$
  select case when v is null then null else jsonb_build_object('faturar', v) end from pg_temp.missao_faturar $$;

begin;
select t.vendedor('Meta missão') as a \gset
-- no sales yet: pace = base goal 1000 → ceiling 1300; every day is a work day
-- 29/12: R$ 240 for each day left, so the setup also holds in the last days of the month
select 240 * (extract(day from date_trunc('month', t.dia(0)::timestamp) + interval '1 month - 1 day') - extract(day from t.dia(0)) + 1)::int as mensal \gset
update public.profiles set monthly_goal = :mensal, base_daily_goal = 1000, meta_adaptativa = false,
  working_days = '{monday,tuesday,wednesday,thursday,friday,saturday,sunday}' where user_id = :'a';

insert into pg_temp.missao_faturar values (null);
select (public.vant_meta_calcular(:'a', t.dia(0))).meta as sem_missao \gset
select t.verdade('A0 setup: planning goal is under the ceiling', :'sem_missao'::numeric between 20 and 1290);

update pg_temp.missao_faturar set v = 15;
select t.igual('A1 mission asks less than the planning goal: the planning goal stays (was the mission''s 20)',
  (public.vant_meta_calcular(:'a', t.dia(0))).meta, :'sem_missao'::numeric);

update pg_temp.missao_faturar set v = 1201;
select t.igual('A2 mission asks more: the mission''s revenue (rounded up to 10)',
  (public.vant_meta_calcular(:'a', t.dia(0))).meta, greatest(:'sem_missao'::numeric, 1210));

update pg_temp.missao_faturar set v = 99999;
select t.igual('A3 never above the 04/11 ceiling (1.3 × pace)', (public.vant_meta_calcular(:'a', t.dia(0))).meta, 1300);

update pg_temp.missao_faturar set v = 15;
update public.profiles set monthly_goal = 2 * :mensal where user_id = :'a';
select t.verdade('A4 editing the monthly goal with a mission active now changes the DEFCON goal',
  (public.vant_meta_calcular(:'a', t.dia(0))).meta > :'sem_missao'::numeric);
select t.verdade('A5 the mission is still attached to the day', (select missao is not null from public.metas_dia where user_id = :'a' and dia = t.dia(0)));
commit;
