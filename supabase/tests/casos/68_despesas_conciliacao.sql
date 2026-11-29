-- VANT Financial Core E5 (Rick, 29/11/2026): a typed expense and the same expense in the bank are
-- one expense. Fictional seller "Rui" (released, bank connected 10 days ago, DEFCON 10:00-18:00)
-- and "Ana" (not released). Each scenario is on its own day.
\set ON_ERROR_STOP on
create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.saida(p_dias int, p_hora text, p_valor numeric, p_cat text, p_esfera text default 'pessoal', p_nome text default 'UBER DO BRASIL')
returns uuid language sql as $$
  insert into public.extrato_lancamentos (user_id, data, hora, descricao, descricao_norm, comerciante, valor, tipo, categoria, esfera, banco, pluggy_tx_id)
  values (pg_temp.id('rui'), t.dia(p_dias), p_hora::time, p_nome, p_nome || ' ' || gen_random_uuid(), p_nome, -p_valor, 'saida', p_cat, p_esfera, 'Nubank', 'tx-' || gen_random_uuid())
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

insert into f values ('rui', t.vendedor('Rui Teste')), ('ana', t.vendedor('Ana Teste'));
insert into public.financeiro_core_contas (user_id) values (pg_temp.id('rui'));
select t.conexao(pg_temp.id('rui'), 'Nubank', t.hora(10, '08:00')) is not null as ok \gset
select t.foco(pg_temp.id('rui'), n, '10:00', '18:00', 100) from generate_series(1, 9) n where n <> 4;

-- 1. Uber only in the bank, during the DEFCON
select pg_temp.saida(9, '14:00', 9, 'transporte_app') is not null as ok \gset
select t.igual('A1 Uber only in the bank = R$ 9', pg_temp.total(9), 9);
select t.verdade('A2 it says where it came from: bank, in the DEFCON hours',
  (select x ->> 'origem' = 'banco' and x ->> 'motivo' = 'no horário do DEFCON' from jsonb_array_elements(pg_temp.dia(9) -> 'itens') x));

-- 2. Uber typed and in the bank (the same ride)
select pg_temp.digitar(8, '14:10', 9);
select pg_temp.saida(8, '14:00', 9, 'transporte_app') as b8 \gset
select t.igual('B1 typed + bank of the same ride = R$ 9 (not 18)', pg_temp.total(8), 9);
select t.verdade('B2 shown as one expense from two sources', (pg_temp.dia(8) ->> 'juntados')::int = 1
  and (select count(*) from jsonb_array_elements(pg_temp.dia(8) -> 'itens')) = 1);
select t.igual('B3 the Financial Core takes it once', (public.financeiro_periodo_de(pg_temp.id('rui'), t.dia(8), t.dia(8)) ->> 'despesas_operacionais')::numeric, 9);
select t.verdade('B4 same group, value and time are NOT proof: it is a possible duplicate the seller confirms',
  (select count(*) = 1 and bool_and(p ->> 'tipo' = 'duplicidade' and p -> 'manual' ->> 'nome' = 'Transporte') from jsonb_array_elements(pg_temp.dia(8) -> 'pendencias') p));

-- 3. Uber only typed (no bank match is never read as cash: it just counts as typed)
select pg_temp.digitar(7, '14:00', 9);
select t.igual('C1 Uber only typed = R$ 9', pg_temp.total(7), 9);
select t.verdade('C2 no payment method is invented', (select not (x ? 'metodo') and x ->> 'origem' = 'manual' from jsonb_array_elements(pg_temp.dia(7) -> 'itens') x));

-- 4. two different rides of the same value
select pg_temp.digitar(6, '11:05', 9); select pg_temp.digitar(6, '16:02', 9);
select pg_temp.saida(6, '11:00', 9, 'transporte_app') is not null as ok \gset
select pg_temp.saida(6, '16:00', 9, 'transporte_app', 'pessoal', 'UBER TRIP') is not null as ok \gset
select t.igual('D1 two rides typed and in the bank = R$ 18', pg_temp.total(6), 18);
select pg_temp.digitar(5, '11:05', 9);
select pg_temp.saida(5, '11:00', 9, 'transporte_app') is not null as ok \gset
select pg_temp.saida(5, '16:00', 9, 'transporte_app', 'pessoal', 'UBER TRIP') is not null as ok \gset
select t.igual('D2 two rides in the bank, only one typed = R$ 18', pg_temp.total(5), 18);
select pg_temp.digitar(3, '08:00', 9);
select pg_temp.saida(3, '17:00', 9, 'transporte_app') is not null as ok \gset
select t.igual('D3 same value but 9 h apart: two expenses (R$ 18), never matched by value alone', pg_temp.total(3), 18);

-- 5. personal expenses
select pg_temp.saida(4, '14:00', 9, 'transporte_app') is not null as ok \gset
select t.verdade('E1 Uber on a day without DEFCON is NOT made personal: it waits for the seller (not counted yet)',
  pg_temp.total(4) = 0 and (pg_temp.dia(4) ->> 'pessoal')::numeric = 0
  and (select bool_and(p ->> 'tipo' = 'natureza') and count(*) = 1 from jsonb_array_elements(pg_temp.dia(4) -> 'pendencias') p));
