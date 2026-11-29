-- E6 prep (Rick, 29/11/2026): daily photo of the stock value; idempotent, unknown cost never zero.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('ef-' || p)::uuid $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['a','b','c']) x on conflict do nothing;
insert into public.products (user_id, name, cost, sale_price, stock_quantity) values
  (pg_temp.u('a'), 'Cremo', 5, 20, 10), (pg_temp.u('a'), 'Bala', 0, 3, 50), (pg_temp.u('a'), 'Esgotado', 4, 9, 0),
  (pg_temp.u('b'), 'Trufa', 2, 6, 30);
insert into public.ingredients (user_id, name, unit, stock_quantity, cost_per_unit) values (pg_temp.u('a'), 'Leite', 'L', 4, 6.5), (pg_temp.u('b'), 'Chocolate', 'g', 1000, 0.05);
update public.products set created_at = now() - interval '3 days' where user_id in (pg_temp.u('a'), pg_temp.u('b'));
update public.ingredients set created_at = now() - interval '3 days' where user_id in (pg_temp.u('a'), pg_temp.u('b'));

select public.estoque_fotografar(t.dia(0)) >= 2 as ok \gset
select t.verdade('A1 one photo per account with stock (c has none: no photo, never a zero row)',
  (select count(*) from public.estoque_fotos where user_id in (pg_temp.u('a'), pg_temp.u('b'))) = 2
  and not exists (select 1 from public.estoque_fotos where user_id = pg_temp.u('c')));
select t.verdade('A2 known values: products 10 x 5 = 50, ingredients 4 x 6,5 = 26',
  (select valor_produtos = 50 and valor_insumos = 26 from public.estoque_fotos where user_id = pg_temp.u('a') and dia = t.dia(0)));
select t.verdade('A3 an item without cost is not zero: counted apart (1 item, 50 units) and the photo is "parcial"',
  (select itens_sem_custo = 1 and unidades_sem_custo = 50 and qualidade = 'parcial' from public.estoque_fotos where user_id = pg_temp.u('a')));
select t.igual('A4 every cost known: "completo"', (select case when qualidade = 'completo' then 1 else 0 end from public.estoque_fotos where user_id = pg_temp.u('b'))::numeric, 1);
select t.verdade('A5 an item with no stock is not in the photo', not exists (
  select 1 from public.estoque_fotos f, jsonb_array_elements(f.itens_json) x where f.user_id = pg_temp.u('a') and x ->> 'nome' = 'Esgotado'));
update public.products set stock_quantity = 8 where user_id = pg_temp.u('a') and name = 'Cremo';
select public.estoque_fotografar(t.dia(0)) >= 2 as ok \gset
select t.verdade('B1 idempotent: running again the same day refreshes that day (one row, new value 40)',
  (select count(*) = 1 and max(valor_produtos) = 40 from public.estoque_fotos where user_id = pg_temp.u('a') and dia = t.dia(0)));
select t.igual('B2 no past day is invented', (select count(*) from public.estoque_fotos where dia < t.dia(0))::numeric, 0);
select public.estoque_fotografar() >= 1 as ok \gset
select t.verdade('B3 by default the photo is of YESTERDAY (taken at 04:40, after vendors working past midnight)',
  exists (select 1 from public.estoque_fotos where dia = t.dia(1)));
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia)
select pg_temp.u('b'), 'produto', id, 5, 10, false from public.products where user_id = pg_temp.u('b') limit 1;
select public.estoque_fotografar() >= 1 as ok \gset
select t.verdade('B4 a purchase after midnight is NOT in the close of yesterday: 30 truffles (not 35), rebuilt and still complete',
  (select valor_produtos = 60 and qualidade = 'completo' and movimentos_dia_seguinte = 1 from public.estoque_fotos where user_id = pg_temp.u('b') and dia = t.dia(1)));
update public.products set stock_quantity = 0 where user_id = pg_temp.u('b');  -- a "Carga do dia" / edit with no log
select public.estoque_fotografar() >= 1 as ok \gset
select t.verdade('B5 a later stock edit with no movement log does not change the close either (first value of the day kept)',
  (select valor_produtos = 60 from public.estoque_fotos where user_id = pg_temp.u('b') and dia = t.dia(1)));
insert into public.products (user_id, name, cost, sale_price, stock_quantity, created_at) values (pg_temp.u('c'), 'Pote', 2, 8, 10, now() - interval '3 days');
insert into public.challenge_sessions (user_id, date, status, daily_goal, total_sold, started_at) values (pg_temp.u('c'), t.dia(1), 'active', 100, 0, now() - interval '2 hours');
update public.products set stock_quantity = 9 where user_id = pg_temp.u('c');  -- a sale after midnight of yesterday's DEFCON
select public.estoque_fotografar() >= 1 as ok \gset
select t.verdade('B6 a vendor still selling past midnight: the sale belongs to yesterday (9 x 2) and the photo says "parcial" while the DEFCON runs',
  (select valor_produtos = 18 and qualidade = 'parcial' and movimentos_dia_seguinte = 0 from public.estoque_fotos where user_id = pg_temp.u('c') and dia = t.dia(1)));
select t.verdade('C1 each account reads only its own photos', t.linhas_como('authenticated', pg_temp.u('b'), 'select * from public.estoque_fotos') = (select count(*) from public.estoque_fotos where user_id = pg_temp.u('b')) and (select count(*) from public.estoque_fotos where user_id <> pg_temp.u('b')) > 0);
select t.verdade('C2 the app cannot take photos', t.erro('select public.estoque_fotografar()', 'authenticated', pg_temp.u('a')) like '42501|%');
delete from auth.users where id = pg_temp.u('b');
select t.igual('C3 deleting the account deletes its photos', (select count(*) from public.estoque_fotos where user_id = pg_temp.u('b'))::numeric, 0);
