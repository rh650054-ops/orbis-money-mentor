-- Close of the day's costs (04/12/2026, Rick): the remaining scenarios of the end-screen step.
-- Fictional seller, released in the Financial Core. Batida has a cost (R$ 4), Picolé has none.
\set ON_ERROR_STOP on
select t.vendedor('Fecha Teste') as u \gset
insert into public.financeiro_core_contas (user_id) values (:'u');
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity, custo_origem) values
  ('00000000-0000-4000-8000-000000000841', :'u', 'Batida', 4, 10, 30, 'manual'),
  ('00000000-0000-4000-8000-000000000842', :'u', 'Picolé', 0, 5, 30, null);
insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at, ended_at)
values ('00000000-0000-4000-8000-000000000843', :'u', t.dia(0), 'completed', 100, 0, now() - interval '3 hours', now() - interval '1 hour');
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial, qty_sold)
values (:'u', t.dia(0), '00000000-0000-4000-8000-000000000841', 'Batida', 20, 0);
-- by product, one sale per method; two sales by value only; a late Pix of an older sale; a tip
insert into public.defcon_sales (id, user_id, session_id, block_index, amount, method, product_id, qty, late) values
  ('00000000-0000-4000-8000-0000000008a1', :'u', '00000000-0000-4000-8000-000000000843', 0, 10, 'dinheiro', '00000000-0000-4000-8000-000000000841', 1, false),
  ('00000000-0000-4000-8000-0000000008a2', :'u', '00000000-0000-4000-8000-000000000843', 0, 10, 'pix',      '00000000-0000-4000-8000-000000000841', 1, false),
  ('00000000-0000-4000-8000-0000000008a3', :'u', '00000000-0000-4000-8000-000000000843', 0, 10, 'cartao',   '00000000-0000-4000-8000-000000000841', 1, false),
  ('00000000-0000-4000-8000-0000000008a4', :'u', '00000000-0000-4000-8000-000000000843', 0, 10, 'pix', null, 1, false),
  ('00000000-0000-4000-8000-0000000008a5', :'u', '00000000-0000-4000-8000-000000000843', 0, 10, 'dinheiro', null, 1, false),
  ('00000000-0000-4000-8000-0000000008a6', :'u', '00000000-0000-4000-8000-000000000843', 0, 15, 'pix', null, 1, true),
  ('00000000-0000-4000-8000-0000000008a7', :'u', '00000000-0000-4000-8000-000000000843', 0, 5, 'gorjeta', null, 1, false);
select t.logar(:'u');
select public.fechamento_custos_do_dia(t.dia(0)) as e \gset
select t.igual('K1 cash, Pix and card sales by product carry their cost: 3 x 4 = 12', (:'e'::jsonb ->> 'cmv_vendas')::numeric, 12);
select t.verdade('K2 only the 2 sales by value ask for a cost (the late Pix and the tip are not sales of the day)',
  (:'e'::jsonb -> 'vendas_sem_produto' ->> 'n')::int = 2 and (:'e'::jsonb -> 'vendas_sem_produto' ->> 'valor')::numeric = 20);
select t.verdade('K3 unknown cost is not zero: incompleto', (:'e'::jsonb ->> 'selo') = 'incompleto' and not (:'e'::jsonb ->> 'coberto')::boolean);

-- an undone sale leaves the close: one by value and one by product
delete from public.defcon_sales where id in ('00000000-0000-4000-8000-0000000008a5', '00000000-0000-4000-8000-0000000008a3');
select public.fechamento_custos_do_dia(t.dia(0)) as e \gset
select t.igual('K4 undone sale by product: its cost leaves the day (8)', (:'e'::jsonb ->> 'cmv_vendas')::numeric, 8);
select t.igual('K5 undone sale by value: one left without cost (10)', (:'e'::jsonb -> 'vendas_sem_produto' ->> 'valor')::numeric, 10);
select t.igual('K6 ... and its stock came back (30 - 3 + 1 = 28)', (select stock_quantity from public.products where id = '00000000-0000-4000-8000-000000000841'), 28);

