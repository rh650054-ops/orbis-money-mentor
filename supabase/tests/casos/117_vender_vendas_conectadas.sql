-- Vender tab "Vendas Conectadas" (02/01/2027, Rick): a day adds up, lancado is what he tapped. Fictional data.
\set ON_ERROR_STOP on
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
-- one field of one day, as the logged-in seller reads it
create or replace function pg_temp.campo(d int, c text) returns numeric language sql as $$
  select (x ->> c)::numeric from jsonb_array_elements(public.vender_conciliacao(7) -> 'dias') x where (x ->> 'dia')::date = t.dia(d) $$;

-- A the case of Rick's screenshot: the bank shows more than he tapped and midnight rewrites the day
select t.vendedor('Conectada A') as a \gset
select t.conexao(:'a', 'Nubank', t.hora(20, '09:00')) as ca \gset
select t.foco(:'a', 2, '12:00', '18:00', 100, 50);
select t.pix(:'ca', t.hora(2, '13:00'), 130, 'ANA ALMEIDA');
select t.logar(:'a');
select t.igual('A0 before midnight fez is what he tapped', pg_temp.campo(2, 'fez'), 150);
select public.banco_reconciliar(:'a');
select t.igual('A1 after midnight fez became the bank (the old field, unchanged)', pg_temp.campo(2, 'fez'), 180);
select t.igual('A2 lancado is still what he tapped', pg_temp.campo(2, 'lancado'), 150);
select t.igual('A3 caiu is only the bank, cash apart', pg_temp.campo(2, 'caiu'), 130);
select t.igual('A4 cash', pg_temp.campo(2, 'dinheiro'), 50);
select t.igual('A5 no open form when there is none', pg_temp.campo(2, 'sem_forma'), 0);

-- B missing money
select t.vendedor('Conectada B') as b \gset
select t.conexao(:'b', 'Nubank', t.hora(20, '09:00')) as cb \gset
select t.foco(:'b', 2, '12:00', '18:00', 100, 40);
select t.pix(:'cb', t.hora(2, '13:00'), 70, 'BIA BARROS');
select public.banco_reconciliar(:'b');
select t.logar(:'b');
select t.igual('B1 lancado = bank + cash + 30 missing', pg_temp.campo(2, 'lancado') - pg_temp.campo(2, 'caiu') - pg_temp.campo(2, 'dinheiro'), 30);

-- C a day corrected by hand is his own number, whatever he tapped
select t.vendedor('Conectada C') as c \gset
select t.conexao(:'c', 'Nubank', t.hora(20, '09:00')) as cc \gset
select t.foco(:'c', 2, '12:00', '18:00', 100);
update public.daily_sales set total_profit = 160, pix_sales = 160, pix_manual = true where user_id = :'c';
select t.logar(:'c');
select t.igual('C1 corrected by hand wins over the taps', pg_temp.campo(2, 'lancado'), 160);

-- D the last entries: 3 per day, newest first, first name only, nobody else's
select t.vendedor('Conectada D') as d \gset
select t.conexao(:'d', 'Nubank', t.hora(20, '09:00')) as cd \gset
select t.foco(:'d', 1, '08:00', '18:00', 40);
select t.pix(:'cd', t.hora(1, '09:00'), 10, 'ANA ALMEIDA');
select t.pix(:'cd', t.hora(1, '10:00'), 11, 'BIA BARROS');
select t.pix(:'cd', t.hora(1, '11:00'), 12, 'CARLA CAMPOS');
select t.pix(:'cd', t.hora(1, '12:00'), 13, 'DORA DIAS');
select t.logar(:'d');
create temp table ult as select x, n from jsonb_array_elements(public.vender_conciliacao(7) -> 'ultimas') with ordinality as j(x, n);
select t.igual('D1 three entries', (select count(*) from ult), 3);
select t.igual('D2 newest first', (select (x ->> 'valor')::numeric from ult where n = 1), 13);
select t.verdade('D3 first name only', (select x ->> 'nome' = 'Dora' from ult where n = 1));
select t.logar(:'c');
select t.igual('D4 another seller sees none of them', jsonb_array_length(public.vender_conciliacao(7) -> 'ultimas'), 0);

-- E with the column of #507: an open form is told apart until he informs the cash
alter table public.defcon_sales add column if not exists forma_aberta boolean default false;
select t.vendedor('Conectada E') as e \gset
select t.conexao(:'e', 'Nubank', t.hora(20, '09:00')) as ce \gset
select t.foco(:'e', 0, '00:01', '00:02', 100);
update public.defcon_sales set forma_aberta = true where user_id = :'e';
select t.logar(:'e');
select t.igual('E1 open form', pg_temp.campo(0, 'sem_forma'), 100);
update public.daily_sales set dinheiro_informado = 30 where user_id = :'e';
select t.igual('E2 after informing the cash nothing is open', pg_temp.campo(0, 'sem_forma'), 0);
update public.daily_sales set dinheiro_informado = null, pix_manual = true where user_id = :'e';
select t.igual('E3 the day split by hand has nothing open', pg_temp.campo(0, 'sem_forma'), 0);
update public.daily_sales set pix_manual = false where user_id = :'e';
select t.igual('E4 back to open', pg_temp.campo(0, 'sem_forma'), 100);
insert into public.defcon_ajustes (id, user_id, session_id, block_index, tipo, dinheiro, pix, origem)
select gen_random_uuid(), :'e', id, 0, 'redistribuicao', 40, -40, 'app' from public.challenge_sessions where user_id = :'e';
select t.igual('E5 the block split by hand has nothing open', pg_temp.campo(0, 'sem_forma'), 0);
