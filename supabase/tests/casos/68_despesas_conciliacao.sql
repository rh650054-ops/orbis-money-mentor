-- VANT Financial Core E5, simplified (Rick, 29/11/2026 16:18): the Raio-X classification decides,
-- a typed expense and the same expense in the bank are joined by themselves, and only a real doubt
-- is asked. Fictional seller "Rui" (released, bank connected 10 days ago, DEFCON 10:00-18:00) and
-- "Ana" (not released). Each scenario is on its own day.
\set ON_ERROR_STOP on
create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.saida(p_dias int, p_hora text, p_valor numeric, p_cat text, p_esfera text default 'pessoal', p_nome text default 'UBER DO BRASIL', p_banco text default 'Nubank')
returns uuid language sql as $$
  insert into public.extrato_lancamentos (user_id, data, hora, descricao, descricao_norm, comerciante, valor, tipo, categoria, esfera, banco, pluggy_tx_id)
  values (pg_temp.id('rui'), t.dia(p_dias), p_hora::time, p_nome, p_nome || ' ' || gen_random_uuid(), p_nome, -p_valor, 'saida', p_cat, p_esfera, p_banco, 'tx-' || gen_random_uuid())
  returning id $$;
-- typed at the close, at the given time of that day
create or replace function pg_temp.digitar(p_dias int, p_hora text, p_valor numeric, p_col text default 'transport_cost') returns void language plpgsql as $$
begin
  execute format('update public.daily_sales set %I = coalesce(%I, 0) + $1 where user_id = $2 and date = $3', p_col, p_col)
    using p_valor, pg_temp.id('rui'), t.dia(p_dias);
  if p_hora is not null then
    update public.despesa_manuais set criado_em = t.hora(p_dias, p_hora)
     where id = (select id from public.despesa_manuais where user_id = pg_temp.id('rui') order by criado_em desc, id desc limit 1);
  end if;
end $$;
create or replace function pg_temp.dia(p_dias int) returns jsonb language sql as $$
  select public.despesas_conciliadas_de(pg_temp.id('rui'), t.dia(p_dias), t.dia(p_dias)) $$;
create or replace function pg_temp.total(p_dias int) returns numeric language sql as $$ select (pg_temp.dia(p_dias) ->> 'total')::numeric $$;
create or replace function pg_temp.pend(p_dias int) returns int language sql as $$ select (pg_temp.dia(p_dias) ->> 'pendentes')::int $$;

insert into f values ('rui', t.vendedor('Rui Teste')), ('ana', t.vendedor('Ana Teste'));
insert into public.financeiro_core_contas (user_id) values (pg_temp.id('rui'));
select t.conexao(pg_temp.id('rui'), 'Nubank', t.hora(10, '08:00')) is not null as ok \gset
select t.foco(pg_temp.id('rui'), n, '10:00', '18:00', 100) from generate_series(1, 9) n where n <> 4;

-- 1. Uber only in the bank: the Raio-X decides
select pg_temp.saida(9, '14:00', 9, 'transporte_app', 'corre') is not null as ok \gset
select pg_temp.saida(9, '15:00', 7, 'transporte_app', 'pessoal', 'UBER TRIP') is not null as ok \gset
select t.verdade('A1 Uber only in the bank, Raio-X "corre" = R$ 9; the one Raio-X calls personal is not counted and nothing is asked',
  pg_temp.total(9) = 9 and (pg_temp.dia(9) ->> 'pessoal')::numeric = 7 and pg_temp.pend(9) = 0);
select t.verdade('A2 it says where it came from',
  (select bool_or(x ->> 'motivo' = 'Raio-X: do corre') and bool_or(x ->> 'motivo' = 'Raio-X: pessoal') from jsonb_array_elements(pg_temp.dia(9) -> 'itens') x));

