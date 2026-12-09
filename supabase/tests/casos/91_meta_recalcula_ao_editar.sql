-- 08/12/2026 (Rick): editing the goal (planning or a profit mission) must refresh the DEFCON goal
-- now, not after the night recalc. Fictional data.
\set ON_ERROR_STOP on
create table if not exists public.objetivos_lucro (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, alvo numeric not null, inicio date not null, fim date not null,
  dias_trabalho int not null, custo_unid numeric not null default 0, lucro_unid numeric not null default 0,
  status text not null default 'ativo', analise jsonb not null default '{}'::jsonb, criado_em timestamptz not null default now(),
  plano jsonb, calote_fonte text);
create table if not exists public.metas_dia (
  user_id uuid not null, dia date not null, ritmo numeric not null, amostra_dia integer not null default 0, precisa_dia numeric not null,
  dias_restantes integer not null, vendido_mes numeric not null, meta_mensal numeric not null, falta_mes numeric not null, meta numeric not null,
  minimo numeric not null, turbo numeric not null, status text not null, mes_viavel numeric not null, ticket numeric, plano_maximo jsonb, curva jsonb,
  calculada_em timestamptz not null default now(), modo text not null default 'padrao', meta_adaptativa numeric, dias_vendidos integer not null default 0,
  missao jsonb, primary key (user_id, dia));
create or replace function public.meta_dias_de_trabalho(p_de date, p_dias text[], p_incluir_hoje boolean default true)
returns integer language sql immutable set search_path to 'public' as $$ select 20 $$;
create or replace function public.vant_recursos_pro(p uuid) returns boolean language sql as $$ select true $$;
alter table public.profiles add column if not exists monthly_goal numeric, add column if not exists goal_hours int,
  add column if not exists working_days text[], add column if not exists base_daily_goal numeric, add column if not exists meta_adaptativa boolean;
\ir ../../migrations/20261208090000_meta_recalcula_ao_editar.sql

create or replace function pg_temp.cache(p_user uuid, p_dia date) returns void language sql as $$
  insert into public.metas_dia (user_id, dia, ritmo, precisa_dia, dias_restantes, vendido_mes, meta_mensal, falta_mes, meta, minimo, turbo, status, mes_viavel, calculada_em)
  values (p_user, p_dia, 100, 100, 10, 0, 3000, 3000, 150, 100, 200, 'ok', 3000, now()) $$;
create or replace function pg_temp.velha(p_user uuid, p_dia date) returns boolean language sql as $$
  select calculada_em = '-infinity' from public.metas_dia where user_id = p_user and dia = p_dia $$;

begin;
select t.vendedor('Meta A') as a \gset
select t.vendedor('Meta B') as b \gset
select pg_temp.cache(:'a', t.dia(0)); select pg_temp.cache(:'a', t.dia(1)); select pg_temp.cache(:'a', t.dia(-1));
select pg_temp.cache(:'b', t.dia(0));

update public.profiles set nickname = 'outro' where user_id = :'a';
select t.verdade('M0 a change outside the goal fields keeps the cache', not pg_temp.velha(:'a', t.dia(0)));

update public.profiles set monthly_goal = 6000 where user_id = :'a';
select t.verdade('M1 editing the monthly goal marks today''s goal to recalc', pg_temp.velha(:'a', t.dia(0)));
select t.verdade('M2 ... and tomorrow''s', pg_temp.velha(:'a', t.dia(-1)));
select t.verdade('M3 ... never a past day', not pg_temp.velha(:'a', t.dia(1)));
select t.verdade('M4 ... never another seller', not pg_temp.velha(:'b', t.dia(0)));
select t.igual('M5 nothing deleted', (select count(*) from public.metas_dia where user_id = :'a'), 3);

select pg_temp.cache(:'b', t.dia(-1));
update public.metas_dia set calculada_em = now() where user_id = :'b';
insert into public.objetivos_lucro (user_id, alvo, inicio, fim, dias_trabalho) values (:'b', 2000, t.dia(0), t.dia(-20), 15) returning id as obj \gset
select t.verdade('M6 creating a profit mission (Lucro no bolso / Planejar) marks the goal to recalc', pg_temp.velha(:'b', t.dia(0)));
update public.metas_dia set calculada_em = now() where user_id = :'b';
update public.objetivos_lucro set alvo = 3000 where id = :'obj';
select t.verdade('M7 changing the mission target too', pg_temp.velha(:'b', t.dia(0)));
update public.metas_dia set calculada_em = now() where user_id = :'b';
update public.objetivos_lucro set status = 'cancelado' where id = :'obj';
select t.verdade('M8 ending the mission too', pg_temp.velha(:'b', t.dia(-1)));
commit;
