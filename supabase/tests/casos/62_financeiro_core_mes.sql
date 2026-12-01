-- VANT Financial Core, Entrega 1 (Rick, 28/11/2026): one read-only monthly result, four profiles.
-- Fictional data, all on today's date (Brasília).
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('fc-' || p)::uuid $$;
create or replace function pg_temp.f(p text) returns jsonb language sql stable as $$ select public.financeiro_mes_de(pg_temp.u(p), t.dia(0)) $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['a','b','c','d','inc','hist','misc','fora']) x on conflict do nothing;

-- B (no bank, products): Rick's example. R$ 500 buys 100 units at R$ 5 (with the old "lançar no
-- custo do dia" on), 60 sold at R$ 20.
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('pb'), pg_temp.u('b'), 'Cremo', 0, 20, 0);
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.u('b'), 'produto', pg_temp.u('pb'), 100, 500, true);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.u('b'), 20, 'pix', pg_temp.u('pb'), 1 from generate_series(1, 60);
select t.igual('B1 example: faturamento R$ 1.200', (pg_temp.f('b') ->> 'faturamento')::numeric, 1200);
select t.igual('B2 example: CMV R$ 300 (60 x R$ 5, the cost frozen at each sale)', (pg_temp.f('b') ->> 'cmv')::numeric, 300);
select t.igual('B3 example: lucro bruto R$ 900', (pg_temp.f('b') ->> 'lucro_bruto')::numeric, 900);
select t.igual('B4 example: estoque restante R$ 200', (pg_temp.f('b') ->> 'estoque')::numeric, 200);
select t.verdade('B5 the R$ 500 purchase is NOT taken again from the profit, although the old "custo do dia" holds R$ 800',
  (pg_temp.f('b') ->> 'lucro_operacional')::numeric = 900
  and (select sum(cost) from public.daily_sales where user_id = pg_temp.u('b')) = 800);
select t.verdade('B6 every sale has a cost: completo, margem 75%',
  pg_temp.f('b') ->> 'status' = 'completo' and (pg_temp.f('b') ->> 'margem')::numeric = 75);

-- A (bank, products): the same sales, plus the bank: the R$ 500 paid to the supplier, R$ 30 of
-- fuel for work, R$ 1.250 of Pix received. Same logic: same result.
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('pa'), pg_temp.u('a'), 'Cremo', 0, 20, 0);
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia)
values (pg_temp.u('a'), 'produto', pg_temp.u('pa'), 100, 500, false);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.u('a'), 20, 'pix', pg_temp.u('pa'), 1 from generate_series(1, 60);
insert into public.extrato_lancamentos (user_id, data, descricao, descricao_norm, valor, tipo, categoria, esfera) values
  (pg_temp.u('a'), t.dia(0), 'FORNECEDOR', 'fornecedor', -500, 'saida', 'mercadoria', 'corre'),
  (pg_temp.u('a'), t.dia(0), 'POSTO', 'posto', -30, 'saida', 'combustivel', 'corre'),
  (pg_temp.u('a'), t.dia(0), 'PIX', 'pix', 1250, 'entrada', 'pix_recebido', 'corre'),
  (pg_temp.u('a'), t.dia(0), 'MINHA CONTA', 'minha conta', -400, 'saida', 'transferencia_propria', 'corre');
update public.extrato_lancamentos set movimento = 'entre_contas' where user_id = pg_temp.u('a') and categoria = 'transferencia_propria';
-- E5: the bank counts from the day it was connected
select t.conexao(pg_temp.u('a'), 'Nubank', now() - interval '30 days') is not null as ok \gset
select t.verdade('A1 bank + products gives the same faturamento and CMV as without bank; the profit differs only by the R$ 30 of work fuel (E5)',
  (pg_temp.f('a') ->> 'faturamento') = (pg_temp.f('b') ->> 'faturamento') and (pg_temp.f('a') ->> 'cmv') = (pg_temp.f('b') ->> 'cmv')
  and (pg_temp.f('a') ->> 'lucro_operacional')::numeric = (pg_temp.f('b') ->> 'lucro_operacional')::numeric - 30);
select t.verdade('A2 a bank entry is never a sale (R$ 1.250 of Pix received does not change the faturamento)', (pg_temp.f('a') ->> 'faturamento')::numeric = 1200);
select t.verdade('A3 the supplier payment and the registered purchase are ONE purchase of R$ 500, outside the profit (E5)',
  (pg_temp.f('a') -> 'compras' ->> 'total')::numeric = 500 and (pg_temp.f('a') -> 'compras' ->> 'juntadas')::int = 1);
