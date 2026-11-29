-- VANT Financial Core E7 (Rick, 29/11/2026): pending, received and confirmed loss. Fictional
-- seller "Cal": R$ 200 sold yesterday by Pix (product cost R$ 50), R$ 50 of it never came in.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('e7-' || p)::uuid $$;
create or replace function pg_temp.f(p_de int, p_ate int) returns jsonb language sql stable as $$
  select public.financeiro_periodo_de(pg_temp.u('cal'), t.dia(p_de), t.dia(p_ate)) $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['cal','ana']) x on conflict do nothing;
insert into public.financeiro_core_contas (user_id) values (pg_temp.u('cal'));
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p'), pg_temp.u('cal'), 'Cremo', 5, 20, 100);
insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at, ended_at)
values (pg_temp.u('s'), pg_temp.u('cal'), t.dia(1), 'completed', 100, 200, t.hora(1, '10:00'), t.hora(1, '18:00'));
insert into public.defcon_sales (user_id, session_id, amount, method, product_id, qty, created_at)
select pg_temp.u('cal'), pg_temp.u('s'), 20, 'pix', pg_temp.u('p'), 1, t.hora(1, '12:00') from generate_series(1, 10);
insert into public.daily_sales (user_id, date, total_profit, pix_sales, total_debt) values (pg_temp.u('cal'), t.dia(1), 150, 150, 50)
  on conflict (user_id, date) do update set total_profit = 150, pix_sales = 150, total_debt = 50;
insert into public.daily_sales (user_id, date, total_debt) values (pg_temp.u('ana'), t.dia(1), 30);

select t.verdade('A1 pending is not a loss: Vendeu 200, A receber 50, profit 200 − 50 = 150, nothing lost',
  (pg_temp.f(1, 1) ->> 'faturamento')::numeric = 200 and (pg_temp.f(1, 1) ->> 'a_receber')::numeric = 50
  and (pg_temp.f(1, 1) -> 'resultados' ->> 'apurado')::numeric = 150 and (pg_temp.f(1, 1) -> 'calotes' ->> 'perdas')::numeric = 0);

select t.verdade('A2 cash of that day is what came in (200 sold − 50 not received = 150), not the 200 tapped',
  (pg_temp.f(1, 1) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 150);

select t.logar(pg_temp.u('cal'));
select public.calote_baixar(t.dia(1), 'perda', 50) as perda \gset
reset role;
select t.verdade('B1 "Não vai pagar" today: the loss enters TODAY''s profit once (−50); yesterday stays as it was',
  (pg_temp.f(0, 0) -> 'resultados' ->> 'apurado')::numeric = -50 and (pg_temp.f(1, 1) -> 'resultados' ->> 'apurado')::numeric = 150
  and (pg_temp.f(1, 0) -> 'resultados' ->> 'apurado')::numeric = 100);
select t.verdade('B2 nothing pending any more, revenue unchanged (200)',
  (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 0 and (pg_temp.f(1, 0) ->> 'faturamento')::numeric = 200);
select t.verdade('B3 a second loss on the same day is refused (never taken twice)',
  t.erro('select public.calote_baixar(''' || t.dia(1) || ''', ''perda'', 10)', 'authenticated', pg_temp.u('cal')) like '%valor_invalido%');

select t.logar(pg_temp.u('cal'));
select public.calote_baixar(t.dia(1), 'recebido', 20) as receb \gset
reset role;
select t.verdade('C1 R$ 20 came in after the loss: the loss is reversed by 20 (profit 100 + 20 = 120 over both days), revenue still 200',
  (pg_temp.f(1, 0) -> 'resultados' ->> 'apurado')::numeric = 120 and (pg_temp.f(1, 0) -> 'calotes' ->> 'recuperado')::numeric = 20
  and (pg_temp.f(1, 0) ->> 'faturamento')::numeric = 200);
select t.verdade('C2 the cash moves on the receipt date (today: + R$ 20), never as a new sale',
  (pg_temp.f(0, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 20 and (pg_temp.f(0, 0) ->> 'faturamento')::numeric = 0);
select t.verdade('C3 over both days the money is counted once: 150 at the close + 20 later = 170',
  (pg_temp.f(1, 0) -> 'resultados' -> 'caixa' ->> 'recebido')::numeric = 170);

select t.logar(pg_temp.u('cal'));
select public.calote_desfazer(:'perda') as ok \gset
reset role;
select t.verdade('D1 undo the loss: no loss, R$ 30 pending again, profit back to 150 (the R$ 20 received is cash, not revenue)',
  (pg_temp.f(1, 0) -> 'calotes' ->> 'perdas')::numeric = 0 and (pg_temp.f(1, 0) ->> 'a_receber')::numeric = 30
  and (pg_temp.f(1, 0) -> 'resultados' ->> 'apurado')::numeric = 150);
select t.verdade('D2 the undone event is kept (history), the original amount is never changed',
  (select desfeito_em is not null from public.calote_baixas where id = :'perda')
  and (select total_debt from public.daily_sales where user_id = pg_temp.u('cal') and date = t.dia(1)) = 50);
select t.verdade('D3 receiving more than was owed is refused',
  t.erro('select public.calote_baixar(''' || t.dia(1) || ''', ''recebido'', 31)', 'authenticated', pg_temp.u('cal')) like '%valor_invalido%');
select t.logar(pg_temp.u('cal'));
select jsonb_array_length(public.calotes_pendentes(t.dia(30))) as n, (public.calotes_pendentes(t.dia(30)) -> 0 ->> 'pendente')::numeric as pend \gset
reset role;
select t.verdade('D4 the app lists the day with what is still pending', :n = 1 and :pend = 30);

select t.verdade('E1 an account not released cannot settle anything',
  t.erro('select public.calote_baixar(''' || t.dia(1) || ''', ''recebido'', 10)', 'authenticated', pg_temp.u('ana')) like '42501|%');
select t.verdade('E2 nobody undoes another account''s event',
  t.erro('select public.calote_desfazer(''' || :'receb' || ''')', 'authenticated', pg_temp.u('ana')) like 'ok%'
  or (select desfeito_em is null from public.calote_baixas where id = :'receb'));
select t.verdade('E3 the app cannot call the internals',
  t.erro('select public.calotes_periodo_de(''' || pg_temp.u('cal') || ''', current_date, current_date)', 'authenticated', pg_temp.u('cal')) like '42501|%');
