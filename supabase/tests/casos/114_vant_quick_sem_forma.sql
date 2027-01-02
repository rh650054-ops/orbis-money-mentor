-- VANT Quick never guesses how the customer paid (02/01/2027, Rick). Fictional data.
\set ON_ERROR_STOP on
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
create or replace function public.banco_pix_atrasado_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
create or replace function pg_temp.id(p text) returns uuid language sql immutable as $$ select md5('id-' || p)::uuid $$;
create or replace function pg_temp.esperar() returns void language sql as $$ update public.vant_quick_credenciais set ultimo_uso_em = now() - interval '5 seconds' $$;
create or replace function pg_temp.d(p_user uuid, p_dia int) returns public.daily_sales language sql as $$ select * from public.daily_sales where user_id = p_user and date = t.dia(p_dia) $$;
create table if not exists public.competitions (id uuid primary key default gen_random_uuid(), starts_at timestamptz, ends_at timestamptz, status text);
create table if not exists public.competition_participants (id uuid primary key default gen_random_uuid(), competition_id uuid, user_id uuid);
-- a running DEFCON of today
create or replace function pg_temp.hoje(p_user uuid) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid(); sid uuid;
begin
  insert into public.defcon_persistencia_contas (user_id) values (p_user) on conflict do nothing;
  insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (v, p_user, t.dia(0), 500, 1, 'normal', 500);
  insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount, timer_status, timer_started_at) values (v, p_user, 0, '8h', 500, 'running', now() - interval '5 minutes');
  insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks, current_block_index) values (p_user, t.dia(0), 500, 'active', 1, 0) returning id into sid;
  return sid;
end $$;
-- a closed day of VANT Quick sales. p_chute: the way it was (the guess written as cash); otherwise open
create or replace function pg_temp.dia_quick(p_user uuid, p_dia int, p_valores numeric[], p_chute boolean default false) returns void language plpgsql as $$
declare s uuid := gen_random_uuid(); v_total numeric := (select sum(x) from unnest(p_valores) x);
begin
  insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at, ended_at)
  values (s, p_user, t.dia(p_dia), 'completed', 500, v_total, t.hora(p_dia, '12:00'), t.hora(p_dia, '18:00'));
  insert into public.defcon_sales (user_id, session_id, amount, method, forma_aberta, created_at)
  select p_user, s, x, case when p_chute then 'dinheiro' else 'pix' end, not p_chute, t.hora(p_dia, '12:30') from unnest(p_valores) x;
  insert into public.daily_sales (user_id, date, total_profit, pix_sales, cash_sales, total_debt)
  values (p_user, t.dia(p_dia), v_total, case when p_chute then 0 else v_total end, case when p_chute then v_total else 0 end, 0);
end $$;
-- what the app writes when the cash of a closed day is typed (ajustarDinheiro): vendeu never changes
create or replace function pg_temp.digitar(p_user uuid, p_dia int, p_din numeric) returns void language sql as $$
  update public.daily_sales set cash_sales = p_din, pix_sales = least(pix_sales, total_profit + total_debt - p_din), dinheiro_informado = p_din,
         total_debt = total_profit + total_debt - p_din - least(pix_sales, total_profit + total_debt - p_din),
         total_profit = p_din + least(pix_sales, total_profit + total_debt - p_din)
   where user_id = p_user and date = t.dia(p_dia) $$;

update public.defcon_persistencia_config set marcar_novas = true, vant_quick = true;