select pg_temp.saida(6, '22:30', 30, 'restaurante', 'pessoal', 'PIZZARIA') as b_pizza \gset
select t.verdade('E2 dinner after the street hours waits for a yes and is not counted',
  pg_temp.total(6) = 18 and (pg_temp.dia(6) ->> 'a_confirmar')::numeric = 30
  and (select count(*) from jsonb_array_elements(pg_temp.dia(6) -> 'pendencias') p where p ->> 'tipo' = 'natureza') = 1);
select t.logar(pg_temp.id('rui'));
select public.despesa_decidir(:'b_pizza', 'trabalho');
reset role;
select t.igual('E3 marked as work: now counted', pg_temp.total(6), 48);
select t.logar(pg_temp.id('rui'));
select public.despesa_desfazer(:'b_pizza') as ok \gset
select public.despesa_decidir((select id from public.extrato_lancamentos where user_id = pg_temp.id('rui') and data = t.dia(9)), 'pessoal');
reset role;
select t.verdade('E4 undo puts it back to waiting; a ride marked personal leaves the business',
  pg_temp.total(6) = 18 and pg_temp.total(9) = 0 and (pg_temp.dia(9) ->> 'pessoal')::numeric = 9);

select t.logar(pg_temp.id('rui'));
select public.despesa_decidir((select id from public.extrato_lancamentos where user_id = pg_temp.id('rui') and data = t.dia(4)), 'trabalho');
reset role;
select t.igual('E5 the seller says the no-DEFCON Uber was work (buying stock): counted', pg_temp.total(4), 9);

-- 6. the bank arrives late: same result whatever the order; the seller can say they differ
select pg_temp.digitar(2, null, 9);  -- typed on another day: no time
select t.igual('F1 before the bank import: R$ 9 typed', pg_temp.total(2), 9);
select pg_temp.saida(2, '13:00', 9, 'transporte_app') is not null as ok \gset
select t.igual('F2 after a late bank import: still R$ 9', pg_temp.total(2), 9);
select t.logar(pg_temp.id('rui'));
select public.despesa_decidir(:'b8', 'diferentes');
reset role;
select t.igual('F3 "they are different": R$ 18', pg_temp.total(8), 18);
select t.logar(pg_temp.id('rui'));
select public.despesa_desfazer(:'b8') as ok \gset
reset role;
select t.igual('F4 undo: back to R$ 9', pg_temp.total(8), 9);
select t.logar(pg_temp.id('rui'));
select public.despesa_decidir(:'b8', 'mesma', (pg_temp.dia(8) -> 'pendencias' -> 0 -> 'manual' ->> 'ref'));
reset role;
select t.verdade('F5 "Mesmo gasto": R$ 9 and nothing left to answer', pg_temp.total(8) = 9 and (pg_temp.dia(8) ->> 'pendentes')::int = 0);
select t.logar(pg_temp.id('rui'));
select public.despesa_decidir(:'b8', 'pessoal');
reset role;
select t.verdade('F6 marked personal afterwards: it is no longer tied to the typed one (typed R$ 9 stays, bank out)',
  pg_temp.total(8) = 9 and (pg_temp.dia(8) ->> 'pessoal')::numeric = 9
  and (select par is null and manual_ref is null from public.despesa_decisoes where banco_id = :'b8'));
select t.logar(pg_temp.id('rui'));
select public.despesa_desfazer(:'b8', 'natureza') as ok \gset
reset role;
select t.verdade('F7 undo: back to a possible duplicate', (pg_temp.dia(8) ->> 'pendentes')::int = 1
  and not exists (select 1 from public.despesa_decisoes where banco_id = :'b8'));

-- name evidence: the typed "Uber" and the bank UBER, single candidate -> joined for sure
insert into public.personal_expenses (user_id, name, category, amount, type, date, created_at) values (pg_temp.id('rui'), 'Uber', 'Transporte', 7, 'variable', t.dia(3), t.hora(3, '12:00'));
select pg_temp.saida(3, '12:10', 7, 'transporte_app') is not null as ok \gset
select t.verdade('F8 typed "Uber" + bank UBER, only candidate: joined without asking (R$ 18 + R$ 7)',
  pg_temp.total(3) = 25 and (pg_temp.dia(3) ->> 'pendentes')::int = 0);

-- 7. a typed day total with no time against several bank rides
update public.daily_sales set transport_cost = 18 where user_id = pg_temp.id('rui') and date = t.dia(1);
update public.despesa_manuais set criado_em = now() - interval '30 days' where user_id = pg_temp.id('rui') and dia = t.dia(1);  -- history: no time
select pg_temp.saida(1, '11:00', 9, 'transporte_app') is not null as ok \gset
select pg_temp.saida(1, '15:00', 9, 'transporte_app', 'pessoal', 'UBER TRIP') is not null as ok \gset
select t.igual('G1 day total R$ 18 = two bank rides of R$ 9: R$ 18 once', pg_temp.total(1), 18);
update public.daily_sales set transport_cost = 15 where user_id = pg_temp.id('rui') and date = t.dia(1);
select t.verdade('G2 day total R$ 15 vs R$ 18 in the bank: the larger counts and it goes to conferir',
  pg_temp.total(1) = 18 and (pg_temp.dia(1) ->> 'pendentes')::int >= 1);
