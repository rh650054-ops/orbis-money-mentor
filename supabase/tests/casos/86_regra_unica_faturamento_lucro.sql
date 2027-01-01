-- Homologation build 46 (05/12/2026, Rick): one revenue rule, one profit rule, the mission on the
-- same rule and "Reiniciar o dia" without orphan sales. Fictional data.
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

-- a tapped sale with its frozen cost (product_sales_log), like the stock trigger writes it
create or replace function pg_temp.custo(p_user uuid, p_dias int, p_valor numeric, p_custo numeric) returns void language plpgsql as $$
declare v uuid;
begin
  select s.id into v from public.defcon_sales s join public.challenge_sessions cs on cs.id = s.session_id
   where s.user_id = p_user and cs.date = t.dia(p_dias) and s.amount = p_valor order by s.created_at limit 1;
  insert into public.product_sales_log (user_id, product_id, quantity, total_amount, defcon_sale_id, unit_cost)
  values (p_user, gen_random_uuid(), 1, p_valor, v, p_custo);
  update public.defcon_sales s set product_id = l.product_id from public.product_sales_log l where l.defcon_sale_id = v and s.id = v;
end $$;
create or replace function pg_temp.core(p_user uuid, p_de int, p_ate int) returns jsonb language sql as $$
  select public.financeiro_periodo_de(p_user, t.dia(p_de), t.dia(p_ate)) $$;

begin;
select t.vendedor('Core A') as a \gset
select t.conexao(:'a', 'Nubank', t.hora(20, '09:00')) as ca \gset
-- R1 tapped 100 (cost 30) and the bank shows it + 60 from a customer nobody tapped (a resale)
select t.foco(:'a', 3, '08:00', '17:00', 100, 0);
select pg_temp.custo(:'a', 3, 100, 30);
select t.pix(:'ca', t.hora(3, '10:00'), 100, 'CLIENTE UM');
select t.pix(:'ca', t.hora(3, '15:00'), 60, 'REVENDEDOR DOIS');
-- R2 tapped 80 (cost 20), seen by the bank: counted once
select t.foco(:'a', 2, '08:00', '17:00', 80, 0);
select pg_temp.custo(:'a', 2, 80, 20);
select t.pix(:'ca', t.hora(2, '10:00'), 80, 'CLIENTE TRES');
-- R3 a transfer from the seller himself on day 2: never a sale
select t.pix(:'ca', t.hora(2, '16:00'), 300, 'EU MESMO');
update public.auto_detected_sales set own_transfer = true where user_id = :'a' and description like '%EU MESMO%';
-- R4 a day before the rule (31 days ago): the bank never adds revenue there
select t.foco(:'a', 31, '08:00', '17:00', 50, 0);
select t.pix(:'ca', t.hora(31, '10:00'), 50, 'CLIENTE ANTIGO');
select t.pix(:'ca', t.hora(31, '12:00'), 40, 'CLIENTE ANTIGO B');
-- the sales happened during their own day (t.foco leaves created_at = now)
update public.defcon_sales s set created_at = cs.started_at + interval '1 hour' from public.challenge_sessions cs where cs.id = s.session_id and s.user_id = :'a';
select public.banco_reconciliar(:'a', t.dia(35));

select t.igual('R1 the bank sale of the day is what is above the tapped sales', (select valor from public.vendas_banco_extras_de(:'a', t.dia(3), t.dia(3))), 60);
select t.igual('R2 a tapped sale seen by the bank adds nothing', (select count(*) from public.vendas_banco_extras_de(:'a', t.dia(2), t.dia(2))), 0);
select t.igual('R3 a personal transfer is never revenue', coalesce((select sum(valor) from public.vendas_banco_extras_de(:'a', t.dia(2), t.dia(2))), 0), 0);
select t.igual('R4 no bank revenue before faturamento_regra_desde()', (select count(*) from public.vendas_banco_extras_de(:'a', t.dia(35), t.dia(31))), 0);

select pg_temp.core(:'a', 5, 1) as c \gset
select t.igual('C1 Core revenue = tapped 180 + bank 60', (:'c'::jsonb ->> 'faturamento')::numeric, 240);
select t.igual('C2 the bank sale is inside "sem custo" (cost unknown, never zero)', (:'c'::jsonb ->> 'faturamento_sem_custo')::numeric, 60);
select t.verdade('C3 profit not measured while a cost is unknown', (:'c'::jsonb -> 'resultados' ->> 'apurado') is null);
select t.verdade('C4 and no estimate either', (:'c'::jsonb -> 'resultados' -> 'estimado' ->> 'valor') is null);
select t.igual('C5 status incompleto', (:'c'::jsonb ->> 'status' = 'incompleto')::int, 1);
select t.igual('C6 what is missing says R$ 60 of it came from the bank', (:'c'::jsonb -> 'resultados' -> 'falta' -> 0 ->> 'banco')::numeric, 60);
select t.igual('C7 the Core revenue equals the reconciled days (Dashboard): no second rule',
  (:'c'::jsonb ->> 'faturamento')::numeric,
  (select sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)) from public.daily_sales where user_id = :'a' and date between t.dia(5) and t.dia(1)));

