-- VANT Financial Core E4 (Rick, 29/11/2026): the cost of goods already produced is preserved.
-- Fictional seller "Lia" (released) and "Bia" (not released) make the same shake: batch of 10,
-- 10 L of milk per batch. Milk R$ 5/L, then a purchase at R$ 9/L.
\set ON_ERROR_STOP on
create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.custos(p text) returns table (cost numeric, ce numeric, estoque numeric)
language sql as $$ select cost, custo_estoque, stock_quantity::numeric from public.products where id = pg_temp.id(p) $$;
create or replace function pg_temp.ultimo_custo(p text) returns numeric language sql as $$
  select unit_cost from public.product_sales_log where product_id = pg_temp.id(p) order by created_at desc, id desc limit 1 $$;

do $$
declare u uuid; p uuid; g uuid;
begin
  foreach u in array array[t.vendedor('Lia Teste'), t.vendedor('Bia Teste')] loop
    insert into f values ((case when not exists (select 1 from f where k = 'lia') then 'lia' else 'bia' end), u);
  end loop;
  insert into public.financeiro_core_contas (user_id) values (pg_temp.id('lia'));
  foreach u in array array[pg_temp.id('lia'), pg_temp.id('bia')] loop
    insert into public.ingredients (user_id, name, unit, stock_quantity, cost_per_unit) values (u, 'Leite', 'L', 200, 5) returning id into g;
    insert into public.products (user_id, name, recipe_mode, batch_yield, cost, sale_price) values (u, 'Cremo', 'batch', 10, 5, 20) returning id into p;
    insert into public.product_recipes (user_id, product_id, ingredient_id, quantity) values (u, p, g, 10);
    insert into f values ((case when u = pg_temp.id('lia') then 'p-lia' else 'p-bia' end), p), ((case when u = pg_temp.id('lia') then 'g-lia' else 'g-bia' end), g);
  end loop;
end $$;

-- 1. production of 100 at the planned cost R$ 5
select t.logar(pg_temp.id('lia'));
select public.producao_registrar('e4-lia-0001', jsonb_build_array(jsonb_build_object('produto', pg_temp.id('p-lia'), 'unidades', 100))) is not null as ok \gset
select t.logar(pg_temp.id('bia'));
select public.producao_registrar('e4-bia-0001', jsonb_build_array(jsonb_build_object('produto', pg_temp.id('p-bia'), 'unidades', 100))) is not null as ok \gset
reset role;
select t.verdade('A1 production of 100 at its real cost (100 L x R$ 5 / 100 units = R$ 5)', (select ce = 5 and estoque = 100 from pg_temp.custos('p-lia')));

-- 2. milk gets more expensive: 100 L at R$ 9 (ingredient average becomes R$ 7)
select t.logar(pg_temp.id('lia'));
insert into public.compras_mercadoria (user_id, item_tipo, ingredient_id, quantidade, total_pago, lancar_custo_dia) values (pg_temp.id('lia'), 'ingrediente', pg_temp.id('g-lia'), 100, 900, false);
select t.logar(pg_temp.id('bia'));
insert into public.compras_mercadoria (user_id, item_tipo, ingredient_id, quantidade, total_pago, lancar_custo_dia) values (pg_temp.id('bia'), 'ingrediente', pg_temp.id('g-bia'), 100, 900, false);
reset role;
select t.igual('B1 the ingredient weighted average is updated (R$ 7/L)', (select cost_per_unit from public.ingredients where id = pg_temp.id('g-lia')), 7);
-- 30/11 (fluxo simplificado, Rick): the planned cost uses the LAST purchase price (R$ 9), not the average
select t.verdade('B2 the planned cost of the NEXT production follows the recipe at the last price (R$ 9)', (select cost = 9 from pg_temp.custos('p-lia')));
select t.verdade('B3 THE FIX: the 100 shakes already made keep R$ 5', (select ce = 5 from pg_temp.custos('p-lia')));

-- 3. a sale freezes the cost of the stock it consumes
insert into public.defcon_sales (user_id, amount, method, product_id, qty) values (pg_temp.id('lia'), 20, 'pix', pg_temp.id('p-lia'), 1), (pg_temp.id('bia'), 20, 'pix', pg_temp.id('p-bia'), 1);
select t.igual('C1 released account: the sale costs R$ 5 (what was produced)', pg_temp.ultimo_custo('p-lia'), 5);
select t.igual('C2 account not released: unchanged behaviour (R$ 7, the new recipe)', pg_temp.ultimo_custo('p-bia'), 7);

-- 4. a new production at R$ 7 enters the average: (99 x 5 + 100 x 7) / 199
select t.logar(pg_temp.id('lia'));
select public.producao_registrar('e4-lia-0002', jsonb_build_array(jsonb_build_object('produto', pg_temp.id('p-lia'), 'unidades', 100))) is not null as ok \gset
reset role;
select t.igual('D1 the finished stock average is weighted: R$ 6,0050', (select round(ce, 4) from pg_temp.custos('p-lia')), round((99 * 5 + 100 * 7) / 199.0, 4));
insert into public.defcon_sales (user_id, amount, method, product_id, qty) values (pg_temp.id('lia'), 20, 'pix', pg_temp.id('p-lia'), 1);
select t.igual('D2 the next sale costs the average', pg_temp.ultimo_custo('p-lia'), round((99 * 5 + 100 * 7) / 199.0, 4));
select t.verdade('D3 the first sale was never recalculated (still R$ 5)',
  (select unit_cost from public.product_sales_log where product_id = pg_temp.id('p-lia') order by created_at, id limit 1) = 5);
