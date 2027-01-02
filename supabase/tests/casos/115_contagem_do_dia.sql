-- Contagem do dia (02/01/2027): stock per flavour from what came back. Fictional data.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('u114-' || p)::uuid $$;
create or replace function pg_temp.id(p text) returns uuid language sql immutable as $$ select md5('id114-' || p)::uuid $$;
insert into auth.users (id) values (pg_temp.u('ana')), (pg_temp.u('bia')), (pg_temp.u('ze')) on conflict do nothing;
create or replace function pg_temp.produto(p_u text, p text, p_custo numeric, p_preco numeric, p_est int, p_controla boolean default true) returns void language sql as $$
  insert into public.products (id, user_id, name, cost, sale_price, stock_quantity, controla_estoque) values (pg_temp.id(p), pg_temp.u(p_u), p, p_custo, p_preco, p_est, p_controla) $$;
create or replace function pg_temp.carga(p_u text, p text, p_dias int, p_q numeric) returns void language sql as $$
  insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial) values (pg_temp.u(p_u), t.dia(p_dias), pg_temp.id(p), p, p_q) $$;
create or replace function pg_temp.vende(p_id text, p_u text, p text, p_dias int, p_q numeric, p_valor numeric) returns void language sql as $$
  insert into public.defcon_sales (id, user_id, product_id, qty, amount, method, created_at) values (pg_temp.id(p_id), pg_temp.u(p_u), pg_temp.id(p), p_q, p_valor, 'dinheiro', t.hora(p_dias, '12:00')) $$;
create or replace function pg_temp.est(p text) returns numeric language sql as $$ select stock_quantity from public.products where id = pg_temp.id(p) $$;
create or replace function pg_temp.it(p text, l int, v int, vid uuid default null) returns jsonb language sql as $$ select jsonb_build_object('product_id', pg_temp.id(p), 'variant_id', vid, 'levou', l, 'voltou', v) $$;
create or replace function pg_temp.custo(p_u text, p_dias int) returns numeric language sql as $$ select cost from public.daily_sales where user_id = pg_temp.u(p_u) and date = t.dia(p_dias) $$;
create or replace function pg_temp.cmv(p_u text, p_dias int) returns numeric language sql as $$
  select round(sum(l.quantity * l.unit_cost), 2) from public.product_sales_log l where l.defcon_sale_id in (select sale_id from public.fechamento_vendas_do_dia(pg_temp.u(p_u), t.dia(p_dias))) $$;

-- A. the day of the request: two products at the same price, 2 for R$ 35 mixing flavours, every sale booked to Maracujá
select pg_temp.produto('ana', 'mara', 5, 20, 30), pg_temp.produto('ana', 'mora', 6, 20, 24);
insert into public.product_price_tiers (user_id, product_id, qty, price) values (pg_temp.u('ana'), pg_temp.id('mara'), 2, 35), (pg_temp.u('ana'), pg_temp.id('mora'), 2, 35);
select pg_temp.carga('ana', 'mara', 0, 20), pg_temp.carga('ana', 'mora', 0, 20);
select pg_temp.vende('a' || n, 'ana', 'mara', 0, 1, 20) from generate_series(1, 12) n;
select pg_temp.vende('c' || n, 'ana', 'mara', 0, 2, 35) from generate_series(1, 5) n;
select t.igual('A0 before the count, as today: everything left Maracujá (30 - 22)', pg_temp.est('mara'), 8);
select t.igual('A0 ...and the day cost is 22 x R$ 5', pg_temp.custo('ana', 0), 110);
select t.logar(pg_temp.u('ana'));
select public.mercadoria_contagem_do_dia(t.dia(0)) as e \gset a_
select t.verdade('A1 the count asks for the two flavours and knows 22 units were sold',
  jsonb_array_length(:'a_e'::jsonb -> 'itens') = 2 and (:'a_e'::jsonb ->> 'lancadas')::numeric = 22 and :'a_e'::jsonb -> 'contagem' = 'null'::jsonb);
