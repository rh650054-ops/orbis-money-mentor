-- FAT-01 (04/12/2026, Rick): a bank payment of an older sale is linked ONLY when exactly one
-- association is possible. Fictional data. Sales written down as "vai pagar no Pix" (defcon_clients).
\set ON_ERROR_STOP on
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
create or replace function pg_temp.fiado(p_user uuid, p_dias int, p_valor numeric, p_nome text) returns uuid language sql as $$
  insert into public.defcon_clients (user_id, date, amount, method, customer_name, created_at)
  values (p_user, t.dia(p_dias), p_valor, 'pix', p_nome, now() - make_interval(days => p_dias)) returning id $$;
create or replace function pg_temp.lig(p_user uuid) returns table(transaction_id text, dia_venda date, valor numeric, cliente_id uuid) language sql as $$
  select v.transaction_id, v.dia_venda, v.valor, v.cliente_id from public.banco_recebimentos_vinculados(p_user, t.dia(10), t.dia(0)) v $$;

begin;
-- H1 similar names: "Ana Paula" owes 50, "Ana Paula Souza" owes 80
select t.vendedor('H1a') as h1a \gset
select t.conexao(:'h1a', 'Nubank', t.hora(20, '09:00')) as c1a \gset
select pg_temp.fiado(:'h1a', 3, 50, 'Ana Paula'), pg_temp.fiado(:'h1a', 3, 80, 'Ana Paula Souza');
select t.pix(:'c1a', t.hora(1, '10:00'), 30, 'ANA PAULA SOUZA');         -- fits both, exact for none
select t.vendedor('H1b') as h1b \gset
select t.conexao(:'h1b', 'Nubank', t.hora(20, '09:00')) as c1b \gset
select pg_temp.fiado(:'h1b', 3, 50, 'Ana Paula');
select pg_temp.fiado(:'h1b', 3, 80, 'Ana Paula Souza') as souza \gset
select t.pix(:'c1b', t.hora(1, '10:00'), 80, 'ANA PAULA SOUZA');         -- only the 80 holds it

-- H2 homonyms: two different "Maria Santos" owe 40 and 60
select t.vendedor('H2a') as h2a \gset
select t.conexao(:'h2a', 'Nubank', t.hora(20, '09:00')) as c2a \gset
select pg_temp.fiado(:'h2a', 4, 40, 'Maria Santos'), pg_temp.fiado(:'h2a', 3, 60, 'Maria Santos');
select t.pix(:'c2a', t.hora(1, '10:00'), 25, 'MARIA SANTOS');            -- fits both: not linked
select t.vendedor('H2b') as h2b \gset
select t.conexao(:'h2b', 'Nubank', t.hora(20, '09:00')) as c2b \gset
select pg_temp.fiado(:'h2b', 4, 40, 'Maria Santos') as m40 \gset
select pg_temp.fiado(:'h2b', 3, 60, 'Maria Santos') as m60 \gset
select t.pix(:'c2b', t.hora(1, '10:00'), 40, 'MARIA SANTOS');            -- both hold it, exactly one owes exactly 40

-- H3 one customer, several pending sales
select t.vendedor('H3a') as h3a \gset
select t.conexao(:'h3a', 'Nubank', t.hora(20, '09:00')) as c3a \gset
select pg_temp.fiado(:'h3a', 5, 30, 'Carlos Lima'), pg_temp.fiado(:'h3a', 3, 30, 'Carlos Lima');
select t.pix(:'c3a', t.hora(1, '10:00'), 30, 'CARLOS LIMA');             -- which of the two? not linked
-- H5 one transfer paying several sales of the same customer: exactly the total
select t.vendedor('H5a') as h5a \gset
select t.conexao(:'h5a', 'Nubank', t.hora(20, '09:00')) as c5a \gset
select pg_temp.fiado(:'h5a', 5, 30, 'Carlos Lima') as cl5 \gset
select pg_temp.fiado(:'h5a', 3, 25, 'Carlos Lima') as cl3 \gset
select t.pix(:'c5a', t.hora(1, '10:00'), 55, 'CARLOS LIMA');
-- H5b the total of two DIFFERENT customers is not evidence
select t.vendedor('H5b') as h5b \gset
select t.conexao(:'h5b', 'Nubank', t.hora(20, '09:00')) as c5b \gset
select pg_temp.fiado(:'h5b', 5, 20, 'Fabio Alves'), pg_temp.fiado(:'h5b', 3, 30, 'Fabio Alves Neto');
select t.pix(:'c5b', t.hora(1, '10:00'), 50, 'FABIO ALVES NETO');