-- 2. Uber typed and in the bank (the same ride): joined by itself
select pg_temp.digitar(8, '14:10', 9);
select pg_temp.saida(8, '14:00', 9, 'transporte_app') as b8 \gset
select t.verdade('B1 typed + bank of the same ride = R$ 9 (not 18), joined without asking',
  pg_temp.total(8) = 9 and (pg_temp.dia(8) ->> 'juntados')::int = 1 and pg_temp.pend(8) = 0);
select t.igual('B2 the Financial Core takes it once', (public.financeiro_periodo_de(pg_temp.id('rui'), t.dia(8), t.dia(8)) ->> 'despesas_operacionais')::numeric, 9);

-- 3. Uber only typed (no bank match is never read as cash: it just counts as typed)
select pg_temp.digitar(7, '14:00', 9);
select t.verdade('C1 Uber only typed = R$ 9, no payment method invented',
  pg_temp.total(7) = 9 and (select not (x ? 'metodo') and x ->> 'origem' = 'manual' from jsonb_array_elements(pg_temp.dia(7) -> 'itens') x));

-- 4. two different rides of the same value
select pg_temp.digitar(6, '11:05', 9); select pg_temp.digitar(6, '16:02', 9);
select pg_temp.saida(6, '11:00', 9, 'transporte_app') is not null as ok \gset
select pg_temp.saida(6, '16:00', 9, 'transporte_app', 'pessoal', 'UBER TRIP') is not null as ok \gset
select t.verdade('D1 two rides typed and in the bank = R$ 18, nothing asked', pg_temp.total(6) = 18 and pg_temp.pend(6) = 0);
select pg_temp.digitar(5, '11:05', 9);
select pg_temp.saida(5, '11:00', 9, 'transporte_app', 'corre') is not null as ok \gset
select pg_temp.saida(5, '16:00', 9, 'transporte_app', 'corre', 'UBER TRIP') is not null as ok \gset
select t.igual('D2 two business rides in the bank, only one typed = R$ 18', pg_temp.total(5), 18);
select pg_temp.digitar(3, '08:00', 9);
select pg_temp.saida(3, '17:00', 9, 'transporte_app', 'corre') is not null as ok \gset
select t.igual('D3 same value but 9 h apart: two expenses (R$ 18), never joined by value alone', pg_temp.total(3), 18);

-- 4b. Rick (16:55): the automatic join never eliminates two different expenses of the same value
select pg_temp.digitar(3, '10:00', 12);
select pg_temp.saida(3, '12:30', 12, 'onibus', 'corre', 'VIACAO X') is not null as ok \gset
select t.igual('D4 typed R$ 12 at 10:00 (cash) + bank bus R$ 12 at 12:30: two expenses (R$ 18 + R$ 24 that day)', pg_temp.total(3), 42);
select t.verdade('D5 the categories are the Raio-X ones (a typed one joined to a bank ride takes the bank category)',
  (select bool_or(c ->> 'rotulo' = 'Transporte por app') and bool_or(c ->> 'rotulo' = 'Ônibus / passagem') and bool_or(c ->> 'rotulo' = 'Transporte anotado')
     from jsonb_array_elements(pg_temp.dia(3) -> 'por_categoria') c)
  and (select sum((c ->> 'valor')::numeric) from jsonb_array_elements(pg_temp.dia(3) -> 'por_categoria') c) = pg_temp.total(3));

-- 5. personal expenses
select pg_temp.saida(4, '14:00', 30, 'restaurante', 'pessoal', 'PIZZARIA') as b_pizza \gset
select t.verdade('E1 a dinner the Raio-X calls personal is not a business expense and nothing is asked',
  pg_temp.total(4) = 0 and pg_temp.pend(4) = 0 and jsonb_array_length(pg_temp.dia(4) -> 'pendencias') = 0);
select t.logar(pg_temp.id('rui'));
select public.despesa_decidir(:'b_pizza', 'trabalho');
reset role;
select t.igual('E2 the seller can still say it was work: counted', pg_temp.total(4), 30);
select t.logar(pg_temp.id('rui'));
select public.despesa_desfazer(:'b_pizza') as ok \gset
reset role;
select t.igual('E3 undo: back to personal', pg_temp.total(4), 0);

