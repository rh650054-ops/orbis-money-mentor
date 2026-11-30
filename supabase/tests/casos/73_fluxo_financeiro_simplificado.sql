-- Simplified financial flow (Rick, 30/11/2026). Fictional sellers, all released except "bia":
--   ana  recipe (Batida) + manual-cost product (Trufa) + Mercado + Carga do dia; mixed sales
--   bia  the same recipe and purchase, NOT released: old behaviour unchanged
--   caio no products, sells by value only; informs the cost of what he sold
--   duda no products, sells by value only; only buys merchandise (estimate of the period)
--   eva  manual-cost product, sells by product AND by value, no Carga; buys merchandise too
--   gil  a product with NO cost in the Carga
-- Rick's example: condensed milk R$ 4,00 -> R$ 4,70 (1 box makes 5 shakes), shake R$ 5,40 -> R$ 5,54.
\set ON_ERROR_STOP on
create temp table f (k text primary key, id uuid);
create temp table erro (k text primary key, msg text);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.per(p text) returns jsonb language sql as $$
  select public.financeiro_periodo_de(pg_temp.id(p), t.dia(0), t.dia(0)) $$;
create or replace function pg_temp.vender(p text, n int, valor numeric, produto text) returns void language sql as $$
  insert into public.defcon_sales (user_id, amount, method, product_id, qty)
  select pg_temp.id(p), valor, 'pix', case when produto is null then null else pg_temp.id(produto) end, 1 from generate_series(1, n) $$;
-- the close by quantities: [{produto, sobraram, perdas}] or [{produto, vendidas}]
create or replace function pg_temp.sobrou(produto text, sobraram numeric, perdas numeric default 0) returns jsonb language sql as $$
  select jsonb_build_object('product_id', pg_temp.id(produto), 'sobraram', sobraram, 'perdas', perdas) $$;
create or replace function pg_temp.total(j jsonb) returns numeric language sql as $$ select (j ->> 'total')::numeric $$;

do $$
declare u uuid; g uuid; b uuid; p uuid; nome text;
begin
  foreach nome in array array['ana', 'bia', 'caio', 'duda', 'eva', 'gil'] loop
    insert into f values (nome, t.vendedor(initcap(nome) || ' Teste'));
  end loop;
  insert into public.financeiro_core_contas (user_id) select f.id from f where f.k <> 'bia';
  foreach nome in array array['ana', 'bia', 'eva'] loop
    u := pg_temp.id(nome);
    insert into public.ingredients (user_id, name, unit, stock_quantity, cost_per_unit) values (u, 'Leite condensado', 'un', 4, 4) returning id into g;
    insert into public.ingredients (user_id, name, unit, stock_quantity, cost_per_unit) values (u, 'Base', 'un', 100, 4.60) returning id into b;
    insert into public.products (user_id, name, recipe_mode, cost, sale_price, custo_origem)
    values (u, 'Batida', case when nome = 'eva' then 'none' else 'per_unit' end, 5.40, 20, case when nome = 'eva' then 'manual' else 'receita' end) returning id into p;
    if nome <> 'eva' then insert into public.product_recipes (user_id, product_id, ingredient_id, quantity) values (u, p, g, 0.2), (u, p, b, 1); end if;
    insert into f values ('g-' || nome, g), ('p-' || nome, p);
  end loop;
  insert into public.products (user_id, name, cost, sale_price, custo_origem) values (pg_temp.id('ana'), 'Trufa', 3, 10, 'manual') returning id into p;
  insert into f values ('t-ana', p);
  insert into public.products (user_id, name, cost, sale_price) values (pg_temp.id('gil'), 'Picolé', 0, 5) returning id into p;
  insert into f values ('p-gil', p);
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
select t.verdade('A6 Mercado card: 4,00 -> 4,70 (+17,5%), shake 5,40 -> 5,54, margin 73,0% -> 72,3%',
  (select (j -> 0 ->> 'preco_anterior')::numeric = 4 and (j -> 0 ->> 'preco_novo')::numeric = 4.70 and (j -> 0 ->> 'variacao')::numeric = 17.5
     and (j -> 0 -> 'produtos' -> 0 ->> 'custo_antes')::numeric = 5.40 and (j -> 0 -> 'produtos' -> 0 ->> 'custo_depois')::numeric = 5.54
     and (j -> 0 -> 'produtos' -> 0 ->> 'margem_antes')::numeric = 73.0 and (j -> 0 -> 'produtos' -> 0 ->> 'margem_depois')::numeric = 72.3 from imp));
