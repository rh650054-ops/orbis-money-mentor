-- VANT Financial Core, Entrega 2 (Rick, 29/11/2026): same logic for any period; a purchase is
-- never counted twice. Fictional data.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('fp-' || p)::uuid $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['lib','velho','fora']) x on conflict do nothing;
insert into public.financeiro_core_contas (user_id) values (pg_temp.u('lib'));

-- A. a released account: R$ 500 buys 100 units (the app sends "lançar no custo do dia" on), 60 sold at R$ 20
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p-lib'), pg_temp.u('lib'), 'Cremo', 0, 20, 0);
insert into public.compras_mercadoria (id, user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.u('c-lib'), pg_temp.u('lib'), 'produto', pg_temp.u('p-lib'), 100, 500, true);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.u('lib'), 20, 'pix', pg_temp.u('p-lib'), 1 from generate_series(1, 60);
select t.verdade('A1 released account: the purchase is no longer added to the day cost (only the CMV of the sales, R$ 300)',
  (select coalesce(sum(cost), 0) from public.daily_sales where user_id = pg_temp.u('lib')) = 300
  and not (select lancar_custo_dia from public.compras_mercadoria where id = pg_temp.u('c-lib')));
select t.verdade('A2 the purchase still feeds the stock and the product cost',
  (select stock_quantity = 40 and cost = 5 from public.products where id = pg_temp.u('p-lib')));
delete from public.compras_mercadoria where id = pg_temp.u('c-lib');
select t.verdade('A3 deleting that purchase takes nothing out of the day cost (it was never there)',
  (select coalesce(sum(cost), 0) from public.daily_sales where user_id = pg_temp.u('lib')) = 300);

-- B. an account not released keeps the old behaviour (nothing changes for customers yet)
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p-velho'), pg_temp.u('velho'), 'Cremo', 0, 20, 0);
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.u('velho'), 'produto', pg_temp.u('p-velho'), 100, 500, true);
select t.igual('B1 not released: the purchase still goes into the day cost, as before',
  (select coalesce(sum(cost), 0) from public.daily_sales where user_id = pg_temp.u('velho')), 500);

-- C. one logic for every period
insert into public.personal_expenses (user_id, category, name, amount, date) values
  (pg_temp.u('lib'), 'Transporte', 'Ônibus', 12, t.dia(0)), (pg_temp.u('lib'), 'Alimentação', 'Marmita', 18, t.dia(0)),
  (pg_temp.u('lib'), 'Outros', 'Sacolas', 5, t.dia(0)), (pg_temp.u('lib'), 'Mercadoria', 'Atacado', 90, t.dia(0));
update public.daily_sales set transport_cost = 8, food_cost = 2 where user_id = pg_temp.u('lib') and date = t.dia(0);
select public.financeiro_periodo_de(pg_temp.u('lib'), t.dia(0), t.dia(0)) as dia \gset
select t.verdade('C1 a day: faturamento 1.200, CMV 300, purchases outside the profit',
  (:'dia'::jsonb ->> 'faturamento')::numeric = 1200 and (:'dia'::jsonb ->> 'cmv')::numeric = 300 and (:'dia'::jsonb -> 'compras' ->> 'manuais')::numeric = 90);
select t.verdade('C2 operating expenses split: transporte 20, alimentação 20, outros 5 (total 45)',
  (:'dia'::jsonb -> 'despesas') = '{"transporte": 20, "alimentacao": 20, "outros": 5}'::jsonb and (:'dia'::jsonb ->> 'despesas_operacionais')::numeric = 45);
select t.igual('C3 lucro operacional = 1.200 − 300 − 45', (:'dia'::jsonb ->> 'lucro_operacional')::numeric, 855);
select t.verdade('C4 the month and the period covering the month give the same numbers',
  (public.financeiro_mes_de(pg_temp.u('lib'), t.dia(0)) - 'mes')
  = public.financeiro_periodo_de(pg_temp.u('lib'), date_trunc('month', t.dia(0))::date, (date_trunc('month', t.dia(0)) + interval '1 month - 1 day')::date));
select t.igual('C5 a week around today counts the same sales as the day', (public.financeiro_periodo_de(pg_temp.u('lib'), t.dia(6), t.dia(0)) ->> 'faturamento')::numeric, 1200);
select t.verdade('C6 a period with no sales is "sem_vendas"', public.financeiro_periodo_de(pg_temp.u('lib'), t.dia(60), t.dia(50)) ->> 'status' = 'sem_vendas');
select t.verdade('C7 a reversed or too long period is refused',
  t.erro('select public.financeiro_periodo_de(''' || pg_temp.u('lib') || ''', current_date, current_date - 1)') like '%periodo_invalido%'
  and t.erro('select public.financeiro_periodo_de(''' || pg_temp.u('lib') || ''', current_date - 500, current_date)') like '%periodo_invalido%');

-- D. access
select t.logar(pg_temp.u('lib'));
select t.igual('D1 a released account reads its own period', (public.financeiro_periodo(t.dia(0), t.dia(0)) ->> 'faturamento')::numeric, 1200);
select t.logar(pg_temp.u('fora'));
select t.verdade('D2 an account not released gets nothing', public.financeiro_periodo(t.dia(0), t.dia(0)) is null);
select t.verdade('D3 the app cannot read another account''s period',
  t.erro('select public.financeiro_periodo_de(''' || pg_temp.u('lib') || ''', current_date, current_date)', 'authenticated', pg_temp.u('fora')) like '42501|%');
reset role;