-- 6. the bank arrives late: same result whatever the order
select pg_temp.digitar(2, null, 9);  -- typed on another day: no time
select t.igual('F1 before the bank import: R$ 9 typed', pg_temp.total(2), 9);
select pg_temp.saida(2, '13:00', 9, 'transporte_app') is not null as ok \gset
select t.verdade('F2 after a late bank import: still R$ 9, nothing asked', pg_temp.total(2) = 9 and pg_temp.pend(2) = 0);
select t.logar(pg_temp.id('rui'));
select public.despesa_decidir(:'b8', 'diferentes');
reset role;
select t.igual('F3 "they are different" on a personal bank ride: the typed R$ 9 stays, the bank one is personal', pg_temp.total(8), 9);
select t.logar(pg_temp.id('rui'));
select public.despesa_desfazer(:'b8') as ok \gset
reset role;
select t.verdade('F4 undo: joined again', pg_temp.total(8) = 9 and (pg_temp.dia(8) ->> 'juntados')::int = 1);

-- 7. the only real doubt: a typed day total that does not match the business entries of the bank
update public.daily_sales set transport_cost = 18 where user_id = pg_temp.id('rui') and date = t.dia(1);
update public.despesa_manuais set criado_em = now() - interval '30 days' where user_id = pg_temp.id('rui') and dia = t.dia(1);  -- history: no time
select pg_temp.saida(1, '11:00', 9, 'onibus', 'corre', 'VIACAO') is not null as ok \gset
select pg_temp.saida(1, '15:00', 9, 'onibus', 'corre', 'VIACAO 2') is not null as ok \gset
select t.verdade('G1 day total R$ 18 = two business bus fares of R$ 9: R$ 18 once, nothing asked', pg_temp.total(1) = 18 and pg_temp.pend(1) = 0);
update public.daily_sales set transport_cost = 15 where user_id = pg_temp.id('rui') and date = t.dia(1);
select t.verdade('G2 day total R$ 15 vs R$ 18 in the bank: the larger counts and that one doubt is asked',
  pg_temp.total(1) = 18 and pg_temp.pend(1) >= 1);
select t.verdade('G3 lowering the typed total removes the most recent typed amounts (never below the total)',
  (select sum(valor) from public.despesa_manuais where user_id = pg_temp.id('rui') and dia = t.dia(1)) <= 15);
select t.verdade('G4 while that doubt is open the profit is never shown as measured',
  (public.financeiro_periodo_de(pg_temp.id('rui'), t.dia(1), t.dia(1)) -> 'margem') = 'null'::jsonb);

-- 8. purchases of merchandise: Mercado, typed and bank, once each; a personal-use account still pays business
update public.bank_connections set papel = 'pessoal' where id = t.conexao(pg_temp.id('rui'), 'Santander', t.hora(10, '08:00'));
insert into public.mercado_compras (user_id, total, criada_em) values (pg_temp.id('rui'), 50, t.hora(0, '09:00'));
select pg_temp.saida(0, '09:05', 50, 'mercado', 'pessoal', 'ATACADAO') is not null as ok \gset
select pg_temp.saida(0, '10:00', 30, 'mercadoria', 'corre', 'DISTRIBUIDORA') is not null as ok \gset
select pg_temp.saida(0, '19:00', 120, 'mercado', 'pessoal', 'SUPERMERCADO') is not null as ok \gset
select pg_temp.saida(0, '11:00', 40, 'mercadoria', 'corre', 'EMBALAGENS STA', 'Santander') is not null as ok \gset
select pg_temp.saida(0, '20:00', 80, 'mercado', 'pessoal', 'PADARIA', 'Santander') is not null as ok \gset
insert into public.personal_expenses (user_id, name, category, amount, type, date, created_at) values (pg_temp.id('rui'), 'Mercadoria', 'Mercadoria', 20, 'variable', t.dia(0), t.hora(0, '12:00'));
select pg_temp.saida(0, '12:01', 20, 'mercadoria', 'corre', 'EMBALAGENS') is not null as ok \gset
select public.compras_conciliadas_de(pg_temp.id('rui'), t.dia(0), t.dia(0)) as cc \gset
select t.verdade('H1 Mercado + bank and quick cost + bank joined by themselves (once each); a personal grocery run is not counted',
  (:'cc'::jsonb ->> 'juntadas')::int = 2 and (:'cc'::jsonb ->> 'pendentes')::int = 0);
