-- One revenue rule for every writer (04/12/2026). Fictional data.
-- caiu (received for that day's sales) + faltou = vendido; money without a sale is kept apart.
\set ON_ERROR_STOP on
-- the rule applies from 30 days ago in this case (in production: from 04/12/2026)
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;

-- pix_dia_manual as it is in production (04/12): only the manual flag, for an Open Finance seller
create table if not exists public.open_finance_lancado (user_id uuid primary key);
create or replace function public.pix_dia_manual(p_dia date, p_manual boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_manual and not exists (select 1 from public.open_finance_lancado l where l.user_id = auth.uid()) then
    raise exception 'sem_permissao';
  end if;
  update public.daily_sales set pix_manual = p_manual
  where user_id = auth.uid() and date = p_dia;
end $$;

begin;
select t.vendedor('Rec A') as a \gset
insert into public.open_finance_lancado values (:'a');
select t.conexao(:'a', 'Nubank', t.hora(10, '09:00')) as ca \gset
-- A: sold 100 in Pix; the bank shows 100 + 60 that no sale explains
select t.foco(:'a', 1, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(1, '10:00'), 100, 'CLIENTE UM');
select t.pix(:'ca', t.hora(1, '15:00'), 60, 'OUTRA PESSOA');
-- B: sold 100 in Pix; only 70 reached the bank
select t.foco(:'a', 2, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(2, '10:00'), 70, 'CLIENTE DOIS');
-- C: sold 100 tapped as Pix, then the seller said 30 was cash (what AjustarDinheiro writes)
select t.foco(:'a', 3, '08:00', '17:00', 100, 0);
update public.daily_sales set cash_sales = 30, pix_sales = 70, total_profit = 100 where user_id = :'a' and date = t.dia(3);
select t.pix(:'ca', t.hora(3, '10:00'), 100, 'CLIENTE TRES');
-- D: like A, but the seller confirmed the extra was sales
select t.foco(:'a', 4, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(4, '10:00'), 100, 'CLIENTE QUATRO');
select t.pix(:'ca', t.hora(4, '15:00'), 60, 'CLIENTE QUATRO B');
insert into public.banco_excesso_ok (user_id, dia) values (:'a', t.dia(4));
-- H: the seller says the Pix of this day is manual: the bank must not touch it
select t.foco(:'a', 5, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(5, '10:00'), 40, 'CLIENTE CINCO');
commit;
select set_config('request.jwt.claim.sub', :'a', false);
select public.pix_dia_manual(t.dia(5), true);
select public.banco_reconciliar(:'a');

select t.igual('R1 bank above what was sold: revenue stays at what was sold', (select total_profit from public.daily_sales where user_id = :'a' and date = t.dia(1)), 100);
select t.igual('R2 ... and the extra is kept apart, not lost', (select valor from public.banco_excedente_dia where user_id = :'a' and dia = t.dia(1)), 60);
select t.igual('R3 bank below what was sold: the difference is "faltou"', (select total_debt from public.daily_sales where user_id = :'a' and date = t.dia(2)), 30);
select t.verdade('R4 ... and nothing is kept apart', not exists (select 1 from public.banco_excedente_dia where user_id = :'a' and dia = t.dia(2)));
select t.igual('R5 cash adjustment survives the bank: cash 30 + Pix 70 = 100 sold', (select cash_sales + pix_sales from public.daily_sales where user_id = :'a' and date = t.dia(3)), 100);
select t.igual('R6 ... the Pix the seller moved to cash is not counted twice', (select total_profit from public.daily_sales where user_id = :'a' and date = t.dia(3)), 100);
select t.igual('R7 confirmed as sales: the bank raises the day above what was tapped', (select total_profit from public.daily_sales where user_id = :'a' and date = t.dia(4)), 160);
select t.igual('R8 manual Pix day: the bank does not touch it', (select pix_sales from public.daily_sales where user_id = :'a' and date = t.dia(5)), 100);
select t.verdade('R9 pix_dia_manual writes no money, only the flag', (select pix_manual and total_profit = 100 and total_debt = 0 from public.daily_sales where user_id = :'a' and date = t.dia(5)));
select t.verdade('R10 every reconciled day: caiu + faltou = vendido (unless confirmed as sales)',
  (select bool_and(abs(total_profit + total_debt - 100) < 0.01) from public.daily_sales where user_id = :'a' and date in (t.dia(1), t.dia(2), t.dia(3), t.dia(5))));

-- old days keep the old rule (no past day is recalculated)
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date) $$;
begin;
select t.vendedor('Rec B') as b \gset
select t.conexao(:'b', 'Nubank', t.hora(10, '09:00')) as cb \gset
select t.foco(:'b', 1, '08:00', '17:00', 100, 0);
select t.pix(:'cb', t.hora(1, '10:00'), 160, 'CLIENTE B');
commit;
select public.banco_reconciliar(:'b');
select t.igual('R11 a day before the rule keeps the old tolerance (no recalculation)', (select total_profit from public.daily_sales where user_id = :'b' and date = t.dia(1)), 160);
select t.verdade('R12 ... and nothing is written apart for it', not exists (select 1 from public.banco_excedente_dia where user_id = :'b'));

-- cobranca_registrar_paga: a later payment of an older sale
begin;
select t.vendedor('Rec C', 12, false) as c \gset
insert into public.daily_sales (user_id, date, total_profit, pix_sales, cash_sales, total_debt) values (:'c', t.dia(6), 60, 60, 0, 40);
insert into public.cobrancas (user_id, valor, data, abate_calote) values (:'c', 40, t.dia(6), true), (:'c', 70, t.dia(6), true), (:'c', 25, t.dia(9), true), (:'c', 30, t.dia(6), false);
commit;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select (public.cobranca_registrar_paga((select id from public.cobrancas where user_id = :'c' and valor = 40), null, null, 'p1') ->> 'abatido')::numeric as ab1 \gset
select t.igual('R13 paid charge lowers the old day''s faltou', (select total_debt from public.daily_sales where user_id = :'c' and date = t.dia(6)), 0);
select t.igual('R14 ... the old day now received all it sold, no more', (select total_profit from public.daily_sales where user_id = :'c' and date = t.dia(6)), 100);
select t.igual('R15 a second payment when nothing is missing adds no revenue',
  (select (public.cobranca_registrar_paga((select id from public.cobrancas where user_id = :'c' and valor = 70), null, null, 'p2') ->> 'abatido')::numeric), 0);
select t.igual('R16 ... the day is unchanged', (select total_profit from public.daily_sales where user_id = :'c' and date = t.dia(6)), 100);
select t.verdade('R17 ... the payment itself is kept (valor_pago) for the record', (select valor_pago = 70 and status = 'paga' from public.cobrancas where user_id = :'c' and valor = 70));
select t.verdade('R18 a charge for a day with no record creates no revenue',
  (select (public.cobranca_registrar_paga((select id from public.cobrancas where user_id = :'c' and valor = 25), null, null, 'p3') ->> 'motivo') = 'sem_dia')
  and not exists (select 1 from public.daily_sales where user_id = :'c' and date = t.dia(9)));
select t.verdade('R19 a charge born with the sale only confirms (value already in the day)',
  (select (public.cobranca_registrar_paga((select id from public.cobrancas where user_id = :'c' and valor = 30), null, null, 'p4') ->> 'abateu') = 'false')
  and (select total_profit from public.daily_sales where user_id = :'c' and date = t.dia(6)) = 100);
select t.verdade('R20 the same payment twice is applied once', (select (public.cobranca_registrar_paga((select id from public.cobrancas where user_id = :'c' and valor = 40), null, null, 'p1') ->> 'motivo') = 'ja_lancada'));
select set_config('request.jwt.claims', '', false);