-- A. the tap
select t.vendedor('Quick') as a \gset
insert into public.products (id, user_id, name, sale_price, stock_quantity, controla_estoque) values (pg_temp.id('bat'), :'a', 'Batida', 20, 50, true);
insert into public.product_price_tiers (user_id, product_id, qty, price) values (:'a', pg_temp.id('bat'), 2, 35), (:'a', pg_temp.id('bat'), 3, 50);
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial) values (:'a', t.dia(0), pg_temp.id('bat'), 'Batida', 50);
select pg_temp.hoje(:'a') as s \gset
select t.logar(:'a');
select public.vant_quick_emitir('iphone-sem-forma-1') ->> 'token' as tk \gset
select public.vant_quick_opcoes(:'a') as o \gset
select t.igual('A1 only two buttons, even with a "3 por" price', jsonb_array_length(:'o'::jsonb), 2);
select t.verdade('A2 they are 1 unit R$ 20 and 2 units R$ 35', :'o'::jsonb -> 0 ->> 'rotulo' = '1 unidade' and (:'o'::jsonb -> 0 ->> 'valor')::numeric = 20
  and :'o'::jsonb -> 1 ->> 'rotulo' = '2 unidades' and (:'o'::jsonb -> 1 ->> 'valor')::numeric = 35);
select t.verdade('A3 no button carries a guessed method', (select bool_and(e ->> 'metodo' is null) from jsonb_array_elements(:'o'::jsonb) e));
select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('q1'), 'atividade', 'p:' || pg_temp.id('bat') || ':1', 20) as r \gset
select t.verdade('A4 the first sale of the value is NOT cash: the form is open', (select forma_aberta and method = 'pix' from public.defcon_sales where id = pg_temp.id('q1')));
select t.igual('A5 the phone gets the day''s revenue back at once', (:'r'::jsonb -> 'painel' ->> 'faturamento')::numeric, 20);
-- a sale launched in the app, with cash chosen: stays cash, and the next tap does not copy it
select public.defcon_lancar(pg_temp.id('app'), 'venda', :'s'::uuid, 0, 20, 'dinheiro', pg_temp.id('bat'), 1);
select pg_temp.esperar();
select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('q2'), 'widget', 'p:' || pg_temp.id('bat') || ':1', 20);
select t.verdade('A6 the app''s sale keeps the cash chosen there', (select method = 'dinheiro' and not forma_aberta from public.defcon_sales where id = pg_temp.id('app')));
select t.verdade('A7 the next tap does not copy it', (select forma_aberta from public.defcon_sales where id = pg_temp.id('q2')));
-- an iPhone already installed sends the cash it read from an old panel, in a sale kept offline
select public.vant_quick_sincronizar(:'tk', pg_temp.id('q3'), 'atividade', now() - interval '1 minute', 35, 'dinheiro', pg_temp.id('bat'), 2, :'s'::uuid, 0, null);
select t.verdade('A8 a method sent by an installed iPhone is ignored', (select forma_aberta and method = 'pix' and amount = 35 and qty = 2 from public.defcon_sales where id = pg_temp.id('q3')));
select pg_temp.esperar();
select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('q4'), 'atividade', 'p:' || pg_temp.id('bat') || ':3', 50) as r3 \gset
select t.verdade('A9 a button drawn before (3 units) is refused and the new buttons come back', :'r3'::jsonb ->> 'motivo' = 'opcao_indisponivel'
  and jsonb_array_length(:'r3'::jsonb -> 'painel' -> 'opcoes') = 2);
select t.igual('A10 the day: 20 + 20 + 20 + 35 = 95', (pg_temp.d(:'a', 0)).total_profit, 95);
select t.igual('A11 ...cash is only what was said to be cash', (pg_temp.d(:'a', 0)).cash_sales, 20);
select t.igual('A12 ...the session total', (select total_sold from public.challenge_sessions where id = :'s'), 95);
select t.igual('A13 ...and the ranking of the month', (select faturamento_total_mes from public.leaderboard_stats where user_id = :'a' and mes_referencia = to_char(t.dia(0), 'YYYY-MM')), 95);
select t.igual('A14 75 are still open', public.quick_sem_forma(:'a', t.dia(0)), 75);
-- the closing of today, as the app does it: 60 in cash, the rest is Pix, block total untouched
select hb.id as bl from public.hourly_goal_blocks hb join public.daily_goal_plans p on p.id = hb.plan_id where p.user_id = :'a' and p.date = t.dia(0) \gset
select public.defcon_redistribuir_bloco(pg_temp.id('fecha'), :'bl', '{"dinheiro":60,"cartao":0,"pix":35,"calote":0}');
select t.verdade('A15 closing with 60 in cash: 60 cash + 35 Pix, still 95', (pg_temp.d(:'a', 0)).cash_sales = 60 and (pg_temp.d(:'a', 0)).pix_sales = 35 and (pg_temp.d(:'a', 0)).total_profit = 95);
select t.igual('A16 nothing open after the closing', public.quick_sem_forma(:'a', t.dia(0)), 0);