-- only R2 (fully costed) → measured: 80 − 20 = 60
select pg_temp.core(:'a', 2, 2) as c2 \gset
select t.igual('C8 a day where every sale has its cost is measured (80 − 20)', (:'c2'::jsonb -> 'resultados' ->> 'apurado')::numeric, 60);

-- V the DEFCON month card: an account released to the Core sees the Core revenue (same as Dashboard/Relatório)
update public.profiles set monthly_goal = 6000 where user_id = :'a';
insert into public.financeiro_core_contas (user_id) values (:'a') on conflict do nothing;
select t.igual('V1 DEFCON month card = Core revenue of the month so far (released account)',
  (public.vant_meta_calcular(:'a', t.dia(0))).vendido_mes,
  -- on the 1st there is no day before today in the month: nothing sold yet
  case when extract(day from t.dia(0)) = 1 then 0 else
  (public.financeiro_periodo_de(:'a', date_trunc('month', t.dia(0))::date, t.dia(1)) ->> 'faturamento')::numeric end);
delete from public.financeiro_core_contas where user_id = :'a';
select t.igual('V2 not released: the month card keeps the daily rows (Core not widened)',
  (public.vant_meta_calcular(:'a', t.dia(0))).vendido_mes,
  (select coalesce(sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)), 0) from public.daily_sales where user_id = :'a' and date >= date_trunc('month', t.dia(0))::date and date < t.dia(0)));

-- M mission: alvo 1000 from day 3, sales with cost give profit, the bank sale gives revenue only
insert into public.objetivos_lucro (user_id, alvo, inicio, fim, dias_trabalho, custo_unid, lucro_unid, plano)
values (:'a', 1000, t.dia(3), t.dia(-6), 10, 10, 10, null) returning id as obj \gset
select t.igual('M1 profit done = (100 − 30) + (80 − 20); the bank 60 adds none',
  (select sum(lucro) from public.objetivo_lucro_dias(:'obj', t.dia(1)) where d < t.dia(0)), 130);
select t.igual('M2 revenue of the mission days includes the bank sale', (select sum(vendido) from public.objetivo_lucro_dias(:'obj', t.dia(1))), 240);
select public.objetivo_lucro_meta_dia(:'a', t.dia(0)) as m \gset
select t.verdade('M3 the mission says the profit is not fully measured', (:'m'::jsonb ->> 'lucro_apurado')::boolean = false);
select t.igual('M4 the real contribution margin of the costed sales: (180 − 50) / 180', round((:'m'::jsonb ->> 'margem_contribuicao')::numeric), 72);
select t.verdade('M4b ... read from the history, not the mission', :'m'::jsonb ->> 'margem_fonte' = 'historico');
-- (1000 − 130 + 0 expected expenses) / margin, over 8 remaining work days (10 planned − 2 worked)
select t.igual('M5 revenue still needed = (alvo − profit done + expenses) ÷ margin',
  round((:'m'::jsonb ->> 'faturar_total')::numeric), round(870 / ((:'m'::jsonb ->> 'margem_contribuicao')::numeric / 100)));
select t.igual('M6 today = that ÷ the 8 work days left', round((:'m'::jsonb ->> 'faturar')::numeric, 1), round((:'m'::jsonb ->> 'faturar_total')::numeric / 8, 1));
select t.verdade('M7 R$ 5.000 in 15 days is never "lucro ÷ dias": revenue asked > profit asked', (:'m'::jsonb ->> 'faturar')::numeric > 870 / 8.0);
-- M8 without enough costed history the mission's own unit margin is used and said
update public.product_sales_log set unit_cost = null where user_id = :'a';
select public.objetivo_lucro_meta_dia(:'a', t.dia(0)) as m2 \gset
select t.igual('M8 no costed history: the mission margin (10 / 20 = 50%)', (:'m2'::jsonb ->> 'margem_contribuicao')::numeric, 50);
select t.verdade('M8b ... and the screen is told what is missing', (:'m2'::jsonb -> 'faltam_dados') ? 'historico de vendas com custo');
update public.product_sales_log l set unit_cost = case when l.total_amount = 100 then 30 else 20 end where user_id = :'a';

-- X "Reiniciar o dia": the session goes, its sales go to the undo audit (restorable), none left orphan
select t.foco(:'a', 0, '07:00', '07:30', 40, 20);
select id as sess from public.challenge_sessions where user_id = :'a' and date = t.dia(0) \gset
delete from public.challenge_sessions where id = :'sess';
select t.igual('X1 no sale left pointing at the deleted session', (select count(*) from public.defcon_sales where session_id = :'sess'), 0);
select t.igual('X2 both sales kept in the undo audit', (select count(*) from public.defcon_vendas_desfeitas where session_id = :'sess'), 2);
select t.igual('X3 ... with their amounts', (select sum((linha ->> 'amount')::numeric) from public.defcon_vendas_desfeitas where session_id = :'sess'), 60);
commit;