select t.verdade('A4 work fuel in the bank (classified "corre") is now an operating expense (E5)',
  (pg_temp.f('a') ->> 'despesas_operacionais')::numeric = 30 and (pg_temp.f('a') -> 'despesas' ->> 'transporte')::numeric = 30);
select t.verdade('A5 a transfer between own accounts is neither a purchase nor an expense',
  (pg_temp.f('a') -> 'compras' ->> 'total')::numeric = 500 and (pg_temp.f('a') ->> 'despesas_operacionais')::numeric = 30);

-- C (bank, no products): 10 sales of R$ 15, bank shows R$ 80 of merchandise.
insert into public.defcon_sales (user_id, amount, method) select pg_temp.u('c'), 15, 'dinheiro' from generate_series(1, 10);
insert into public.extrato_lancamentos (user_id, data, descricao, descricao_norm, valor, tipo, categoria, esfera)
values (pg_temp.u('c'), t.dia(0), 'ATACADO', 'atacado', -80, 'saida', 'mercadoria', 'corre');
-- 30/11 (fluxo simplificado): "sem_custos" became "incompleto"; a bank purchase is never an estimate of the CMV
select t.verdade('C1 no cost known: "incompleto", no margin, the whole faturamento marked as without cost',
  pg_temp.f('c') ->> 'status' = 'incompleto' and pg_temp.f('c') -> 'margem' = 'null'::jsonb
  and (pg_temp.f('c') ->> 'faturamento_sem_custo')::numeric = 150 and (pg_temp.f('c') -> 'sem_custo' ->> 'sem_produto')::numeric = 150);
select t.igual('C2 the merchandise bought in the bank never becomes the CMV', (pg_temp.f('c') ->> 'cmv')::numeric, 0);

-- D (no bank, no products): same sales, R$ 20 of transport and R$ 50 of "Mercadoria" by hand.
insert into public.defcon_sales (user_id, amount, method) select pg_temp.u('d'), 15, 'dinheiro' from generate_series(1, 10);
insert into public.personal_expenses (user_id, category, name, amount, date) values
  (pg_temp.u('d'), 'Transporte', 'Ônibus', 20, t.dia(0)), (pg_temp.u('d'), 'Mercadoria', 'Atacado', 50, t.dia(0));
select t.igual('D1 transport is an operating expense', (pg_temp.f('d') ->> 'despesas_operacionais')::numeric, 20);
select t.igual('D2 "Mercadoria" typed by hand is a purchase, not an expense', (pg_temp.f('d') -> 'compras' ->> 'manuais')::numeric, 50);
-- 30/11 (fluxo simplificado, Rick): a seller without automatic cost may use the merchandise bought as the
-- ESTIMATE of the period: estimado, CMV 50, profit 150 - 50 - 20 = 80
select t.verdade('D3 no automatic cost, merchandise typed: estimado by the purchase (CMV 50, profit 80), never "completo"',
  pg_temp.f('d') ->> 'status' = 'estimado' and (pg_temp.f('d') ->> 'cmv')::numeric = 50 and (pg_temp.f('d') ->> 'lucro_operacional')::numeric = 80);

-- Incomplete: one sale with cost, one without product, one product without cost.
insert into public.products (id, user_id, name, cost, sale_price) values (pg_temp.u('pi1'), pg_temp.u('inc'), 'Com custo', 4, 10), (pg_temp.u('pi2'), pg_temp.u('inc'), 'Sem custo', 0, 10);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) values
  (pg_temp.u('inc'), 10, 'pix', pg_temp.u('pi1'), 1), (pg_temp.u('inc'), 10, 'pix', null, 1), (pg_temp.u('inc'), 10, 'pix', pg_temp.u('pi2'), 1);
select t.verdade('E1 a sale without cost makes the month "incompleto": no average applied, no total margin',
  pg_temp.f('inc') ->> 'status' = 'incompleto' and (pg_temp.f('inc') ->> 'cmv')::numeric = 4 and pg_temp.f('inc') -> 'margem' = 'null'::jsonb);
select t.verdade('E2 the unknown part is split: without product R$ 10, product without cost R$ 10',
  (pg_temp.f('inc') -> 'sem_custo' ->> 'sem_produto')::numeric = 10 and (pg_temp.f('inc') -> 'sem_custo' ->> 'produto_sem_custo')::numeric = 10);