select t.logar(pg_temp.id('bia'));
select t.verdade('A7 account not released: no card (null)', public.compra_impacto(:'antes'::timestamptz) is null);

-- 2. the day: Carga of 40 Batidas and 20 Trufas; 18 Batidas and 5 Trufas by product, 22 sales by value only
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial, qty_sold)
values (pg_temp.id('ana'), t.dia(0), pg_temp.id('p-ana'), 'Batida', 40, 0), (pg_temp.id('ana'), t.dia(0), pg_temp.id('t-ana'), 'Trufa', 20, 0);
select pg_temp.vender('ana', 18, 20, 'p-ana');
select pg_temp.vender('ana', 5, 10, 't-ana');
select pg_temp.vender('ana', 22, 20, null);
select t.igual('B1 revenue comes from the registered sales: 800 + 50', (pg_temp.per('ana') ->> 'faturamento')::numeric, 850);
select t.igual('B2 the sales by product carry their cost: 18 x 5,54 + 5 x 3 = 114,72', (pg_temp.per('ana') ->> 'cmv')::numeric, 114.72);
select t.verdade('B3 unknown cost is never 100% margin: incompleto, no profit',
  (select p ->> 'status' = 'incompleto' and p -> 'resultados' ->> 'apurado' is null and p -> 'resultados' -> 'estimado' ->> 'valor' is null
     and (p ->> 'faturamento_sem_custo')::numeric = 440 from (select pg_temp.per('ana') as p) x));
select t.logar(pg_temp.id('ana'));
select t.verdade('B4 the close asks and lists both Carga items',
  (select (j ->> 'precisa_perguntar')::boolean and jsonb_array_length(j -> 'itens') = 2 from (select public.fechamento_custos_do_dia(t.dia(0)) j) x));

-- 3. POINT 1: answering ONE product does not cover the day
select pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 0)))) as total \gset
select t.igual('C1 only the Batida answered: 22 completed (114,72 + 121,88 = 236,60)', :total, 236.60);
select t.verdade('C2 POINT 1: the Trufa was not answered: the day stays incompleto', (pg_temp.per('ana') ->> 'status') = 'incompleto');
select t.verdade('C3 ...and the close says it', (public.fechamento_custos_do_dia(t.dia(0)) ->> 'selo') = 'incompleto');
select pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 0), pg_temp.sobrou('t-ana', 15)))) as total \gset
select t.igual('C4 both answered (15 Trufas left = 5 sold, all by product): still 236,60', :total, 236.60);
-- POINT 5: the Batida's cost is the recipe forecast, no production control: estimado
select t.verdade('C5 POINT 5: every unit costed, but by the recipe forecast: estimado (not calculated), profit 613,40',
  (select p ->> 'status' = 'estimado' and (p ->> 'lucro_bruto')::numeric = 613.40 and p -> 'resultados' ->> 'apurado' is null
     and (p -> 'resultados' -> 'estimado' ->> 'valor')::numeric = 613.40 from (select pg_temp.per('ana') as p) x));
select t.igual('C6 saving the same answers again never duplicates', pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 0), pg_temp.sobrou('t-ana', 15)))), 236.60);
select t.igual('C7 one row per day and product', (select count(*) from public.fechamento_custos where user_id = pg_temp.id('ana') and tipo = 'cmv_produto'), 2);

-- 4. corrections, losses
select t.igual('D1 10 Batidas left: 12 completed, 114,72 + 66,48 = 181,20',
  pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 10), pg_temp.sobrou('t-ana', 15)))), 181.20);
select t.igual('D2 POINT 3: 8 left + 2 lost or given away = 30 sold: still 181,20',
  pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 8, 2), pg_temp.sobrou('t-ana', 15)))), 181.20);
select t.verdade('D3 the losses are kept with the answer', (select perdas = 2 and vendidas = 30 from public.fechamento_custos where user_id = pg_temp.id('ana') and chave = pg_temp.id('p-ana')::text));
select t.igual('D4 30 left (10 sold, fewer than the 18 by product): never below what the sales costed (114,72)',
  pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 30), pg_temp.sobrou('t-ana', 15)))), 114.72);
select t.verdade('D5 ...and R$ 440 sold by value with no unit to cost them: incompleto', (pg_temp.per('ana') ->> 'status') = 'incompleto');
select pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 0), pg_temp.sobrou('t-ana', 15)))) as ok \gset