-- manual close: 15 Batidas left of the 20 -> 5 sold, 2 by product: 3 completed at R$ 4
select (public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(jsonb_build_object('product_id', '00000000-0000-4000-8000-000000000841', 'sobraram', 15, 'perdas', 0)), false, null)) as s \gset
select t.igual('K7 the close writes fechamento_custos: 3 x 4 = 12 completed', (select valor from public.fechamento_custos where user_id = :'u' and dia = t.dia(0) and tipo = 'cmv_produto'), 12);
select t.verdade('K8 every Carga item answered: covered', (:'s'::jsonb ->> 'coberto')::boolean);
-- repeated attempts: the same answers again never duplicate
select public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(jsonb_build_object('product_id', '00000000-0000-4000-8000-000000000841', 'sobraram', 15, 'perdas', 0)), false, null);
select public.fechamento_custos_salvar(t.dia(0), 'quantidade', jsonb_build_array(jsonb_build_object('product_id', '00000000-0000-4000-8000-000000000841', 'sobraram', 15, 'perdas', 0)), false, null);
select t.verdade('K9 three attempts, one row, same value', (select count(*) = 1 and sum(valor) = 12 from public.fechamento_custos where user_id = :'u' and dia = t.dia(0)));

-- the day reopened (one more hour): a new Picolé sale with no cost -> asks again, never assumed
insert into public.defcon_sales (user_id, session_id, block_index, amount, method, product_id, qty)
values (:'u', '00000000-0000-4000-8000-000000000843', 1, 5, 'pix', '00000000-0000-4000-8000-000000000842', 1);
select public.fechamento_custos_do_dia(t.dia(0)) as e \gset
select t.verdade('K10 reopened day with a sale of a product without cost: incompleto again', not (:'e'::jsonb ->> 'coberto')::boolean and (:'e'::jsonb ->> 'vendas_produto_sem_custo')::numeric = 5);
select t.igual('K11 ... the saved answer is kept', (select count(*) from public.fechamento_custos where user_id = :'u' and dia = t.dia(0) and tipo = 'cmv_produto'), 1);

-- AUTOMATIC close (abandoned session, yesterday): the step never ran, the cost stays pending...
insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at, ended_at)
values ('00000000-0000-4000-8000-000000000844', :'u', t.dia(1), 'abandoned', 100, 0, now() - interval '1 day 3 hours', now() - interval '1 day');
insert into public.defcon_sales (user_id, session_id, block_index, amount, method, created_at)
values (:'u', '00000000-0000-4000-8000-000000000844', 0, 40, 'dinheiro', now() - interval '1 day 2 hours');
select t.verdade('K12 automatic close: the day stays pending (incompleto), never zero cost',
  (public.fechamento_custos_do_dia(t.dia(1)) ->> 'selo') = 'incompleto');
-- ...and the seller completes it later (Completar custos): the cost of what he sold, R$ 16
select public.fechamento_custos_salvar(t.dia(1), 'custo_manual', '[]'::jsonb, false, 16) as s \gset
select t.verdade('K13 completed later: covered, cost 16 written for that day', (:'s'::jsonb ->> 'coberto')::boolean
  and (select valor from public.fechamento_custos where user_id = :'u' and dia = t.dia(1) and tipo = 'custo_manual') = 16);
select t.verdade('K14 the profit of that day appears in the Core (40 - 16 = 24)',
  (public.financeiro_periodo_de(:'u', t.dia(1), t.dia(1)) ->> 'status') in ('completo', 'estimado')
  and (public.financeiro_periodo_de(:'u', t.dia(1), t.dia(1)) ->> 'cmv')::numeric = 16);
-- an account not released never writes
select t.vendedor('Nao Liberada') as nl \gset
select t.logar(:'nl');
select t.verdade('K15 account not released: the step does not exist (null) and saving writes nothing',
  public.fechamento_custos_do_dia(t.dia(0)) is null and public.fechamento_custos_salvar(t.dia(0), 'custo_manual', '[]'::jsonb, false, 10) is null
  and not exists (select 1 from public.fechamento_custos where user_id = :'nl'));