-- H4 partial receipts: owes 100; pays 40, then 70 (does not fit the 60 left), then 60
select t.vendedor('H4') as h4 \gset
select t.conexao(:'h4', 'Nubank', t.hora(20, '09:00')) as c4 \gset
select pg_temp.fiado(:'h4', 4, 100, 'Bruna Reis') as bruna \gset
select t.pix(:'c4', t.hora(2, '10:00'), 40, 'BRUNA REIS');
select t.pix(:'c4', t.hora(1, '10:00'), 70, 'BRUNA REIS');
select t.pix(:'c4', t.hora(1, '11:00'), 60, 'BRUNA REIS');

-- H6 the same bank transaction sent again (read through a second connection): linked once
select t.vendedor('H6') as h6 \gset
select t.conexao(:'h6', 'Nubank', t.hora(20, '09:00')) as c6 \gset
select t.conexao(:'h6', 'Nubank PJ', t.hora(20, '09:00')) as c6b \gset
select pg_temp.fiado(:'h6', 3, 100, 'Pedro Gomes');
select t.pix(:'c6', t.hora(1, '10:00'), 50, 'PEDRO GOMES');
select t.pix(:'c6b', t.hora(1, '10:00'), 50, 'PEDRO GOMES');

-- H7 before the rule date: never linked (history preserved)
select t.vendedor('H7') as h7 \gset
select t.conexao(:'h7', 'Nubank', t.hora(60, '09:00')) as c7 \gset
select pg_temp.fiado(:'h7', 35, 40, 'Lia Moura');
select t.pix(:'c7', t.hora(33, '10:00'), 40, 'LIA MOURA');
commit;

select t.igual('H1 similar names, fits both: not linked', (select count(*) from pg_temp.lig(:'h1a')), 0);
select t.verdade('H1 similar names, only one holds it: linked to "Ana Paula Souza"', (select array_agg(cliente_id) from pg_temp.lig(:'h1b')) = array[:'souza'::uuid]);
select t.igual('H2 homonyms, fits both: not linked', (select count(*) from pg_temp.lig(:'h2a')), 0);
select t.verdade('H2 homonyms, one owes exactly the amount: linked to it', (select array_agg(cliente_id) from pg_temp.lig(:'h2b')) = array[:'m40'::uuid]);
select t.igual('H3 one customer, two equal pending sales: not linked', (select count(*) from pg_temp.lig(:'h3a')), 0);
select t.igual('H5 one transfer paying two sales: split in two', (select count(*) from pg_temp.lig(:'h5a')), 2);
select t.igual('H5 the oldest sale gets its 30', (select valor from pg_temp.lig(:'h5a') where cliente_id = :'cl5'), 30);
select t.igual('H5 the newer sale gets its 25', (select valor from pg_temp.lig(:'h5a') where cliente_id = :'cl3'), 25);
select t.igual('H5 the two parts are the one transfer', (select count(distinct transaction_id) from pg_temp.lig(:'h5a')), 1);
select t.igual('H5b total of two different customers: not linked', (select count(*) from pg_temp.lig(:'h5b')), 0);
select t.igual('H4 partial: two payments linked (40 and 60)', (select count(*) from pg_temp.lig(:'h4')), 2);
select t.igual('H4 partial: never more than the 100 owed', (select sum(valor) from pg_temp.lig(:'h4')), 100);
select t.verdade('H4 the 70 that did not fit stays unlinked', not exists (select 1 from pg_temp.lig(:'h4') where valor = 70));
select t.igual('H6 resent transaction: linked once', (select count(*) from pg_temp.lig(:'h6')), 1);
select t.igual('H6 resent transaction: the debt is lowered once', (select sum(valor) from pg_temp.lig(:'h6')), 50);
select t.igual('H7 before the rule date: not linked', (select count(*) from public.banco_recebimentos_vinculados(:'h7', t.dia(40), t.dia(0))), 0);
-- no sale ever receives more than it owed, in any scenario
select t.verdade('no debt settled twice: no sale receives more than it owed',
  not exists (select 1 from (select v.cliente_id, sum(v.valor) s from (
      select * from pg_temp.lig(:'h1b') union all select * from pg_temp.lig(:'h2b') union all select * from pg_temp.lig(:'h5a')
      union all select * from pg_temp.lig(:'h4') union all select * from pg_temp.lig(:'h6')) v group by v.cliente_id) x
    join public.defcon_clients dc on dc.id = x.cliente_id where x.s > dc.amount + 0.005));