-- 5. the price goes up after the close: the day keeps its cost; a purchase is never profit again
insert into public.compras_mercadoria (user_id, item_tipo, ingredient_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.id('ana'), 'ingrediente', pg_temp.id('g-ana'), 10, 50, false);
select t.igual('E1 new planned cost for the next sales: 0,2 x 5,00 + 4,60 = 5,60', (select cost from public.products where id = pg_temp.id('p-ana')), 5.60);
select t.igual('E2 the purchase is stock and cash: the day''s CMV is still 236,60', (pg_temp.per('ana') ->> 'cmv')::numeric, 236.60);
select t.igual('E3 saving the close again keeps the frozen unit cost (5,54)',
  pg_temp.total(public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-ana', 0), pg_temp.sobrou('t-ana', 15)))), 236.60);
select t.igual('E4 past sales are never recalculated', (select max(unit_cost) from public.product_sales_log where product_id = pg_temp.id('p-ana')), 5.54);

-- 6. planned vs actual
update public.products set custo_estoque = 5, custo_estoque_origem = 'inicial_estimado' where id = pg_temp.id('p-ana');
select t.verdade('F1 no real stock history: the recipe forecast applies (5,60, receita)',
  public.custo_aplicavel(pg_temp.id('p-ana')) = 5.60 and public.custo_aplicavel_tipo(pg_temp.id('p-ana')) = 'receita');
update public.products set custo_estoque_origem = 'producao' where id = pg_temp.id('p-ana');
select t.verdade('F2 production and stock control: the finished stock cost applies (5,00, estoque)',
  public.custo_aplicavel(pg_temp.id('p-ana')) = 5 and public.custo_aplicavel_tipo(pg_temp.id('p-ana')) = 'estoque');
update public.products set cost = 3.5 where id = pg_temp.id('t-ana');
select t.verdade('F3 a cost typed by hand is marked manual', (select custo_origem = 'manual' from public.products where id = pg_temp.id('t-ana')));

-- 7. POINT 2: a product with no cost, its quantity confirmed: never calculated
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial, qty_sold) values (pg_temp.id('gil'), t.dia(0), pg_temp.id('p-gil'), 'Picolé', 10, 0);
select pg_temp.vender('gil', 3, 5, null);
select t.logar(pg_temp.id('gil'));
select public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(pg_temp.sobrou('p-gil', 7))) is not null as ok \gset
select t.verdade('G1 POINT 2: 3 Picolés confirmed but the product has no cost: incompleto, no profit',
  (select p ->> 'status' = 'incompleto' and p -> 'resultados' ->> 'apurado' is null and p -> 'resultados' -> 'estimado' ->> 'valor' is null
     from (select pg_temp.per('gil') as p) x));

-- 8. no products: caio informs the cost; duda only buys merchandise
select pg_temp.vender('caio', 5, 20, null);
select t.verdade('H1 value only, no cost: incompleto (never 100%)', (pg_temp.per('caio') ->> 'status') = 'incompleto');
select t.logar(pg_temp.id('caio'));
select public.fechamento_custos_salvar(t.dia(0), 'custo_manual', '[]'::jsonb, false, 30) is not null as ok \gset
select t.verdade('H2 a manual cost of what was sold: completo, profit 70',
  (select p ->> 'status' = 'completo' and (p ->> 'lucro_bruto')::numeric = 70 from (select pg_temp.per('caio') as p) x));
select public.fechamento_custos_salvar(t.dia(0), 'custo_manual', '[]'::jsonb, false, 0) is not null as ok \gset
select t.verdade('H3 removing it goes back to incompleto', (pg_temp.per('caio') ->> 'status') = 'incompleto');

select pg_temp.vender('duda', 5, 20, null);
insert into public.personal_expenses (user_id, name, category, amount, type, date) values (pg_temp.id('duda'), 'Mercadoria', 'Mercadoria', 40, 'variable', t.dia(0));
select t.verdade('H4 only merchandise bought: estimado by the purchase (100 - 40 = 60)',
  (select p ->> 'status' = 'estimado' and (p ->> 'lucro_bruto')::numeric = 60 and p -> 'resultados' ->> 'apurado' is null
     and (p -> 'resultados' -> 'estimado' ->> 'valor')::numeric = 60 from (select pg_temp.per('duda') as p) x));
select t.logar(pg_temp.id('duda'));
select public.fechamento_custos_salvar(t.dia(0), 'gasto_mercadoria', '[]'::jsonb, false, 30) is not null as ok \gset
select t.verdade('H5 POINT 4: the close''s merchandise (30) replaces the typed one of that day (40), never both (70)',
  (select p ->> 'status' = 'estimado' and (p ->> 'cmv')::numeric = 30 from (select pg_temp.per('duda') as p) x));