select public.mercadoria_contagem_salvar(t.dia(0), jsonb_build_array(pg_temp.it('mara', 20, 6), pg_temp.it('mora', 20, 12)));
select t.igual('A2 came back 6 of 20 Maracujá: 30 - 14 = 16', pg_temp.est('mara'), 16);
select t.igual('A2 came back 12 of 20 Morango: 24 - 8 = 16', pg_temp.est('mora'), 16);
select t.igual('A3 the day cost follows the flavours: 14 x 5 + 8 x 6', pg_temp.custo('ana', 0), 118);
select t.igual('A3 ...and the sales ledger says the same', pg_temp.cmv('ana', 0), 118);
select public.mercadoria_contagem_salvar(t.dia(0), jsonb_build_array(pg_temp.it('mara', 20, 6), pg_temp.it('mora', 20, 12)));
select t.verdade('A4 saving the same count again changes nothing', pg_temp.est('mara') = 16 and pg_temp.est('mora') = 16 and pg_temp.custo('ana', 0) = 118 and pg_temp.cmv('ana', 0) = 118);
select public.mercadoria_contagem_salvar(t.dia(0), jsonb_build_array(pg_temp.it('mara', 20, 8), pg_temp.it('mora', 20, 10)));
select t.verdade('A5 recounted (8 and 10 back): 18 and 14', pg_temp.est('mara') = 18 and pg_temp.est('mora') = 14 and pg_temp.custo('ana', 0) = 12 * 5 + 10 * 6);
-- an undone sale after the count: what was counted stays true
delete from public.defcon_sales where id = pg_temp.id('c1');
select t.verdade('A6 a sale undone after the count does not move the stock', pg_temp.est('mara') = 18 and pg_temp.est('mora') = 14);
select t.igual('A6 ...and the cost is of the 20 units still sold, in the same proportion (11 x 5 + 9 x 6)', pg_temp.custo('ana', 0), 109);
select pg_temp.vende('esq', 'ana', 'mora', 0, 4, 70);
select t.verdade('A7 a forgotten sale added after the count does not take the stock twice', pg_temp.est('mara') = 18 and pg_temp.est('mora') = 14);
select t.igual('A7 ...24 sold, 22 left: cost of 24 shared as they left (13 x 5 + 11 x 6)', pg_temp.custo('ana', 0), 131);
select t.igual('A7 ...ledger equal to the day', pg_temp.cmv('ana', 0), 131);
select public.mercadoria_contagem_apagar(t.dia(0));
select t.verdade('A8 count deleted: back to what the sales alone did (30 - 20, 24 - 4)', pg_temp.est('mara') = 10 and pg_temp.est('mora') = 20
  and pg_temp.custo('ana', 0) = 20 * 5 + 4 * 6 and not exists (select 1 from public.product_sales_log where acerto_dia is not null and user_id = pg_temp.u('ana')));

-- B. the stock did not know everything he took, and a gift
select pg_temp.produto('bia', 'coco', 3, 10, 10), pg_temp.produto('bia', 'uva', 0, 10, 10);
select pg_temp.carga('bia', 'coco', 0, 10), pg_temp.carga('bia', 'uva', 0, 10);
select pg_temp.vende('b' || n, 'bia', 'coco', 0, 1, 10) from generate_series(1, 14) n;
select t.igual('B0 14 sold on a stock of 10: it stops at 0', pg_temp.est('coco'), 0);
select t.logar(pg_temp.u('bia'));
-- took 8 more coconut at noon (18), 5 came back; 1 of 10 grape left
select public.mercadoria_contagem_salvar(t.dia(0), jsonb_build_array(pg_temp.it('coco', 18, 5), pg_temp.it('uva', 10, 9)));
select t.igual('B1 what came back is in his hands: 5, not 0', pg_temp.est('coco'), 5);
select t.igual('B1 grape 10 - 1', pg_temp.est('uva'), 9);
select t.igual('B2 "took more at noon" fixes the load of the day', (select qty_initial from public.defcon_daily_loadout where user_id = pg_temp.u('bia') and product_id = pg_temp.id('coco')), 18);
select t.igual('B3 a flavour with no cost is not taken as free: the day cost stays 14 x 3', pg_temp.custo('bia', 0), 42);
select pg_temp.vende('b15', 'bia', 'coco', 0, 5, 40);
select t.igual('B4 5 more sold and counted again as they were: still 5', pg_temp.est('coco'), 5);
select public.mercadoria_contagem_salvar(t.dia(0), jsonb_build_array(pg_temp.it('coco', 18, 0), pg_temp.it('uva', 10, 7)), 'brinde_perda');
select t.verdade('B5 all coconut gone, 3 grapes out (2 given away)', pg_temp.est('coco') = 0 and pg_temp.est('uva') = 7
  and (select motivo from public.mercadoria_contagem where user_id = pg_temp.u('bia')) = 'brinde_perda');

-- C. undoing a sale that took less than it sold
select pg_temp.produto('ze', 'bala', 1, 5, 1), pg_temp.produto('ze', 'livre', 1, 5, 0, false);
select pg_temp.vende('z1', 'ze', 'bala', 1, 2, 10);
delete from public.defcon_sales where id = pg_temp.id('z1');
select t.igual('C1 2 sold with 1 in stock, then undone: 1, not 2', pg_temp.est('bala'), 1);
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial) values (pg_temp.u('ze'), t.dia(2), pg_temp.id('livre'), 'livre', 10);
select t.logar(pg_temp.u('ze'));
select public.mercadoria_contagem_salvar(t.dia(2), jsonb_build_array(pg_temp.it('livre', 10, 4)));
select t.igual('C2 a product he does not control: the count never moves its stock', pg_temp.est('livre'), 0);

