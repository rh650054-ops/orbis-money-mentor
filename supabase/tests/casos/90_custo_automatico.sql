-- Homologation build 47 (05/12/2026, Rick): "o app tem que fazer isso sozinho". Sales tapped without
-- a product and bank sales get their cost from the seller's own costs; never zero, never blank while
-- there is a cost of his to compute from. Fictional data.
\set ON_ERROR_STOP on
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
\ir ../../migrations/20261204180000_vendas_desfeitas_auditoria.sql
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
\ir ../../migrations/20261205120000_regra_unica_faturamento_lucro.sql
\ir ../../migrations/20261205160000_custo_automatico.sql
\ir ../../migrations/20261205170000_lucro_estimado_missao_sobrar.sql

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
-- A: 13 tapped sales with their cost (100, cost 25 → his ratio 25%), one 200 tapped without a product,
--    and 60 found in the bank above the tapped sales
select t.vendedor('Auto A') as a \gset
select t.conexao(:'a', 'Nubank', t.hora(25, '09:00')) as ca \gset
select t.foco(:'a', d, '08:00', '17:00', 100, 0) from generate_series(4, 15) d;
select pg_temp.custo(:'a', d, 100, 25) from generate_series(4, 15) d;
select t.foco(:'a', 3, '08:00', '17:00', 100, 0);
select pg_temp.custo(:'a', 3, 100, 25);
select t.pix(:'ca', t.hora(3, '10:00'), 100, 'CLIENTE UM');
select t.pix(:'ca', t.hora(3, '15:00'), 60, 'CLIENTE SEM APP');
select t.foco(:'a', 2, '08:00', '17:00', 200, 0);
update public.defcon_sales s set created_at = cs.started_at + interval '1 hour' from public.challenge_sessions cs where cs.id = s.session_id and s.user_id = :'a';
select public.banco_reconciliar(:'a', t.dia(25));

select t.igual('K0 his own ratio: cost ÷ price of his costed sales', (public.custo_automatico_de(:'a', t.dia(1)) ->> 'fator')::numeric, 0.25);
select t.verdade('K0b ... from his sales', public.custo_automatico_de(:'a', t.dia(1)) ->> 'fonte' = 'vendas');
select pg_temp.core(:'a', 20, 1) as c \gset
select t.igual('K1 revenue unchanged: 1300 + 200 + 60', (:'c'::jsonb ->> 'faturamento')::numeric, 1560);
select t.igual('K2 automatic cost of the 260 without a real cost = 260 × 25%', (:'c'::jsonb -> 'custo_automatico' ->> 'valor')::numeric, 65);
select t.igual('K3 Lucro estimado = 1560 − 325 real − 65 estimated', (:'c'::jsonb -> 'resultados' -> 'estimado' ->> 'valor')::numeric, 1170);
select t.verdade('K4 an estimate is never apurado', (:'c'::jsonb -> 'resultados' ->> 'apurado') is null);
select t.verdade('K5 says which: estimado', :'c'::jsonb ->> 'lucro_status' = 'estimado');
select t.igual('K6 the real cost keeps priority and stays apart (cmv = 325 real only)', (:'c'::jsonb ->> 'cmv')::numeric, 325);
select t.igual('K7 the estimated part is labelled as estimated (cmv_estimado)', (:'c'::jsonb -> 'resultados' -> 'estimado' ->> 'cmv_estimado')::numeric, 65);
-- build 47 reads these: the Dashboard needs apurado (null → "não apurado"), Sobrar/DEFCON need status
select t.verdade('K8 build 47: status stays incompleto (Dashboard and Sobrar never show it as definitive)', :'c'::jsonb ->> 'status' = 'incompleto');
select t.igual('K9 build 47: what was sold without a real cost is still reported', (:'c'::jsonb ->> 'faturamento_sem_custo')::numeric, 260);
select t.verdade('K10 a fully costed period is apurado, no automatic line', (select x ->> 'lucro_status' = 'apurado' and not x ? 'custo_automatico' from (select pg_temp.core(:'a', 15, 4) as x) z));
select t.igual('K11 ... with its real profit (12 × 75)', (pg_temp.core(:'a', 15, 4) -> 'resultados' ->> 'apurado')::numeric, 900);

