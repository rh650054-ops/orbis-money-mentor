-- "I am selling and I am not in the ranking" (Rick, 02/01/2027). The month's ranking row is created by
-- the SALE, in the server, whatever wrote the day. Fictional data only.
\set ON_ERROR_STOP on
set client_min_messages = error;
create table if not exists public.ranking_eventos (id bigserial primary key, user_id uuid, tipo text, outro_user_id uuid, outro_nome text,
  outro_avatar text, posicao_antes int, posicao_depois int, mes_referencia text, created_at timestamptz default now());
-- the real ordering (and its "passed you" notices), not the double
drop function public.recalculate_ranking_positions(text);
\ir ../../migrations/20261002190000_anti_travamento.sql

create temp table f (k text primary key, id uuid, s uuid);
create or replace function pg_temp.u(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.mes() returns text language sql as $$ select to_char(t.dia(0), 'YYYY-MM') $$;
create or replace function pg_temp.linha(p text, p_mes text default null) returns public.leaderboard_stats language sql as $$
  select ls.* from public.leaderboard_stats ls where ls.user_id = pg_temp.u(p) and ls.mes_referencia = coalesce(p_mes, pg_temp.mes()) $$;
-- a seller on VANT Quick: plan of 2 hours and today's session, whose totals belong to the server
create or replace function pg_temp.quick(p text, p_pro boolean default false) returns void language plpgsql as $$
declare u uuid := t.vendedor(p, 12, p_pro); v uuid := gen_random_uuid(); s uuid;
begin
  insert into public.defcon_persistencia_contas (user_id) values (u);
  insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (v, u, t.dia(0), 300, 2, 'normal', 150);
  insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount) select v, u, i, i || 'h', 150 from generate_series(0, 1) i;
  insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks) values (u, t.dia(0), 300, 'active', 2) returning id into s;
  insert into f values (p, u, s);
end $$;
create or replace function pg_temp.vende(p text, p_venda text, p_valor numeric, p_tipo text default 'venda') returns jsonb language plpgsql as $$
begin
  perform t.logar(pg_temp.u(p));
  perform set_config('request.headers', '{"x-vant-cliente":"2"}', false);
  return public.defcon_lancar(md5(p || p_venda)::uuid, p_tipo, (select s from f where k = p), 0, p_valor, 'dinheiro', null, null, null, 'app');
end $$;
update public.defcon_persistencia_config set marcar_novas = true;

-- A. the bug: first sale of the month in a Quick session
select pg_temp.quick('ana');
select t.verdade('A0 the session belongs to the server (the app does not write the day)', (select totais_servidor from public.challenge_sessions where id = (select s from f where k = 'ana')));
select pg_temp.vende('ana', 'v1', 25);
select t.igual('A1 the day is right', (select total_profit from public.daily_sales where user_id = pg_temp.u('ana')), 25);
select t.igual('A2 first sale of the month: she IS in the ranking, with the amount', (pg_temp.linha('ana')).faturamento_total_mes, 25);
select t.igual('A3 ...1 day worked (the screen only lists whoever has one)', (pg_temp.linha('ana')).dias_trabalhados_mes, 1);
select t.igual('A4 ...with a position', (pg_temp.linha('ana')).posicao_faturamento, 1);
select t.verdade('A5 ...and her name', (pg_temp.linha('ana')).nome_usuario = 'ana');

-- B. the row follows every sale of the ledger, and the undo
select pg_temp.vende('ana', 'v2', 40);
select t.igual('B1 second sale: 65', (pg_temp.linha('ana')).faturamento_total_mes, 65);
select pg_temp.vende('ana', 'v2', 40);
select t.igual('B2 the same sale sent again counts once', (pg_temp.linha('ana')).faturamento_total_mes, 65);
select pg_temp.vende('ana', 'v2', null, 'apagar_venda');
select t.igual('B3 sale undone: back to 25', (pg_temp.linha('ana')).faturamento_total_mes, 25);
select t.igual('B4 one row per month', (select count(*) from public.leaderboard_stats where user_id = pg_temp.u('ana')), 1);

-- C. whoever chose to hide, or was removed, stays out
select pg_temp.quick('oculta'); update public.profiles set ranking_oculto = true where user_id = pg_temp.u('oculta');
select pg_temp.quick('fora'); update public.profiles set ranking_hidden = true where user_id = pg_temp.u('fora');
select pg_temp.vende('oculta', 'v1', 90); select pg_temp.vende('fora', 'v1', 90);
select t.igual('C1 hidden by choice and removed by moderation: no row', (select count(*) from public.leaderboard_stats where user_id in (pg_temp.u('oculta'), pg_temp.u('fora'))), 0);
select t.igual('C2 ...and their sales are saved as always', (select sum(total_profit) from public.daily_sales where user_id in (pg_temp.u('oculta'), pg_temp.u('fora'))), 180);

