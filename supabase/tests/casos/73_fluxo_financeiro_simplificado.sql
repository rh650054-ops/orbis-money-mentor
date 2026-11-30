-- Simplified financial flow (Rick, 30/11/2026). Fictional sellers, all released except "bia":
--   ana  recipe + Mercado + Carga do dia; sales by product AND by value only (mixed)
--   bia  the same recipe and purchase, NOT released: old behaviour unchanged
--   caio no products, sells by value only; informs the cost of what he sold
--   duda no products, sells by value only; only buys merchandise (estimate of the period)
--   eva  sells by product and by value; buys merchandise too (must not be counted twice)
-- Rick's example: condensed milk R$ 4,00 -> R$ 4,70 (1 box makes 5 shakes), shake R$ 5,40 -> R$ 5,54,
-- 40 sold at R$ 20: revenue 800, CMV 221,60, gross profit 578,40.
\set ON_ERROR_STOP on
create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.per(p text) returns jsonb language sql as $$
  select public.financeiro_periodo_de(pg_temp.id(p), t.dia(0), t.dia(0)) $$;
create or replace function pg_temp.vender(p text, n int, valor numeric, produto text) returns void language sql as $$
  insert into public.defcon_sales (user_id, amount, method, product_id, qty)
  select pg_temp.id(p), valor, 'pix', case when produto is null then null else pg_temp.id(produto) end, 1 from generate_series(1, n) $$;

do $$
declare u uuid; g uuid; b uuid; p uuid; nome text;
begin
  foreach nome in array array['ana', 'bia', 'caio', 'duda', 'eva'] loop
    insert into f values (nome, t.vendedor(initcap(nome) || ' Teste'));
  end loop;
  insert into public.financeiro_core_contas (user_id) select f.id from f where f.k <> 'bia';
  foreach nome in array array['ana', 'bia', 'eva'] loop
    u := pg_temp.id(nome);
    insert into public.ingredients (user_id, name, unit, stock_quantity, cost_per_unit) values (u, 'Leite condensado', 'un', 4, 4) returning id into g;
    insert into public.ingredients (user_id, name, unit, stock_quantity, cost_per_unit) values (u, 'Base', 'un', 100, 4.60) returning id into b;
    insert into public.products (user_id, name, recipe_mode, cost, sale_price, custo_origem) values (u, 'Batida', 'per_unit', 5.40, 20, 'receita') returning id into p;
    insert into public.product_recipes (user_id, product_id, ingredient_id, quantity) values (u, p, g, 0.2), (u, p, b, 1);
    insert into f values ('g-' || nome, g), ('p-' || nome, p);
  end loop;
end $$;

-- 1. Mercado: one box at R$ 4,70
select t.logar(pg_temp.id('ana'));
select now() as antes \gset
insert into public.compras_mercadoria (user_id, item_tipo, ingredient_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.id('ana'), 'ingrediente', pg_temp.id('g-ana'), 1, 4.70, false);
select t.logar(pg_temp.id('bia'));
insert into public.compras_mercadoria (user_id, item_tipo, ingredient_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.id('bia'), 'ingrediente', pg_temp.id('g-bia'), 1, 4.70, false);
select t.igual('A1 the ingredient average is unchanged (4 x 4,00 + 4,70) / 5 = 4,14', (select cost_per_unit from public.ingredients where id = pg_temp.id('g-ana')), 4.14);
select t.igual('A2 the last price is kept apart: 4,70', (select ultimo_preco from public.ingredients where id = pg_temp.id('g-ana')), 4.70);
select t.igual('A3 the recipe uses the last price: shake R$ 5,40 -> R$ 5,54', (select cost from public.products where id = pg_temp.id('p-ana')), 5.54);
select t.verdade('A4 the planned cost says where it came from: receita', (select custo_origem = 'receita' from public.products where id = pg_temp.id('p-ana')));
select t.igual('A5 account not released: unchanged (the average, R$ 5,43)', (select cost from public.products where id = pg_temp.id('p-bia')), 5.43);

select t.logar(pg_temp.id('ana'));
create temp table imp as select public.compra_impacto(:'antes'::timestamptz) as j;
select t.igual('A6 Mercado card: price before 4,00', (select (j -> 0 ->> 'preco_anterior')::numeric from imp), 4);
select t.igual('A7 Mercado card: new price 4,70', (select (j -> 0 ->> 'preco_novo')::numeric from imp), 4.70);
select t.igual('A8 Mercado card: +17,5%', (select (j -> 0 ->> 'variacao')::numeric from imp), 17.5);
select t.igual('A9 Mercado card: unit cost 5,40 -> 5,54', (select (j -> 0 -> 'produtos' -> 0 ->> 'custo_depois')::numeric - (j -> 0 -> 'produtos' -> 0 ->> 'custo_antes')::numeric from imp), 0.14);
select t.verdade('A10 Mercado card: margin 73,0% -> 72,3%',
  (select (j -> 0 -> 'produtos' -> 0 ->> 'margem_antes')::numeric = 73.0 and (j -> 0 -> 'produtos' -> 0 ->> 'margem_depois')::numeric = 72.3 from imp));
