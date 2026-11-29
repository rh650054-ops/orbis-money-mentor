-- VANT Financial Core (Rick, 29/11/2026 17:27): with Open Finance the Pix that arrives after the
-- DEFCON and before the next journey completes the day by itself; no manual "Recebi". Fictional
-- seller "Cal": R$ 100 sold yesterday by Pix, R$ 50 did not come in at the close; the bank later shows
-- R$ 30 of it. The bank reading itself (relatorio_calote_banco, already in production) is stubbed here.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('e7b-' || p)::uuid $$;
create or replace function pg_temp.f(p_de int, p_ate int) returns jsonb language sql stable as $$
  select public.financeiro_periodo_de(pg_temp.u('cal'), t.dia(p_de), t.dia(p_ate)) $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['cal','sem']) x on conflict do nothing;
insert into public.financeiro_core_contas (user_id) values (pg_temp.u('cal')), (pg_temp.u('sem'));
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p'), pg_temp.u('cal'), 'Cremo', 5, 20, 100);
insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at, ended_at)
values (pg_temp.u('s'), pg_temp.u('cal'), t.dia(1), 'completed', 100, 100, t.hora(1, '10:00'), t.hora(1, '18:00'));
insert into public.defcon_sales (user_id, session_id, amount, method, product_id, qty, created_at)
select pg_temp.u('cal'), pg_temp.u('s'), 20, 'pix', pg_temp.u('p'), 1, t.hora(1, '12:00') from generate_series(1, 5);
insert into public.daily_sales (user_id, date, total_profit, pix_sales, total_debt) values (pg_temp.u('cal'), t.dia(1), 50, 50, 50), (pg_temp.u('sem'), t.dia(1), 0, 0, 40)
  on conflict (user_id, date) do update set total_profit = excluded.total_profit, pix_sales = excluded.pix_sales, total_debt = excluded.total_debt;

select t.verdade('A0 before the bank shows anything: A receber 50, cash 50',
  (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 50 and (pg_temp.f(1, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 50);

-- the bank reading: R$ 30 came in after yesterday's DEFCON, before today's journey (only "cal" has a bank)
create or replace function public.calote_banco_de(p_user uuid, p_de date, p_ate date) returns table(dia date, recuperado numeric, n integer)
language sql stable as $$ select t.dia(1), 30::numeric, 1 where p_user = md5('e7b-cal')::uuid and t.dia(1) between p_de and p_ate $$;
select t.verdade('A0b the reading is cached: until the screen refreshes it, nothing changes',
  (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 50);
-- opening the Resumo (financeiro_mes / financeiro_periodo) refreshes it
select t.logar(pg_temp.u('cal'));
select public.financeiro_periodo(t.dia(1), t.dia(0))::text as rpc \gset
reset role;
select t.verdade('A0c the screen call refreshes and already answers with the bank receipt (A receber 20)',
  (:'rpc'::jsonb ->> 'a_receber')::numeric = 20);

select t.verdade('A1 with Open Finance the R$ 30 counts by itself: A receber 50 → 20, no tap on "Recebi"',
  (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 20 and (pg_temp.f(1, 0) -> 'calotes' ->> 'recebido_banco')::numeric = 30);
select t.verdade('A2 cash goes up by those R$ 30 (50 + 30 = 80) on the origin day, once',
  (pg_temp.f(1, 1) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 80 and (pg_temp.f(0, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 0
  and (pg_temp.f(1, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 80);
select t.verdade('A3 revenue and profit unchanged: the sale was already counted on its day (no duplicated revenue)',
  (pg_temp.f(1, 0) ->> 'faturamento')::numeric = 100 and (pg_temp.f(1, 0) -> 'calotes' ->> 'perdas')::numeric = 0);
select t.logar(pg_temp.u('cal'));
select public.calotes_pendentes(t.dia(10))::text as pend \gset
reset role;
select t.verdade('A4 the hint to confirm by hand is gone (the money already counts)',
  (:'pend'::jsonb -> 0 ->> 'pendente')::numeric = 20 and (:'pend'::jsonb -> 0 ->> 'banco_depois')::numeric = 0);

select t.verdade('B0 asking to confirm by hand more than is still pending is refused (30 > 20)',
  t.erro('select public.calote_baixar(''' || t.dia(1) || ''', ''recebido'', 30)', 'authenticated', pg_temp.u('cal')) like '%valor_invalido%');
-- a receipt confirmed by hand before this change (from the old hint), for the very same Pix
insert into public.calote_baixas (user_id, dia_origem, tipo, valor, data) values (pg_temp.u('cal'), t.dia(1), 'recebido', 30, t.dia(1));
select t.verdade('B1 an older manual "Recebi R$ 30" for that same Pix is the same money: still 20 pending, cash still 80 (not 110)',
  (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 20 and (pg_temp.f(1, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 80);

select t.logar(pg_temp.u('cal'));
select public.calote_baixar(t.dia(1), 'recebido', 15) as r2 \gset
reset role;
select t.verdade('B2 one more R$ 15 by hand beyond the bank (45 in all): 5 pending, cash 95, today +15',
  (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 5 and (pg_temp.f(1, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 95
  and (pg_temp.f(0, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 15);

select t.logar(pg_temp.u('cal'));
select public.calote_baixar(t.dia(1), 'perda', 5) as l1 \gset
reset role;
select t.verdade('C1 "Não vai pagar" on the last R$ 5: loss 5 once, nothing pending',
  (pg_temp.f(1, 0) -> 'calotes' ->> 'perdas')::numeric = 5 and (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 0);

create function pg_temp.cap10() returns table(auto numeric) language plpgsql as $$
begin update public.daily_sales set total_debt = 10 where user_id = md5('e7b-cal')::uuid and date = t.dia(1);
  return query select a.auto from public.calotes_banco_auto_de(md5('e7b-cal')::uuid) a where a.dia = t.dia(1); end $$;
select t.verdade('C2 the cache keeps the raw reading and caps it by the day at read time (day edited to R$ 10 not received: 10 counted, not 30)',
  (select auto from public.calotes_banco_auto_de(pg_temp.u('cal')) where dia = t.dia(1)) = 30
  and (select count(*) from public.calote_banco_auto where user_id = pg_temp.u('cal')) = 1
  and (select auto from (select x.* from (select 1) z, lateral (select * from pg_temp.cap10()) x) y) = 10);
select t.verdade('D1 a seller without a bank: unchanged, R$ 40 still waits for a manual answer',
  (public.financeiro_periodo_de(pg_temp.u('sem'), t.dia(1), t.dia(0)) ->> 'a_receber')::numeric = 40);
