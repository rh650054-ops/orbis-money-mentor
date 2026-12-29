-- 29/12/2026 (Rick): until the first sale the DEFCON asks for the plan's own daily value. Fictional data.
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
\ir ../../migrations/20261229100000_meta_do_plano_ate_a_primeira_venda.sql

-- the mission's revenue for today is driven by a fake objetivo_lucro_meta_dia (its own math is case 86)
create table pg_temp.missao (faturar numeric, trabalha boolean);
create or replace function public.objetivo_lucro_meta_dia(p_user uuid, p_dia date) returns jsonb language sql as $$
  select case when faturar is null then null
              -- like the real one: a seller whose only mission was cancelled has no mission today
              when exists (select 1 from public.objetivos_lucro o where o.user_id = p_user and o.status = 'cancelado')
               and not exists (select 1 from public.objetivos_lucro o where o.user_id = p_user and o.status = 'ativo') then null
              else jsonb_build_object('faturar', faturar, 'trabalha', trabalha) end from pg_temp.missao $$;

begin;
select t.vendedor('Plano A') as a \gset
insert into pg_temp.missao values (null, null);
-- Rick's case of 27/12: R$ 20.000 a month, 6 days → the plan says R$ 833 and the DEFCON asked R$ 1.080
update public.profiles set monthly_goal = 20000, base_daily_goal = 833, goal_hours = 8, meta_adaptativa = false,
  working_days = '{monday,tuesday,wednesday,thursday,friday,saturday}' where user_id = :'a';
select t.igual('P1 end of the month: the plan''s value, not 1.080', (public.vant_meta_calcular(:'a', '2027-03-29')).meta, 833::numeric);
select t.igual('P2 first day of the month: the plan''s value too', (public.vant_meta_calcular(:'a', '2027-03-01')).meta, 833::numeric);
select t.igual('P3 middle of the month', (public.vant_meta_calcular(:'a', '2027-03-15')).meta, 833::numeric);
select t.igual('P4 a day off keeps the same number', (public.vant_meta_calcular(:'a', '2027-03-28')).meta, 833::numeric);
select t.verdade('P5 the range follows the goal', (select minimo < meta and meta < turbo from public.metas_dia where user_id = :'a' and dia = '2027-03-29'));
select t.verdade('P6 still learning, origin = planning', (select status || ':' || origem from public.metas_dia where user_id = :'a' and dia = '2027-03-29') = 'aprendendo:planejamento');

-- every combination of the start screen (month x days a week), on the last days of the month
create temp table combos as
  select m.mensal, d.n, round(m.mensal / 4.0 / d.n) as diaria,
         ('{monday,tuesday,wednesday,thursday,friday,saturday,sunday}'::text[])[1:d.n] as dias
    from (values (100), (1000), (4800), (6000), (10000), (120000)) m(mensal), (values (4), (5), (6), (7)) d(n);
create temp table saiu (mensal int, n int, dia date, diaria numeric, meta numeric);
do $$ declare c record; x date; u uuid := (select user_id from public.profiles where nickname = 'Plano A'); begin
  for c in select * from combos loop
    update public.profiles set monthly_goal = c.mensal, base_daily_goal = c.diaria, working_days = c.dias where user_id = u;
    foreach x in array array['2027-03-01', '2027-03-16', '2027-03-31']::date[] loop
      insert into saiu select c.mensal, c.n, x, c.diaria, (public.vant_meta_calcular(u, x)).meta;
    end loop;
  end loop;
end $$;
select t.igual('P7 24 plans x 3 days of the month checked', (select count(*) from saiu), 72::numeric);
select t.igual('P8 ... and none differs from the plan', (select count(*) from saiu where meta is distinct from diaria), 0::numeric);

-- what stays as it was
update public.profiles set monthly_goal = 20000, base_daily_goal = 833, working_days = '{monday,tuesday,wednesday,thursday,friday,saturday}' where user_id = :'a';
select t.logar(:'a');
select t.igual('P9 today''s custom goal still wins', (public.meta_hoje_definir(300, 5)).meta, 300::numeric);
select t.igual('P10 restoring goes back to the plan', (public.meta_hoje_restaurar()).meta, 833::numeric);
update public.profiles set monthly_goal = 0 where user_id = :'a';
select t.igual('P11 without a plan nothing changes (base, rounded)', (public.vant_meta_calcular(:'a', '2027-03-29')).meta, 830::numeric);
update public.profiles set monthly_goal = 20000 where user_id = :'a';
insert into public.daily_sales (user_id, date, cash_sales, total_profit) values (:'a', '2027-03-26', 700, 700);
select t.igual('P12 after the first sale the old rule is back: 1.3 x what he sells', (public.vant_meta_calcular(:'a', '2027-03-29')).meta, 910::numeric);
commit;