select t.logar(pg_temp.id('bia'));
select t.verdade('A11 account not released: no card (null)', public.compra_impacto(:'antes'::timestamptz) is null);

-- 2. the day: Carga of 40, 18 sold choosing the product, 22 sold by value only
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial, qty_sold)
values (pg_temp.id('ana'), t.dia(0), pg_temp.id('p-ana'), 'Batida', 40, 0);
select pg_temp.vender('ana', 18, 20, 'p-ana');
select pg_temp.vender('ana', 22, 20, null);
select t.igual('B1 revenue comes from the registered sales: 800', (pg_temp.per('ana') ->> 'faturamento')::numeric, 800);
select t.igual('B2 the sales by product carry their cost: 18 x 5,54 = 99,72', (pg_temp.per('ana') ->> 'cmv')::numeric, 99.72);
select t.verdade('B3 unknown cost is never 100% margin: incompleto, no profit',
  (select p ->> 'status' = 'incompleto' and p -> 'resultados' ->> 'apurado' is null and p -> 'resultados' -> 'estimado' ->> 'valor' is null
     and (p ->> 'faturamento_sem_custo')::numeric = 440 from (select pg_temp.per('ana') as p) x));

select t.logar(pg_temp.id('ana'));
create temp table d0 as select public.fechamento_custos_do_dia(t.dia(0)) as j;
select t.verdade('B4 the close asks (there are sales by value only)', (select (j ->> 'precisa_perguntar')::boolean from d0));
select t.verdade('B5 the Carga line: took 40, 18 already costed',
  (select (j -> 'itens' -> 0 ->> 'levou')::numeric = 40 and (j -> 'itens' -> 0 ->> 'vendidas_com_produto')::numeric = 18 from d0));