-- D. positions and notices: entering notifies nobody, passing someone notifies both once
select pg_temp.quick('beto');
select pg_temp.vende('beto', 'v1', 10);
select t.igual('D1 enters below: 2nd', (pg_temp.linha('beto')).posicao_faturamento, 2);
select t.igual('D2 entering is not "passing": no notice', (select count(*) from public.ranking_eventos), 0);
select pg_temp.vende('beto', 'v2', 50);
select t.verdade('D3 passes: amount at once; everyone''s order waits for the 2 minutes', (pg_temp.linha('beto')).faturamento_total_mes = 60 and (pg_temp.linha('beto')).posicao_faturamento = 2);
update public.ranking_recalculo set em = now() - interval '3 minutes' where mes_referencia = pg_temp.mes();
select pg_temp.vende('beto', 'v3', 1);
select t.verdade('D3 ...and the next sale redoes it: 1st and 2nd', (pg_temp.linha('beto')).posicao_faturamento = 1 and (pg_temp.linha('ana')).posicao_faturamento = 2);
select t.igual('D4 ...one notice for each side', (select count(*) from public.ranking_eventos), 2);

-- E. bank connected: days already checked by the bank count by the bank, today by what was sold
select pg_temp.quick('caio', true);
create temp table ontem as select case when extract(day from t.dia(0)) > 1 then t.dia(1) end as d;  -- on the 1st there is no yesterday in this month
insert into public.daily_sales (user_id, date, total_profit, pix_sales) select pg_temp.u('caio'), d, 300, 300 from ontem where d is not null;
insert into public.ranking_dia_cache (user_id, dia, valor, pelo_banco) select pg_temp.u('caio'), d, 180, true from ontem where d is not null;
select pg_temp.vende('caio', 'v1', 20);
select t.igual('E1 bank day 180 (not 300) + today 20', (pg_temp.linha('caio')).faturamento_total_mes, (select case when d is null then 20 else 200 end from ontem));

-- F. today's app path (totals written by the phone)
insert into f values ('duda', t.vendedor('duda', 12, false));
insert into public.daily_sales (user_id, date, total_profit, cash_sales) values (pg_temp.u('duda'), t.dia(0), 70, 70);
select t.igual('F1 any path: the row is created by the sale', (pg_temp.linha('duda')).faturamento_total_mes, 70);
update public.daily_sales set total_profit = 80, cash_sales = 80 where user_id = pg_temp.u('duda');
select t.igual('F2 ...and an existing row stays with the app, as today', (pg_temp.linha('duda')).faturamento_total_mes, 70);
insert into f values ('eva', t.vendedor('eva', 12, false));
insert into public.daily_sales (user_id, date, cost) values (pg_temp.u('eva'), t.dia(0), 30);
select t.verdade('F3 a day with cost only does not enter', (pg_temp.linha('eva')).id is null);

-- G. month turn: a late send of last month enters that month; an edit of an old month reopens nothing
insert into f values ('gil', t.vendedor('gil', 12, false));
insert into public.daily_sales (user_id, date, total_profit, cash_sales) values (pg_temp.u('gil'), t.dia(40), 500, 500);
select t.igual('G1 a day of 40 days ago creates no row in a past ranking', (select count(*) from public.leaderboard_stats where user_id = pg_temp.u('gil')), 0);
select public.ranking_linha_garantir(pg_temp.u('gil'), to_char(t.dia(40), 'YYYY-MM'));
select t.igual('G2 the row of each month has only that month', (pg_temp.linha('gil', to_char(t.dia(40), 'YYYY-MM'))).faturamento_total_mes, 500);
create temp table virou as select (date_trunc('month', t.dia(0)) - interval '1 day')::date as d, extract(day from t.dia(0)) <= 6 as vale;  -- only the first days of a month can test it
insert into public.daily_sales (user_id, date, total_profit, cash_sales) select pg_temp.u('ana'), d, 33, 33 from virou where vale;
update public.daily_sales set total_profit = 44, cash_sales = 44 from virou where user_id = pg_temp.u('ana') and date = d;
select t.verdade('G3 first days of the month: last day sent late enters last month and follows', (select not vale or (pg_temp.linha('ana', to_char(d, 'YYYY-MM'))).faturamento_total_mes = 44 from virou));
insert into f values ('hugo', t.vendedor('hugo', 12, false));
insert into public.premio_fechamento (tipo, inicio, fim, user_id, posicao, valor, status) values ('mes', date '2026-01-01', date '2026-01-31', pg_temp.u('hugo'), 1, 1, 'homologado');
insert into public.daily_sales (user_id, date, total_profit, cash_sales) values (pg_temp.u('hugo'), date '2026-01-10', 99, 99);
select public.ranking_linha_garantir(pg_temp.u('hugo'), '2026-01');
select t.igual('G4 a month with the prize closed is never touched', (select count(*) from public.leaderboard_stats where mes_referencia = '2026-01'), 0);
delete from public.premio_fechamento where user_id = pg_temp.u('hugo');