select t.verdade('G3 lowering the typed total removes the most recent typed amounts (never below the total)',
  (select sum(valor) from public.despesa_manuais where user_id = pg_temp.id('rui') and dia = t.dia(1)) <= 15);
select t.verdade('G4 the Financial Core never shows a profit with pending expenses as measured (no margin)',
  (public.financeiro_periodo_de(pg_temp.id('rui'), t.dia(1), t.dia(1)) -> 'margem') = 'null'::jsonb
  and (public.financeiro_periodo_de(pg_temp.id('rui'), t.dia(1), t.dia(1)) -> 'despesas_pendentes' ->> 'n')::int >= 1);

-- 8. purchases of merchandise: Mercado, typed and bank, once each
insert into public.mercado_compras (user_id, total, criada_em) values (pg_temp.id('rui'), 50, t.hora(0, '09:00'));
select pg_temp.saida(0, '09:05', 50, 'mercado', 'pessoal', 'ATACADAO') is not null as ok \gset
select pg_temp.saida(0, '10:00', 30, 'mercadoria', 'corre', 'DISTRIBUIDORA') is not null as ok \gset
select pg_temp.saida(0, '19:00', 120, 'mercado', 'pessoal', 'SUPERMERCADO') is not null as ok \gset
insert into public.personal_expenses (user_id, name, category, amount, type, date, created_at) values (pg_temp.id('rui'), 'Mercadoria', 'Mercadoria', 20, 'variable', t.dia(0), t.hora(0, '12:00'));
select pg_temp.saida(0, '12:01', 20, 'mercadoria', 'corre', 'EMBALAGENS') is not null as ok \gset
select public.compras_conciliadas_de(pg_temp.id('rui'), t.dia(0), t.dia(0)) as cc \gset
select t.verdade('H1 Mercado + bank and quick cost + bank: each counted once and shown as possible duplicates; a personal grocery run is not counted',
  (:'cc'::jsonb ->> 'total')::numeric = 100 and (:'cc'::jsonb ->> 'pendentes')::int = 2 and (:'cc'::jsonb ->> 'juntadas')::int = 0);
select t.verdade('H2 bank merchandise with nothing registered is professional cash out (R$ 30), never stock: no product changed',
  (:'cc'::jsonb ->> 'banco_sem_registro')::numeric = 30
  and not exists (select 1 from public.products where user_id = pg_temp.id('rui')));
update public.mercado_compras set banco_transacao_id = (select pluggy_tx_id from public.extrato_lancamentos where user_id = pg_temp.id('rui') and comerciante = 'ATACADAO')
 where user_id = pg_temp.id('rui');
select t.verdade('H3 "É essa" in the Mercado joins it for sure (one pending less)',
  (select (c ->> 'juntadas')::int = 1 and (c ->> 'pendentes')::int = 1 and (c ->> 'total')::numeric = 100
     from public.compras_conciliadas_de(pg_temp.id('rui'), t.dia(0), t.dia(0)) c));
select t.logar(pg_temp.id('rui'));
select public.despesas_conciliadas(t.dia(0), t.dia(0)) as card \gset
reset role;
select t.verdade('H4 the Resumo card gets the purchase duplicates with the expense ones',
  (select count(*) = 1 and bool_and(p ->> 'grupo' = 'compra') from jsonb_array_elements(:'card'::jsonb -> 'pendencias') p)
  and not (:'card'::jsonb ? 'itens'));

-- 9. Rick's example: 200 for R$ 200, 100 sold -> CMV 100, stock 100, cash out 200, profit never takes both
insert into public.products (user_id, name, cost, sale_price, stock_quantity) values (pg_temp.id('rui'), 'Bala', 0, 3, 0);
insert into f select 'bala', id from public.products where user_id = pg_temp.id('rui') and name = 'Bala';
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia, data) values (pg_temp.id('rui'), 'produto', pg_temp.id('bala'), 200, 200, true, t.dia(0));
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.id('rui'), 3, 'dinheiro', pg_temp.id('bala'), 1 from generate_series(1, 100);
select public.financeiro_periodo_de(pg_temp.id('rui'), t.dia(0), t.dia(0)) as fp \gset
select t.verdade('I1 CMV R$ 100, R$ 100 left in stock, R$ 200 bought, profit = 300 − 100 (the purchase is not taken again)',
  (:'fp'::jsonb ->> 'cmv')::numeric = 100 and (:'fp'::jsonb ->> 'lucro_operacional')::numeric = 200
  and (:'fp'::jsonb -> 'compras' ->> 'total')::numeric = 300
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
  (select bool_and(valor < 0) and count(*) filter (where esfera = 'pessoal' and categoria = 'transporte_app') >= 9
     from public.extrato_lancamentos where user_id = pg_temp.id('rui')));