select t.igual('E3 the margin of the sales that have a cost is shown on its own (60%)', (pg_temp.f('inc') ->> 'margem_vendas_com_custo')::numeric, 60);
select t.verdade('E4 products registered vs with cost, for the invitation', (pg_temp.f('inc') -> 'produtos') = '{"ativos": 2, "com_custo": 1}'::jsonb);

-- Historical cost: R$ 5, then R$ 6. The first sale keeps R$ 5.
insert into public.products (id, user_id, name, cost, sale_price) values (pg_temp.u('ph'), pg_temp.u('hist'), 'Trufa', 5, 12);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) values (pg_temp.u('hist'), 12, 'pix', pg_temp.u('ph'), 1);
update public.products set cost = 6 where id = pg_temp.u('ph');
insert into public.defcon_sales (user_id, amount, method, product_id, qty) values (pg_temp.u('hist'), 12, 'pix', pg_temp.u('ph'), 1);
select t.igual('F1 a cost change never recalculates past sales (5 + 6, not 6 + 6)', (pg_temp.f('hist') ->> 'cmv')::numeric, 11);

-- Tips, late receipts, ledger corrections, saved day, debts, stock of ingredients.
insert into public.defcon_sales (user_id, amount, method, late) values (pg_temp.u('misc'), 100, 'pix', false), (pg_temp.u('misc'), 5, 'gorjeta', false), (pg_temp.u('misc'), 40, 'pix', true);
insert into public.daily_sales (user_id, date, total_profit, total_debt, tip_sales, transport_cost, food_cost) values (pg_temp.u('misc'), t.dia(0), 90, 25, 5, 7, 3);
insert into public.ingredients (user_id, name, stock_quantity, cost_per_unit) values (pg_temp.u('misc'), 'Leite', 4, 6.5);
insert into public.challenge_sessions (id, user_id, date, daily_goal, status, total_blocks) values (pg_temp.u('s-misc'), pg_temp.u('misc'), t.dia(0), 300, 'active', 2);
insert into public.defcon_ajustes (id, user_id, session_id, block_index, tipo, extra, origem) values (gen_random_uuid(), pg_temp.u('misc'), pg_temp.u('s-misc'), 0, 'valor_manual', 10, 'app');
select t.igual('G1 tips and late receipts of old debts are not faturamento; a ledger correction is (100 + 10)', (pg_temp.f('misc') ->> 'faturamento')::numeric, 110);
select t.igual('G2 a receber comes from what did not fall yet', (pg_temp.f('misc') ->> 'a_receber')::numeric, 25);
select t.igual('G3 transport and food of the day are operating expenses', (pg_temp.f('misc') ->> 'despesas_operacionais')::numeric, 10);
select t.igual('G4 ingredients in stock count as capital in stock', (pg_temp.f('misc') ->> 'estoque')::numeric, 26);
select t.verdade('G5 the saved day (R$ 90) differs from the DEFCON sales (R$ 100): shown, not corrected',
  (pg_temp.f('misc') -> 'divergencia' ->> 'dias')::int = 1 and (select total_profit from public.daily_sales where user_id = pg_temp.u('misc')) = 90);

-- Release and access
insert into public.financeiro_core_contas (user_id) values (pg_temp.u('b'));
select t.logar(pg_temp.u('b'));
select t.verdade('H1 a released account reads its own month', (public.financeiro_mes() ->> 'faturamento')::numeric = 1200);
select t.logar(pg_temp.u('fora'));
select t.verdade('H2 an account not released gets nothing (the app keeps the old card)', public.financeiro_mes() is null);
select t.verdade('H3 the app cannot read another account', t.erro('select public.financeiro_mes_de(''' || pg_temp.u('b') || ''', current_date)', 'authenticated', pg_temp.u('fora')) like '42501|%');
select t.verdade('H4 the app cannot release itself', t.linhas_como('authenticated', pg_temp.u('fora'), 'select * from public.financeiro_core_contas') = -1);
select t.verdade('H5 the calculation is read only (STABLE); the screen call only refreshes the bank-receipt cache (29/11 17:27)',
  (select bool_and(provolatile = 's') from pg_proc where proname in ('financeiro_mes_de', 'financeiro_periodo_de', 'calotes_periodo_de', 'calotes_banco_auto_de'))
  and (select provolatile = 'v' from pg_proc where proname = 'financeiro_mes')
  and position('calotes_banco_atualizar' in (select prosrc from pg_proc where proname = 'financeiro_mes')) > 0
  and (select string_agg(prosrc, '') from pg_proc where proname = 'calotes_banco_atualizar') !~* 'update public\.(daily_sales|calote_baixas|ranking)');
reset role;