-- B. the same sale counted twice: how it was and how it is. 312 sold, 115 came by Pix, nobody typed the cash
select t.vendedor('Antes') as v \gset
select t.conexao(:'v', 'Nubank', t.hora(20, '09:00')) as cv \gset
select pg_temp.dia_quick(:'v', 1, array[20,20,20,20,20,35,17,20,20,20,20,20,20,20,20], true);
select t.pix(:'cv', t.hora(1, '13:00'), 20, 'ANA UM'), t.pix(:'cv', t.hora(1, '13:10'), 20, 'BIA DOIS'), t.pix(:'cv', t.hora(1, '13:20'), 20, 'CAIO TRES'),
       t.pix(:'cv', t.hora(1, '13:30'), 35, 'DORA QUATRO'), t.pix(:'cv', t.hora(1, '13:40'), 20, 'EDU CINCO');
select public.banco_reconciliar(:'v');
select t.igual('B1 THE BUG: 312 sold became 427 (the guessed cash + the same sales in the bank)', (pg_temp.d(:'v', 1)).total_profit, 427);
select t.vendedor('Agora') as n \gset
select t.conexao(:'n', 'Nubank', t.hora(20, '09:00')) as cn \gset
select pg_temp.dia_quick(:'n', 1, array[20,20,20,20,20,35,17,20,20,20,20,20,20,20,20]);
select t.pix(:'cn', t.hora(1, '13:00'), 20, 'ANA UM'), t.pix(:'cn', t.hora(1, '13:10'), 20, 'BIA DOIS'), t.pix(:'cn', t.hora(1, '13:20'), 20, 'CAIO TRES'),
       t.pix(:'cn', t.hora(1, '13:30'), 35, 'DORA QUATRO'), t.pix(:'cn', t.hora(1, '13:40'), 20, 'EDU CINCO');
select public.banco_reconciliar(:'n');
select t.igual('B2 now: 115 received', (pg_temp.d(:'n', 1)).total_profit, 115);
select t.igual('B3 ...197 waiting for an answer, so sold is still 312', (pg_temp.d(:'n', 1)).total_debt, 197);
select t.logar(:'n');
select t.verdade('B4 the app knows what to ask: that day, 312 sold, 312 open', (select dia = t.dia(1) and vendeu = 312 and aberto = 312 from public.quick_dinheiro_pendente()));
select pg_temp.digitar(:'n', 1, 180);
select public.banco_reconciliar(:'n');
select t.verdade('B5 180 in cash typed the next day: 180 + 115 received, 17 missing', (pg_temp.d(:'n', 1)).total_profit = 295 and (pg_temp.d(:'n', 1)).total_debt = 17);
select t.igual('B6 never asked again', (select count(*)::numeric from public.quick_dinheiro_pendente()), 0);
select t.pix(:'cn', t.hora(1, '20:00'), 17, 'FABI SEIS');
select public.banco_reconciliar(:'n');
select t.verdade('B7 a Pix that fell after the closing, the same day: 312 received, nothing missing', (pg_temp.d(:'n', 1)).total_profit = 312 and (pg_temp.d(:'n', 1)).total_debt = 0);
select t.pix(:'cn', t.hora(1, '20:30'), 15, 'GIL SETE');
select public.banco_reconciliar(:'n');
select t.igual('B8 money with no sale behind it never invents a sale on a day with cash typed', (pg_temp.d(:'n', 1)).total_profit, 312);
select t.igual('B9 the ranking of the day is what the bank showed, as before', (select valor from public.ranking_valor_dias(t.dia(1), t.dia(1), :'n')), 147);

