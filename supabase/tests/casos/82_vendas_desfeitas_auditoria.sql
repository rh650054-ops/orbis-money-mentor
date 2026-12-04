-- Undo a sale without losing it (04/12/2026). Fictional data.
\set ON_ERROR_STOP on
\ir ../../migrations/20261204180000_vendas_desfeitas_auditoria.sql
select t.vendedor('Desfaz') as u \gset
select t.conexao(:'u', 'Nubank', t.hora(5, '09:00')) as c \gset
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values ('00000000-0000-4000-8000-000000000082', :'u', 'Batida', 4, 10, 10);
insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at)
values ('00000000-0000-4000-8000-000000000182', :'u', t.dia(0), 'active', 100, 0, now() - interval '1 hour');
-- two quick legitimate sales of the same value: two sales, two ids
insert into public.defcon_sales (id, user_id, session_id, block_index, amount, method, product_id, qty)
values ('00000000-0000-4000-8000-0000000000a1', :'u', '00000000-0000-4000-8000-000000000182', 0, 10, 'pix', '00000000-0000-4000-8000-000000000082', 1),
       ('00000000-0000-4000-8000-0000000000a2', :'u', '00000000-0000-4000-8000-000000000182', 0, 10, 'pix', '00000000-0000-4000-8000-000000000082', 1);
select t.pix(:'c', now() - interval '30 minutes', 10, 'CLIENTE PIX');
select t.igual('D0 two sales took two units of stock', (select stock_quantity from public.products where id = '00000000-0000-4000-8000-000000000082'), 8);

-- undo exactly the last one
delete from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000a2';
select t.verdade('D1 the undone sale is kept whole in the audit (not a definitive deletion)',
  (select linha ->> 'amount' = '10' and linha ->> 'method' = 'pix' and desfeita_em is not null from public.defcon_vendas_desfeitas where id = '00000000-0000-4000-8000-0000000000a2'));
select t.verdade('D2 the other sale of the same value stays', exists (select 1 from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000a1'));
select t.igual('D3 the stock of the undone sale comes back', (select stock_quantity from public.products where id = '00000000-0000-4000-8000-000000000082'), 9);
select t.igual('D4 the bank entry is never touched', (select count(*) from public.auto_detected_sales where user_id = :'u'), 1);
-- undo the same operation again (a repeated request): nothing more happens
delete from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000a2';
select t.igual('D5 undoing twice records once', (select count(*) from public.defcon_vendas_desfeitas where user_id = :'u'), 1);
select t.igual('D6 ... and does not return the stock twice', (select stock_quantity from public.products where id = '00000000-0000-4000-8000-000000000082'), 9);

-- restore (support): only an admin, exactly as it was, once
select set_config('request.jwt.claims', json_build_object('sub', :'u', 'role', 'authenticated')::text, false);
select t.verdade('D7 a seller cannot restore by himself', t.erro($$select public.defcon_venda_restaurar('00000000-0000-4000-8000-0000000000a2')$$) like '%apenas admin%');
select set_config('teste.admin', 'on', false);
select t.verdade('D8 an admin restores it', public.defcon_venda_restaurar('00000000-0000-4000-8000-0000000000a2') ->> 'motivo' = 'restaurada');
select t.verdade('D9 ... exactly as it was', (select amount = 10 and method = 'pix' and qty = 1 from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000a2'));
select t.igual('D10 ... the stock is taken again', (select stock_quantity from public.products where id = '00000000-0000-4000-8000-000000000082'), 8);
select t.verdade('D11 restoring twice does nothing', public.defcon_venda_restaurar('00000000-0000-4000-8000-0000000000a2') ->> 'motivo' = 'ja_restaurada');
select set_config('teste.admin', 'off', false);
-- deleted again after the restore: the audit is updated, still one row
delete from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000a2';
select t.verdade('D12 undone again after a restore: one audit row, open again', (select count(*) = 1 and bool_and(restaurada_em is null) from public.defcon_vendas_desfeitas where user_id = :'u'));
select t.verdade('D13 app users read only their own audit and cannot write it',
  has_table_privilege('authenticated', 'public.defcon_vendas_desfeitas', 'select') and not has_table_privilege('authenticated', 'public.defcon_vendas_desfeitas', 'insert'));
select set_config('request.jwt.claims', '', false);
-- account deletion (LGPD): its audit goes with it and the deletion does not fail
delete from auth.users where id = :'u';
select t.igual('D14 deleting the account removes its audit', (select count(*) from public.defcon_vendas_desfeitas where user_id = :'u'), 0);