-- H. the sale always wins: ranking busy, or broken
select dblink_connect('a', current_setting('vant.teste_conexao'));
select dblink_exec('a', 'begin');
select dblink_exec('a', format('update public.leaderboard_stats set updated_at = now() where user_id = %L', pg_temp.u('ana')));
select clock_timestamp() as t0 \gset
select pg_temp.vende('ana', 'v3', 15);
select t.verdade('H1 ranking row busy: the sale is saved and waits less than 1 s', clock_timestamp() - :'t0'::timestamptz < interval '1 second'
  and (select total_profit from public.daily_sales where user_id = pg_temp.u('ana') and date = t.dia(0)) = 40);
select dblink_exec('a', 'rollback');
select public.ranking_virada();
select t.igual('H2 ...and the hourly net brings the row up to date', (pg_temp.linha('ana')).faturamento_total_mes, 40);
select pg_temp.quick('iris');
begin;
create or replace function public.ranking_linha_garantir(p_user uuid, p_mes text) returns boolean language plpgsql as $$ begin raise exception 'broken'; end $$;
select pg_temp.vende('iris', 'v1', 60);
select t.igual('H3 ranking broken: the sale is saved anyway', (select total_profit from public.daily_sales where user_id = pg_temp.u('iris')), 60);
select (select count(*) from public.leaderboard_stats where user_id = pg_temp.u('iris')) as n \gset iris_
select t.igual('H3 ...only the ranking row is missing', :iris_n, 0);
commit;
\ir ../../migrations/20270102150000_ranking_entra_com_a_venda.sql
select public.ranking_virada();
select t.igual('H4 the hourly net puts in whoever was missing', (pg_temp.linha('iris')).faturamento_total_mes, 60);

-- I. the hourly net: what it does and does not touch
select t.igual('I1 no bank: the amount is checked against the days (80)', (pg_temp.linha('duda')).faturamento_total_mes, 80);
select t.igual('I2 hidden and removed stay out', (select count(*) from public.leaderboard_stats where user_id in (pg_temp.u('oculta'), pg_temp.u('fora'))), 0);
create temp table antes as select id, updated_at, faturamento_total_mes, posicao_faturamento from public.leaderboard_stats;
select public.ranking_virada();
select t.igual('I3 running it again changes nothing', (select count(*) from public.leaderboard_stats l full join antes a using (id)
  where l.id is null or a.id is null or l.faturamento_total_mes is distinct from a.faturamento_total_mes or l.posicao_faturamento is distinct from a.posicao_faturamento), 0);

-- J. nobody calls it from outside
select t.verdade('J2 ...nor read or write the control table', t.linhas_como('authenticated', pg_temp.u('ana'), 'select 1 from public.ranking_recalculo') = -1);
select t.verdade('J1 a signed-in client cannot put anyone in the ranking', t.erro(format('select public.ranking_linha_garantir(%L, %L)', pg_temp.u('ana'), pg_temp.mes()), 'authenticated', pg_temp.u('ana')) like '%42501%'
  or not has_function_privilege('authenticated', 'public.ranking_linha_garantir(uuid,text)', 'execute'));

-- K. the entry of whoever was left out (supabase/ranking-entrada/02_entrar.sql)
delete from public.leaderboard_stats where user_id in (pg_temp.u('ana'), pg_temp.u('iris')) and mes_referencia = pg_temp.mes();
create temp table resto as select id, user_id, faturamento_total_mes, dias_trabalhados_mes from public.leaderboard_stats;
create temp table vendas_antes as select * from public.daily_sales;
\ir ../../ranking-entrada/02_entrar.sql
select t.igual('K1 only the 2 left out enter', (select count(*) from public.leaderboard_stats where id not in (select id from resto)), 2);
select t.verdade('K2 ...with what they sold', (pg_temp.linha('ana')).faturamento_total_mes = 40 and (pg_temp.linha('iris')).faturamento_total_mes = 60);
select t.igual('K3 nobody else has amount or days changed', (select count(*) from resto r left join public.leaderboard_stats l using (id)
  where l.id is null or l.faturamento_total_mes <> r.faturamento_total_mes or l.dias_trabalhados_mes <> r.dias_trabalhados_mes), 0);
select t.igual('K4 no sale changes', (select count(*) from (table vendas_antes except table public.daily_sales) x), 0);
\ir ../../ranking-entrada/02_entrar.sql
select t.igual('K5 twice is the same as once', (select count(*) from public.leaderboard_stats where id not in (select id from resto)), 2);