select t.verdade('H2 merchandise the Raio-X marks as business counts even paid from the personal-use account (R$ 30 + R$ 40); the personal bakery there does not',
  (:'cc'::jsonb ->> 'banco_sem_registro')::numeric = 70 and (:'cc'::jsonb ->> 'total')::numeric = 140);
select t.verdade('H3 bank merchandise never touches the stock', not exists (select 1 from public.products where user_id = pg_temp.id('rui')));

-- 9. Rick's example: 200 for R$ 200, 100 sold -> CMV 100, stock 100, cash out 200, profit never takes both
insert into public.products (user_id, name, cost, sale_price, stock_quantity) values (pg_temp.id('rui'), 'Bala', 0, 3, 0);
insert into f select 'bala', id from public.products where user_id = pg_temp.id('rui') and name = 'Bala';
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia, data) values (pg_temp.id('rui'), 'produto', pg_temp.id('bala'), 200, 200, true, t.dia(0));
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.id('rui'), 3, 'dinheiro', pg_temp.id('bala'), 1 from generate_series(1, 100);
select public.financeiro_periodo_de(pg_temp.id('rui'), t.dia(0), t.dia(0)) as fp \gset
select t.verdade('I1 CMV R$ 100, R$ 100 left in stock, purchases counted as cash (R$ 340), profit = 300 − 100 (the purchase is not taken again)',
  (:'fp'::jsonb ->> 'cmv')::numeric = 100 and (:'fp'::jsonb ->> 'lucro_operacional')::numeric = 200
  and (:'fp'::jsonb -> 'compras' ->> 'total')::numeric = 340
  and (select custo_estoque * stock_quantity from public.products where id = pg_temp.id('bala')) = 100);

-- 10. isolation and safety
select t.logar(pg_temp.id('ana'));
select public.despesas_conciliadas(current_date - 30, current_date) is null as ana_nada \gset
reset role;
select t.verdade('J1 an account not released gets nothing', :'ana_nada');
insert into public.daily_sales (user_id, date, transport_cost) values (pg_temp.id('ana'), t.dia(1), 9);
select t.verdade('J2 typing in an account not released writes no row', (select count(*) from public.despesa_manuais where user_id = pg_temp.id('ana')) = 0);
select t.verdade('J3 the app cannot call the internal reconciliation',
  t.erro('select public.despesas_conciliadas_de(''' || pg_temp.id('rui') || ''', current_date, current_date)', 'authenticated', pg_temp.id('rui')) like '42501|%');
insert into public.financeiro_core_contas (user_id) values (pg_temp.id('ana'));
select t.verdade('J4 nobody decides about another account''s bank entry',
  t.erro('select public.despesa_decidir(''' || :'b8' || ''', ''trabalho'')', 'authenticated', pg_temp.id('ana')) like '42501|%');
delete from public.financeiro_core_contas where user_id = pg_temp.id('ana');
select t.verdade('J5 the originals are untouched (bank entries keep sign, category and sphere)',
  (select bool_and(valor < 0) and count(*) filter (where esfera = 'pessoal' and categoria = 'transporte_app') >= 4
     from public.extrato_lancamentos where user_id = pg_temp.id('rui')));
