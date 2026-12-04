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
-- the day's cost follows the stock trigger: down on undo, back on restore
select t.igual('D15 the day cost after the undo (one sale of cost 4 left)', (select cost from public.daily_sales where user_id = :'u' and date = t.dia(0)), 4);

-- OLDER session (not the ledger): the app takes the sale out of the block, the counts and the day;
-- an admin restore gives exactly that back, once
insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal)
values ('00000000-0000-4000-8000-000000000282', :'u', t.dia(0), 100, 1, 'ok', 100);
insert into public.hourly_goal_blocks (id, plan_id, user_id, hour_index, hour_label, target_amount, achieved_amount, valor_pix, approaches_count)
values ('00000000-0000-4000-8000-000000000382', '00000000-0000-4000-8000-000000000282', :'u', 0, '08:00', 100, 10, 10, 1);
-- state as the app leaves it after undoing a2 (only a1 left); the earlier D8 restore had already given a2 back
insert into public.challenge_blocks (session_id, user_id, block_index, approaches_count, sales_count)
values ('00000000-0000-4000-8000-000000000182', :'u', 0, 1, 1)
on conflict (session_id, block_index) do update set approaches_count = 1, sales_count = 1;
update public.challenge_sessions set total_sold = 10 where id = '00000000-0000-4000-8000-000000000182';
update public.daily_sales set pix_sales = 10, total_profit = 10 where user_id = :'u' and date = t.dia(0);
-- (the sale a2 was undone above and the app already took it out: block/day/session show only a1)
select set_config('teste.admin', 'on', false);
select t.verdade('D16 restore in an older session', public.defcon_venda_restaurar('00000000-0000-4000-8000-0000000000a2') ->> 'motivo' = 'restaurada');
select t.verdade('D17 ... the block gets exactly the sale back (Pix 20, achieved 20, 2 approaches)',
  (select valor_pix = 20 and achieved_amount = 20 and approaches_count = 2 from public.hourly_goal_blocks where id = '00000000-0000-4000-8000-000000000382'));
select t.verdade('D18 ... sales count and conversion: 2 sales, 2 approaches',
  (select sales_count = 2 and approaches_count = 2 from public.challenge_blocks where session_id = '00000000-0000-4000-8000-000000000182' and block_index = 0));
select t.igual('D19 ... the session total', (select total_sold from public.challenge_sessions where id = '00000000-0000-4000-8000-000000000182'), 20);
select t.verdade('D20 ... the day: Pix 20, revenue 20, cost 8', (select pix_sales = 20 and total_profit = 20 and cost = 8 from public.daily_sales where user_id = :'u' and date = t.dia(0)));
select t.verdade('D21 restoring again changes nothing', public.defcon_venda_restaurar('00000000-0000-4000-8000-0000000000a2') ->> 'motivo' = 'ja_restaurada');
select t.verdade('D22 ... no duplicated sale, revenue or stock',
  (select count(*) = 2 from public.defcon_sales where session_id = '00000000-0000-4000-8000-000000000182')
  and (select total_profit = 20 from public.daily_sales where user_id = :'u' and date = t.dia(0))
  and (select stock_quantity = 8 from public.products where id = '00000000-0000-4000-8000-000000000082'));
select set_config('teste.admin', 'off', false);

-- LEDGER session: undo + restore, the server derives every total from the sales
insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at, totais_servidor)
values ('00000000-0000-4000-8000-000000000482', :'u', t.dia(1), 'active', 100, 0, now() - interval '1 day', false);
begin;
select set_config('vant.recalculando', '1', true);  -- fixture only: mark it as a server-total (ledger) session
update public.challenge_sessions set totais_servidor = true where id = '00000000-0000-4000-8000-000000000482';
commit;
insert into public.defcon_sales (id, user_id, session_id, block_index, amount, method)
values ('00000000-0000-4000-8000-0000000000b1', :'u', '00000000-0000-4000-8000-000000000482', 0, 15, 'dinheiro'),
       ('00000000-0000-4000-8000-0000000000b2', :'u', '00000000-0000-4000-8000-000000000482', 0, 25, 'cartao');
delete from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000b2';
select t.igual('D23 ledger: the undo lowers the session total', (select total_sold from public.challenge_sessions where id = '00000000-0000-4000-8000-000000000482'), 15);
select set_config('teste.admin', 'on', false);
select public.defcon_venda_restaurar('00000000-0000-4000-8000-0000000000b2');
select set_config('teste.admin', 'off', false);
select t.igual('D24 ledger: the restore brings it back once (no manual add on top)', (select total_sold from public.challenge_sessions where id = '00000000-0000-4000-8000-000000000482'), 40);
select t.verdade('D25 ledger: 2 sales in the block counters', (select sales_count = 2 from public.challenge_blocks where session_id = '00000000-0000-4000-8000-000000000482' and block_index = 0));

-- isolation: another seller reads none of this seller's audit
select t.vendedor('Outro') as o \gset
set role authenticated;
select set_config('request.jwt.claim.sub', :'o', false);
select count(*) as viu_outro from public.defcon_vendas_desfeitas \gset
select set_config('request.jwt.claim.sub', :'u', false);
select count(*) as viu_dono from public.defcon_vendas_desfeitas \gset
reset role;
select set_config('request.jwt.claim.sub', '', false);
select set_config('request.jwt.claims', '', false);
select t.igual('D26 another account sees none of the audit', :viu_outro, 0);
select t.verdade('D27 the owner sees his own', :viu_dono > 0);

-- atomic: if the audit copy fails, the sale is NOT deleted (same transaction)
alter table public.defcon_vendas_desfeitas add constraint teste_falha check (false) not valid;
do $$ begin
  begin delete from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000b1'; exception when check_violation then null; end;
end $$;
alter table public.defcon_vendas_desfeitas drop constraint teste_falha;
select t.verdade('D28 audit failed -> the sale is still there (never lost)', exists (select 1 from public.defcon_sales where id = '00000000-0000-4000-8000-0000000000b1'));

-- account deletion (LGPD): its audit goes with it and the deletion does not fail
delete from auth.users where id = :'u';
select t.igual('D14 deleting the account removes its audit', (select count(*) from public.defcon_vendas_desfeitas where user_id = :'u'), 0);
