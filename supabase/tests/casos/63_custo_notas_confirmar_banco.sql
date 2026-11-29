-- Custo pelas notas (Rick, 28/11): the bank match is confirmed by the vendor, never by value alone.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('cn-' || p)::uuid $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['v','outra']) x on conflict do nothing;
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p'), pg_temp.u('v'), 'Cremo', 0, 20, 0);
-- the bank: two outflows of R$ 50 on the receipt day (pharmacy and wholesaler), one of R$ 50 three
-- days later, four of R$ 80, an inflow of R$ 50, and another account's R$ 50
insert into public.extrato_lancamentos (id, user_id, data, descricao, descricao_norm, valor, tipo, categoria, esfera) values
  (pg_temp.u('farmacia'), pg_temp.u('v'), t.dia(5), 'FARMACIA', 'farmacia', 50, 'saida', 'farmacia', 'pessoal'),
  (pg_temp.u('atacado'),  pg_temp.u('v'), t.dia(5), 'ATACADAO', 'atacadao', 50, 'saida', 'compras_debito', 'pessoal'),
  (pg_temp.u('tarde'),    pg_temp.u('v'), t.dia(2), 'LOJA', 'loja', 50, 'saida', 'compras_debito', 'pessoal'),
  (pg_temp.u('entrada'),  pg_temp.u('v'), t.dia(5), 'PIX', 'pix', 50, 'entrada', 'pix_recebido', 'corre'),
  (pg_temp.u('alheia'),   pg_temp.u('outra'), t.dia(5), 'ATACADAO', 'atacadao', 50, 'saida', 'compras_debito', 'pessoal');
insert into public.extrato_lancamentos (user_id, data, descricao, descricao_norm, valor, tipo, categoria, esfera)
select pg_temp.u('v'), t.dia(4), 'MERCADO ' || i, 'mercado ' || i, 80, 'saida', 'compras_debito', 'pessoal' from generate_series(1, 4) i;

select t.logar(pg_temp.u('v'));
select public.custo_notas_salvar(pg_temp.u('p'), null, 100, jsonb_build_array(
  jsonb_build_object('loja', 'Atacadão', 'data', t.dia(5), 'partes', jsonb_build_array(jsonb_build_object('valor', 50, 'tipo', 'cartao'))),
  jsonb_build_object('loja', 'Feira', 'data', t.dia(5), 'partes', jsonb_build_array(jsonb_build_object('valor', 30, 'tipo', 'dinheiro'))),
  jsonb_build_object('loja', 'Mercado', 'data', t.dia(5), 'partes', jsonb_build_array(jsonb_build_object('valor', 80, 'tipo', 'pix')))
)) as r \gset
reset role;
select t.igual('A1 saving the receipts changes NO bank entry', (select count(*) from public.extrato_lancamentos where categoria = 'mercadoria')::numeric, 0);
select t.verdade('A2 the purchases are still recorded (3 parts) and "conciliados" is 0 for old apps',
  (:'r'::jsonb ->> 'compras')::int = 3 and (:'r'::jsonb ->> 'conciliados')::int = 0
  and (select count(*) from public.compras_mercadoria where user_id = pg_temp.u('v')) = 3);
select t.igual('A3 a part paid in cash asks nothing; the card and the Pix parts are to confirm', jsonb_array_length(:'r'::jsonb -> 'conferir')::numeric, 2);
select t.verdade('A4 two outflows of the same value on the day: both are offered, the vendor chooses',
  (select jsonb_agg(c ->> 'id' order by c ->> 'id') from jsonb_array_elements((:'r'::jsonb -> 'conferir' -> 0) -> 'candidatos') c)
  = (select jsonb_agg(x order by x) from unnest(array[pg_temp.u('farmacia')::text, pg_temp.u('atacado')::text]) x));
select t.verdade('A5 never an inflow, an outflow 3 days later, or another account''s entry',
  not exists (select 1 from jsonb_array_elements(:'r'::jsonb -> 'conferir') n, jsonb_array_elements(n -> 'candidatos') c
              where c ->> 'id' in (pg_temp.u('entrada')::text, pg_temp.u('tarde')::text, pg_temp.u('alheia')::text)));
select t.igual('A6 at most 3 candidates per part', jsonb_array_length((:'r'::jsonb -> 'conferir' -> 1) -> 'candidatos')::numeric, 3);

select t.logar(pg_temp.u('v'));
select t.verdade('B1 "É essa": the chosen outflow becomes merchandise, work, fixed by the vendor',
  public.custo_notas_confirmar(pg_temp.u('atacado')));
reset role;
select t.verdade('B2 only the chosen one changed (the pharmacy stays personal)',
  (select categoria = 'mercadoria' and esfera = 'corre' and categoria_fixa and confianca = 'usuario' from public.extrato_lancamentos where id = pg_temp.u('atacado'))
  and (select categoria = 'farmacia' and esfera = 'pessoal' from public.extrato_lancamentos where id = pg_temp.u('farmacia')));
select t.logar(pg_temp.u('v'));
select t.verdade('B3 confirming twice changes nothing more', not public.custo_notas_confirmar(pg_temp.u('atacado')));
select t.verdade('B4 an inflow can never be confirmed as merchandise', not public.custo_notas_confirmar(pg_temp.u('entrada')));
select t.verdade('B5 another account''s entry can never be confirmed', not public.custo_notas_confirmar(pg_temp.u('alheia')));
reset role;
select t.verdade('B6 the other account''s entry is untouched', (select categoria from public.extrato_lancamentos where id = pg_temp.u('alheia')) = 'compras_debito');
select t.verdade('C1 not callable without login', t.erro('select public.custo_notas_confirmar(''' || pg_temp.u('farmacia') || ''')', 'anon', null) like '42501|%');