-- D. flavours INSIDE one product
select pg_temp.produto('ze', 'acai', 4, 15, 40);
insert into public.product_variants (id, user_id, product_id, name, stock_quantity, posicao) values
  (pg_temp.id('v1'), pg_temp.u('ze'), pg_temp.id('acai'), 'Puro', 25, 0), (pg_temp.id('v2'), pg_temp.u('ze'), pg_temp.id('acai'), 'Banana', 15, 1);
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial, sabores) values (pg_temp.u('ze'), t.dia(0), pg_temp.id('acai'), 'acai', 20,
  jsonb_build_array(jsonb_build_object('id', pg_temp.id('v1'), 'nome', 'Puro', 'qtd', 10), jsonb_build_object('id', pg_temp.id('v2'), 'nome', 'Banana', 'qtd', 10)));
select pg_temp.vende('d' || n, 'ze', 'acai', 0, 1, 15) from generate_series(1, 9) n;
select t.verdade('D0 today the sale takes from the fullest flavour: 16 and 15', (select array_agg(stock_quantity order by posicao) from public.product_variants where product_id = pg_temp.id('acai')) = array[16, 15]);
select t.igual('D1 the count lists one line per flavour', jsonb_array_length(public.mercadoria_contagem_do_dia(t.dia(0)) -> 'itens'), 2);
select public.mercadoria_contagem_salvar(t.dia(0), jsonb_build_array(pg_temp.it('acai', 10, 8, pg_temp.id('v1')), pg_temp.it('acai', 10, 3, pg_temp.id('v2'))));
select t.verdade('D2 2 Puro and 7 Banana left: 23 and 8, product 31', (select array_agg(stock_quantity order by posicao) from public.product_variants where product_id = pg_temp.id('acai')) = array[23, 8] and pg_temp.est('acai') = 31);
update public.defcon_daily_loadout set qty_initial = 25 where user_id = pg_temp.u('ze') and product_id = pg_temp.id('acai');
select t.igual('D3 an older app changed only the total: the split no longer adds up, so the count asks by product', jsonb_array_length(public.mercadoria_contagem_do_dia(t.dia(0)) -> 'itens'), 1);

-- E. yesterday, and who may do it
select pg_temp.produto('ana', 'lim', 2, 8, 50), pg_temp.produto('ana', 'men', 2, 8, 50);
select pg_temp.carga('ana', 'lim', 1, 10), pg_temp.carga('ana', 'men', 1, 10);
select pg_temp.vende('e' || n, 'ana', 'lim', 1, 1, 8) from generate_series(1, 6) n;
select t.logar(pg_temp.u('ana'));
select t.igual('E1 two flavours sold yesterday and not counted: it waits', ((public.mercadoria_contagens_recentes() ->> 'pendente')::date = t.dia(1))::int, 1);
select public.mercadoria_contagem_salvar(t.dia(1), jsonb_build_array(pg_temp.it('lim', 10, 9), pg_temp.it('men', 10, 5)));
select t.verdade('E2 counted the next morning, same answer: 49 and 45', pg_temp.est('lim') = 49 and pg_temp.est('men') = 45);
select t.verdade('E3 nothing waits any more, and the day is there to suggest from', public.mercadoria_contagens_recentes() -> 'pendente' = 'null'::jsonb and jsonb_array_length(public.mercadoria_contagens_recentes() -> 'dias') = 1);
select t.verdade('E4 another seller''s product is refused', t.erro(format('select public.mercadoria_contagem_salvar(%L, %L)', t.dia(0), jsonb_build_array(pg_temp.it('coco', 5, 1)))) like '%produto_invalido');
select t.verdade('E4 more back than taken is refused', t.erro(format('select public.mercadoria_contagem_salvar(%L, %L)', t.dia(0), jsonb_build_array(pg_temp.it('mara', 5, 6)))) like '%voltou_mais_que_levou');
select t.verdade('E4 the same flavour twice is refused', t.erro(format('select public.mercadoria_contagem_salvar(%L, %L)', t.dia(0), jsonb_build_array(pg_temp.it('mara', 5, 1), pg_temp.it('mara', 5, 1)))) like '%item_repetido');
select t.igual('E5 each one reads only their own counts', t.linhas_como('authenticated', pg_temp.u('bia'), 'select * from public.mercadoria_contagem'), 1);
select t.igual('E5 a visitor reads none', t.linhas_como('anon', pg_temp.u('bia'), 'select * from public.mercadoria_contagem'), -1);
select t.verdade('E6 the inner functions cannot be called by an account', t.erro('select public.mercadoria_contagem_aplicar(gen_random_uuid(), current_date)', 'authenticated', pg_temp.u('bia')) like '42501%');
select t.verdade('E6 nor written directly', t.erro(format('insert into public.mercadoria_contagem (user_id, dia, itens) values (%L, current_date, ''[]'')', pg_temp.u('bia')), 'authenticated', pg_temp.u('bia')) like '42501%');
-- money columns never move with a count
select t.igual('E7 the count never touches the money of the day', (select count(*) from public.daily_sales where user_id in (pg_temp.u('ana'), pg_temp.u('bia'), pg_temp.u('ze')) and (coalesce(cash_sales,0) + coalesce(pix_sales,0) + coalesce(card_sales,0) + coalesce(total_profit,0)) <> 0), 0);