select t.igual('D4 the core CMV is the frozen costs: 5 + 6,0050', (public.financeiro_periodo_de(pg_temp.id('lia'), t.dia(0), t.dia(0)) ->> 'cmv')::numeric,
  round(5 + round((99 * 5 + 100 * 7) / 199.0, 4), 2));

-- 5. Rick's mandatory example: resale, 200 units for R$ 200, 100 sold
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (gen_random_uuid(), pg_temp.id('lia'), 'Bala', 0, 3, 0);
insert into f select 'bala', id from public.products where user_id = pg_temp.id('lia') and name = 'Bala';
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia) values (pg_temp.id('lia'), 'produto', pg_temp.id('bala'), 200, 200, true);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.id('lia'), 3, 'dinheiro', pg_temp.id('bala'), 1 from generate_series(1, 100);
select t.igual('E1 example: cost of the 100 sold = R$ 100',
  (select sum(unit_cost * quantity) from public.product_sales_log where product_id = pg_temp.id('bala')), 100);
select t.verdade('E2 example: R$ 100 left in stock (100 units at R$ 1)', (select ce = 1 and estoque = 100 from pg_temp.custos('bala')));
select t.igual('E3 example: the purchases are shown as cash out (R$ 900 of milk + R$ 200 of candy), apart from the CMV',
  (public.financeiro_periodo_de(pg_temp.id('lia'), t.dia(0), t.dia(0)) -> 'compras' ->> 'registradas')::numeric, 1100);
select t.verdade('E4 example: the purchase never enters the day cost of a released account, so it is never taken twice',
  not (select lancar_custo_dia from public.compras_mercadoria where product_id = pg_temp.id('bala')));

-- 6. taking units out (a sale, a deletion) never changes the average
select (select ce from pg_temp.custos('p-lia')) as ce_antes \gset
delete from public.defcon_sales where id = (select id from public.defcon_sales where product_id = pg_temp.id('p-lia') order by created_at desc, id desc limit 1);
select t.igual('F1 deleting a sale returns the unit and keeps the average', (select ce from pg_temp.custos('p-lia')), :ce_antes);
select t.verdade('F2 the app cannot call the cost functions', t.erro('select public.custo_estoque_entrada(''' || pg_temp.id('p-lia') || ''', 0, 1, 1, ''x'')', 'authenticated', pg_temp.id('lia')) like '42501|%');

-- G. real consumption and real yield; correction and undo of a production
insert into public.products (user_id, name, recipe_mode, batch_yield, cost, sale_price) values (pg_temp.id('lia'), 'Cremo Duplo', 'batch', 10, 0, 25);
insert into f select 'duplo', id from public.products where user_id = pg_temp.id('lia') and name = 'Cremo Duplo';
insert into public.product_recipes (user_id, product_id, ingredient_id, quantity) values (pg_temp.id('lia'), pg_temp.id('duplo'), pg_temp.id('g-lia'), 10);
update public.products set cost = 7 where id = pg_temp.id('duplo');  -- planned: 10 L x R$ 7 / 10
select t.logar(pg_temp.id('lia'));
select (public.producao_registrar('e4-lia-0003', jsonb_build_array(jsonb_build_object('produto', pg_temp.id('duplo'), 'unidades', 10)),
  jsonb_build_array(jsonb_build_object('ingrediente', pg_temp.id('g-lia'), 'quantidade', 12)), null, 'derramou leite') ->> 'registro_id') as reg \gset
reset role;
select t.igual('G1 the real consumption counts (12 L, not 10): R$ 8,40 each, not the planned R$ 7', (select ce from pg_temp.custos('duplo')), 8.4);
select t.logar(pg_temp.id('lia'));
select public.producao_corrigir(:'reg'::uuid, 'e4-lia-0004', jsonb_build_array(jsonb_build_object('produto', pg_temp.id('duplo'), 'unidades', 20)),
  jsonb_build_array(jsonb_build_object('ingrediente', pg_temp.id('g-lia'), 'quantidade', 20)), 'rendeu 20, nao 10') is not null as ok \gset
reset role;
select t.igual('G2 a correction takes the previous entry out and puts the new one in (20 units, 20 L x R$ 7 = R$ 7 each)', (select ce from pg_temp.custos('duplo')), 7);
select t.logar(pg_temp.id('lia'));
select public.producao_desfazer(:'reg'::uuid, 'e4-lia-0005', 'producao lancada errada') is not null as ok \gset
reset role;
select t.verdade('G3 undoing with no unit left keeps the average and records that it could not be reverted',
  (select ce = 7 and estoque = 0 from pg_temp.custos('duplo'))
  and exists (select 1 from public.custo_estoque_producao where registro_id = :'reg'::uuid and not revertido));

-- H. deleting a resale purchase takes exactly that entry out
insert into public.compras_mercadoria (id, user_id, item_tipo, product_id, quantidade, total_pago) values (gen_random_uuid(), pg_temp.id('lia'), 'produto', pg_temp.id('bala'), 100, 300);
select t.igual('H1 100 more candies at R$ 3: average (100 x 1 + 100 x 3) / 200 = R$ 2', (select ce from pg_temp.custos('bala')), 2);
delete from public.compras_mercadoria where product_id = pg_temp.id('bala') and total_pago = 300;
select t.verdade('H2 deleting that purchase brings the average back to R$ 1 (100 units)', (select ce = 1 and estoque = 100 from pg_temp.custos('bala')));

-- I. a value without proof is shown as estimated
insert into public.products (user_id, name, cost, sale_price, stock_quantity) values (pg_temp.id('lia'), 'Antigo', 3, 8, 10);
select t.verdade('I1 stock never produced nor bought in the app is valued at its cost but counted as estimated',
  (public.financeiro_periodo_de(pg_temp.id('lia'), t.dia(0), t.dia(0)) ->> 'estoque_estimado')::numeric >= 30);