-- 9. POINT 4: eva, automatic cost + one method at a time
select pg_temp.vender('eva', 2, 20, 'p-eva');
select pg_temp.vender('eva', 3, 20, null);
insert into public.personal_expenses (user_id, name, category, amount, type, date) values (pg_temp.id('eva'), 'Mercadoria', 'Mercadoria', 50, 'variable', t.dia(0));
select t.verdade('I1 with automatic cost, the R$ 50 bought is not an estimate (no double count): incompleto, CMV only the 2 sales',
  (select p ->> 'status' = 'incompleto' and (p ->> 'cmv')::numeric = 10.80 from (select pg_temp.per('eva') as p) x));
select t.logar(pg_temp.id('eva'));
select public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-eva'), 'vendidas', 5))) is not null as ok \gset
select t.verdade('I2 POINT 1: no Carga, 5 sold, but she did not say those were ALL the products: incompleto',
  (pg_temp.per('eva') ->> 'status') = 'incompleto');
select public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id('p-eva'), 'vendidas', 5)), true) is not null as ok \gset
select t.verdade('I3 "those were all": 3 completed at 5,40 (manual cost) = CMV 27,00, completo (calculated)',
  (select p ->> 'status' = 'completo' and (p ->> 'cmv')::numeric = 27.00 and p -> 'resultados' ->> 'apurado' is not null from (select pg_temp.per('eva') as p) x));
select public.fechamento_custos_salvar(t.dia(0), 'custo_manual', '[]'::jsonb, false, 20) is not null as ok \gset
select t.verdade('I4 switching to a manual cost removes the quantities: CMV 10,80 + 20 = 30,80, never 47,00',
  (select (p ->> 'cmv')::numeric = 30.80 from (select pg_temp.per('eva') as p) x)
  and not exists (select 1 from public.fechamento_custos where user_id = pg_temp.id('eva') and tipo in ('cmv_produto', 'cobertura')));
do $$ begin
  perform public.fechamento_custos_salvar(t.dia(0), 'gasto_mercadoria', '[]'::jsonb, false, 40);
  insert into erro values ('gasto', 'aceitou');
exception when others then insert into erro values ('gasto', sqlerrm);
end $$;
select t.verdade('I5 merchandise as estimate on a day WITH automatic cost is refused', (select msg = 'gasto_com_custo_automatico' from erro where k = 'gasto'));

-- 10. a day sold entirely by product does not ask
delete from public.defcon_sales where user_id = pg_temp.id('eva') and product_id is null;
select t.verdade('J1 everything registered by product with cost: the close does not ask again', not (public.fechamento_custos_do_dia(t.dia(0)) ->> 'precisa_perguntar')::boolean);

-- 11. the gate: emptied -> the new flow is off, the data stays; released again -> same numbers
reset role;
delete from public.financeiro_core_contas where user_id = pg_temp.id('ana');
select t.logar(pg_temp.id('ana'));
select t.verdade('K1 gate emptied: the new close is off (null)',
  public.fechamento_custos_do_dia(t.dia(0)) is null and public.fechamento_custos_salvar(t.dia(0), 'quantidade', '[]'::jsonb) is null);
select t.igual('K2 ...the homologation data is preserved (2 answered lines)', (select count(*) from public.fechamento_custos where user_id = pg_temp.id('ana') and tipo = 'cmv_produto'), 2);
insert into public.financeiro_core_contas (user_id) values (pg_temp.id('ana'));
select t.igual('K3 released again: the same CMV (236,60)', (pg_temp.per('ana') ->> 'cmv')::numeric, 236.60);

-- 12. not released: the close functions answer null (the old Fechamento stays)
select t.logar(pg_temp.id('bia'));
select t.verdade('L1 not released: fechamento_custos_do_dia is null', public.fechamento_custos_do_dia(t.dia(0)) is null);
select t.verdade('L2 not released: saving does nothing (null)', public.fechamento_custos_salvar(t.dia(0), 'custo_manual', '[]'::jsonb, false, 10) is null);
select pg_temp.vender('bia', 2, 20, 'p-bia');
select t.verdade('L3 not released: the sale cost is frozen as before (5,43) and no cost origin is written',
  (select unit_cost = 5.43 and custo_tipo is null from public.product_sales_log where product_id = pg_temp.id('p-bia') order by created_at desc limit 1));
reset role;