-- B: no cost anywhere (no costed sale, no product with cost): Lucro não apurado
select t.vendedor('Auto B') as b \gset
select t.foco(:'b', 2, '08:00', '17:00', 90, 0);
update public.defcon_sales s set created_at = cs.started_at + interval '1 hour' from public.challenge_sessions cs where cs.id = s.session_id and s.user_id = :'b';
select pg_temp.core(:'b', 5, 1) as cb \gset
select t.verdade('B1 nothing to calculate from: neither apurado nor estimado', (:'cb'::jsonb -> 'resultados' ->> 'apurado') is null and (:'cb'::jsonb -> 'resultados' -> 'estimado' ->> 'valor') is null);
select t.verdade('B2 says which: nao_apurado', :'cb'::jsonb ->> 'lucro_status' = 'nao_apurado');

-- C: under 10 costed sales → his registered products (cost 5, price 20 → 25%)
select t.vendedor('Auto C') as cc \gset
insert into public.products (user_id, name, cost, sale_price, is_active) values (:'cc', 'Shake', 5, 20, true), (:'cc', 'Velho', 9, 10, false);
select t.foco(:'cc', 2, '08:00', '17:00', 80, 0);
update public.defcon_sales s set created_at = cs.started_at + interval '1 hour' from public.challenge_sessions cs where cs.id = s.session_id and s.user_id = :'cc';
select t.igual('C1 few costed sales: active products'' cost ÷ price (inactive ignored)', (public.custo_automatico_de(:'cc', t.dia(1)) ->> 'fator')::numeric, 0.25);
select t.igual('C2 Lucro estimado = 80 − 20', (pg_temp.core(:'cc', 5, 1) -> 'resultados' -> 'estimado' ->> 'valor')::numeric, 60);
select t.verdade('C3 ... still not apurado', (pg_temp.core(:'cc', 5, 1) -> 'resultados' ->> 'apurado') is null);

-- M: the mission keeps the real profit (only it can conclude a mission) and gets the estimate beside it
insert into public.objetivos_lucro (user_id, alvo, inicio, fim, dias_trabalho, custo_unid, lucro_unid, plano)
values (:'a', 1000, t.dia(3), t.dia(-6), 10, 10, 10, null) returning id as obj \gset
select t.igual('M1 real profit done = 100 − 25 (sales without a real cost add none)',
  (select sum(lucro) from public.objetivo_lucro_dias(:'obj', t.dia(1)) where d < t.dia(0)), 75);
select public.objetivo_lucro_meta_dia(:'a', t.dia(0)) as m \gset
select t.igual('M2 lucro_feito stays real', (:'m'::jsonb ->> 'lucro_feito')::numeric, 75);
select t.verdade('M3 lucro_apurado stays false (build 47 note unchanged)', not (:'m'::jsonb ->> 'lucro_apurado')::boolean);
select t.igual('M4 Lucro estimado = 75 + (260 − 65)', (:'m'::jsonb ->> 'lucro_estimado')::numeric, 270);
select t.verdade('M5 says which: estimado', :'m'::jsonb ->> 'lucro_status' = 'estimado');
select t.verdade('M6 an estimate never concludes the mission', (select status from public.objetivos_lucro where id = :'obj') = 'ativo');
-- P: the mission screen shows progress on the estimate, but only the real profit concludes it
select set_config('request.jwt.claim.sub', :'a', false);
select public.objetivo_lucro_atual() as at \gset
select t.igual('P1 the real profit stays in lucro', (:'at'::jsonb ->> 'lucro')::numeric, 75);
select t.igual('P2 the estimate beside it', (:'at'::jsonb ->> 'lucro_estimado')::numeric, 270);
select t.verdade('P3 says which: estimado', :'at'::jsonb ->> 'lucro_status' = 'estimado');
select t.verdade('P4 not reached yet', not (:'at'::jsonb ->> 'meta_estimada_atingida')::boolean);
update public.objetivos_lucro set alvo = 250 where id = :'obj';
select public.objetivo_lucro_atual() as at2 \gset
select t.verdade('P5 the estimate reaches the target: said as reached by the estimate', (:'at2'::jsonb ->> 'meta_estimada_atingida')::boolean);
select t.verdade('P6 ... but the mission is never concluded on an estimate', :'at2'::jsonb ->> 'status' = 'ativo'
  and (select status from public.objetivos_lucro where id = :'obj') = 'ativo');
update public.objetivos_lucro set alvo = 60 where id = :'obj';
select t.verdade('P7 the real profit reaching the target concludes it (unchanged rule)', public.objetivo_lucro_atual() ->> 'status' = 'concluido');
select set_config('request.jwt.claim.sub', '', false);
commit;