-- 3. "Quantas sobraram?" 0 -> 40 sold
select (public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-ana'), 'sobraram', 0))) ->> 'total')::numeric as total \gset
select t.igual('C1 the close completes only the 22 missing: total CMV 221,60', :total, 221.60);
select t.igual('C2 Rick''s example: gross profit 578,40', (pg_temp.per('ana') ->> 'lucro_bruto')::numeric, 578.40);
select t.verdade('C3 every unit has a known cost: completo, calculated profit present',
  (select p ->> 'status' = 'completo' and p -> 'resultados' ->> 'apurado' is not null from (select pg_temp.per('ana') as p) x));
select t.igual('C4 saving the same answer again never duplicates', (public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-ana'), 'sobraram', 0))) ->> 'total')::numeric, 221.60);
select t.igual('C5 one row per day and product', (select count(*) from public.fechamento_custos where user_id = pg_temp.id('ana')), 1);

-- 4. corrections: 10 left -> 30 sold; 8 left and 2 lost -> 30 sold; 30 left -> never below the 18 costed
select t.igual('D1 10 left: 30 x 5,54 = 166,20 (the 10 are not in the profit)',
  (public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-ana'), 'sobraram', 10))) ->> 'total')::numeric, 166.20);
select t.igual('D2 8 left + 2 lost/given: still 30 sold, 166,20',
  (public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-ana'), 'sobraram', 8, 'perdas', 2))) ->> 'total')::numeric, 166.20);
select t.igual('D3 30 left (only 10 sold) never removes the 18 costed by the sales: 99,72',
  (public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-ana'), 'sobraram', 30))) ->> 'total')::numeric, 99.72);
select public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-ana'), 'sobraram', 0))) is not null as ok \gset

-- 5. the price goes up after the close: the day keeps its cost; a purchase is never profit again
insert into public.compras_mercadoria (user_id, item_tipo, ingredient_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.id('ana'), 'ingrediente', pg_temp.id('g-ana'), 10, 50, false);
select t.igual('E1 new planned cost for the next sales: 0,2 x 5,00 + 4,60 = 5,60', (select cost from public.products where id = pg_temp.id('p-ana')), 5.60);
select t.igual('E2 the purchase is stock and cash: the day''s CMV is still 221,60', (pg_temp.per('ana') ->> 'cmv')::numeric, 221.60);
select t.igual('E3 saving the close again keeps the frozen unit cost (5,54)',
  (public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-ana'), 'sobraram', 0))) ->> 'total')::numeric, 221.60);
select t.igual('E4 past sales are never recalculated', (select max(unit_cost) from public.product_sales_log where product_id = pg_temp.id('p-ana')), 5.54);
select pg_temp.vender('ana', 1, 20, 'p-ana');
select t.igual('E5 the next sale by product costs the new planned cost (5,60)',
  (select unit_cost from public.product_sales_log where product_id = pg_temp.id('p-ana') order by created_at desc, id desc limit 1), 5.60);

-- 6. planned vs actual: a product whose stock cost is only the start estimate uses the planned cost;
--    one with a real stock history (a purchase) uses the stock cost
update public.products set custo_estoque = 5, custo_estoque_origem = 'inicial_estimado' where id = pg_temp.id('p-ana');
select t.igual('F1 no real stock history: the planned cost applies (5,60)', public.custo_aplicavel(pg_temp.id('p-ana')), 5.60);
update public.products set custo_estoque_origem = 'producao' where id = pg_temp.id('p-ana');
select t.igual('F2 production and stock control: the finished stock cost applies (5,00)', public.custo_aplicavel(pg_temp.id('p-ana')), 5);
update public.products set cost = 6 where id = pg_temp.id('p-ana');
select t.verdade('F3 a cost typed by hand is marked manual', (select custo_origem = 'manual' from public.products where id = pg_temp.id('p-ana')));

-- 7. no products: caio informs the cost of what he sold; duda only buys merchandise
select pg_temp.vender('caio', 5, 20, null);
select t.verdade('G1 value only, no cost: incompleto (never 100%)', (pg_temp.per('caio') ->> 'status') = 'incompleto');
select t.logar(pg_temp.id('caio'));
create temp table c0 as select public.fechamento_custos_do_dia(t.dia(0)) as j;
select t.verdade('G2 no products, no Carga: the close still asks, with no product line', (select (j ->> 'precisa_perguntar')::boolean and not (j ->> 'tem_carga')::boolean and jsonb_array_length(j -> 'itens') = 0 from c0));
select public.fechamento_custos_salvar(t.dia(0), '[]'::jsonb, 30) is not null as ok \gset
select t.verdade('G3 a manual cost of what was sold: completo, profit 70',
  (select p ->> 'status' = 'completo' and (p ->> 'lucro_bruto')::numeric = 70 from (select pg_temp.per('caio') as p) x));
select public.fechamento_custos_salvar(t.dia(0), '[]'::jsonb, 0) is not null as ok \gset
select t.verdade('G4 removing it goes back to incompleto', (pg_temp.per('caio') ->> 'status') = 'incompleto');

select pg_temp.vender('duda', 5, 20, null);
insert into public.personal_expenses (user_id, name, category, amount, type, date) values (pg_temp.id('duda'), 'Mercadoria', 'Mercadoria', 40, 'variable', t.dia(0));
select t.verdade('G5 only merchandise bought: estimado, the purchase is the estimate (100 - 40 = 60)',
  (select p ->> 'status' = 'estimado' and (p ->> 'lucro_bruto')::numeric = 60 and p -> 'resultados' ->> 'apurado' is null
     and (p -> 'resultados' -> 'estimado' ->> 'valor')::numeric = 60 from (select pg_temp.per('duda') as p) x));

-- 8. eva: cost by product AND merchandise bought: the purchase is not taken as cost a second time
select pg_temp.vender('eva', 2, 20, 'p-eva');
select pg_temp.vender('eva', 3, 20, null);
insert into public.personal_expenses (user_id, name, category, amount, type, date) values (pg_temp.id('eva'), 'Mercadoria', 'Mercadoria', 50, 'variable', t.dia(0));
select t.verdade('H1 mixed seller with automatic cost: the R$ 50 purchase is not an estimate (no double count): incompleto, CMV only the 2 sales',
  (select p ->> 'status' = 'incompleto' and (p ->> 'cmv')::numeric = 10.80 from (select pg_temp.per('eva') as p) x));
select t.logar(pg_temp.id('eva'));
select t.verdade('H1b no Carga: her products are offered ("quantas vendeu?"), 2 already costed',
  (select (i ->> 'vendidas_com_produto')::numeric = 2 and i ->> 'levou' is null from jsonb_array_elements(public.fechamento_custos_do_dia(t.dia(0)) -> 'itens') i where i ->> 'nome' = 'Batida'));
select public.fechamento_custos_salvar(t.dia(0), jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-eva'), 'vendidas', 5))) is not null as ok \gset
select t.verdade('H2 no Carga: she says 5 sold -> 3 completed at 5,40, CMV 27,00, completo',
  (select p ->> 'status' = 'completo' and (p ->> 'cmv')::numeric = 27.00 from (select pg_temp.per('eva') as p) x));

-- 9. a day sold entirely by product does not ask
delete from public.defcon_sales where user_id = pg_temp.id('eva') and product_id is null;
select t.verdade('I1 everything registered by product: the close does not ask again', not (public.fechamento_custos_do_dia(t.dia(0)) ->> 'precisa_perguntar')::boolean);

-- 10. not released: the close functions answer null (the old Fechamento stays)
select t.logar(pg_temp.id('bia'));
select t.verdade('J1 not released: fechamento_custos_do_dia is null', public.fechamento_custos_do_dia(t.dia(0)) is null);
select t.verdade('J2 not released: saving does nothing (null)', public.fechamento_custos_salvar(t.dia(0), '[]'::jsonb, 10) is null);
reset role;