-- C. a seller with no bank: cash typed, the rest is Pix; nothing typed, the day still adds up
select t.vendedor('Sem banco', 12, false) as c \gset
select pg_temp.dia_quick(:'c', 2, array[20,20,35]);
select t.igual('C1 nothing typed: 75 sold', (pg_temp.d(:'c', 2)).total_profit, 75);
select pg_temp.digitar(:'c', 2, 20);
select t.verdade('C2 20 in cash: the other 55 are Pix', (pg_temp.d(:'c', 2)).cash_sales = 20 and (pg_temp.d(:'c', 2)).pix_sales = 55 and (pg_temp.d(:'c', 2)).total_profit = 75 and (pg_temp.d(:'c', 2)).total_debt = 0);

-- D. the Pix of the next morning still goes back to its day (#496) when the day it arrived has cash typed
select t.vendedor('Atrasado') as e \gset
select t.conexao(:'e', 'Nubank', t.hora(20, '09:00')) as ce \gset
select pg_temp.dia_quick(:'e', 2, array[50,50]);
select t.pix(:'ce', t.hora(2, '13:00'), 70, 'HUGO OITO');
select pg_temp.digitar(:'e', 2, 0);
select pg_temp.dia_quick(:'e', 1, array[50,50]);
select pg_temp.digitar(:'e', 1, 50);
select t.pix(:'ce', t.hora(1, '13:00'), 50, 'IVO NOVE');
select t.pix(:'ce', t.hora(1, '08:00'), 30, 'JUCA DEZ');
select public.banco_reconciliar(:'e');
select t.verdade('D1 the 30 of the morning complete the day before', (pg_temp.d(:'e', 2)).total_profit = 100 and (pg_temp.d(:'e', 2)).total_debt = 0);
select t.verdade('D2 the day it arrived keeps 50 cash + 50 Pix', (pg_temp.d(:'e', 1)).cash_sales = 50 and (pg_temp.d(:'e', 1)).pix_sales = 50 and (pg_temp.d(:'e', 1)).total_debt = 0);

-- E. who may read what
select t.verdade('E1 nobody reads another seller''s open value', not has_function_privilege('authenticated', 'public.quick_sem_forma(uuid, date)', 'execute')
  and not has_function_privilege('anon', 'public.quick_dinheiro_pendente()', 'execute') and has_function_privilege('authenticated', 'public.quick_dinheiro_pendente()', 'execute'));
-- a sale undone before this migration (archived without the column) can still be put back
select t.verdade('E2 an old undone sale can still be restored', (jsonb_populate_record(null::public.defcon_sales, '{"amount": 10, "method": "pix"}')).forma_aberta is null
  and not (select attnotnull from pg_attribute where attrelid = 'public.defcon_sales'::regclass and attname = 'forma_aberta'));

-- F. undo
\ir ../../rollback/rollback_20270102190000_vant_quick_sem_forma.sql
select t.verdade('F1 after the undo the guess is back, and the sales already written keep their value', to_regproc('public.vant_quick_metodo') is not null
  and to_regproc('public.quick_dinheiro_pendente') is null and (select sum(amount) from public.defcon_sales where user_id = :'a') = 95);
\ir ../../migrations/20270102190000_vant_quick_sem_forma.sql
select t.verdade('F2 and it can be applied again', to_regproc('public.vant_quick_metodo') is null and to_regproc('public.quick_dinheiro_pendente') is not null);
