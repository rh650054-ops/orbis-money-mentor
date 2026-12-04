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
select t.conexao(:'a', 'Nubank', t.hora(20, '09:00')) as ca \gset
-- S1 a sale found only by the bank: tapped 100, the bank shows 100 + 60 from another customer
select t.foco(:'a', 1, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(1, '10:00'), 100, 'CLIENTE UM');
select t.pix(:'ca', t.hora(1, '15:00'), 60, 'CLIENTE NAO REGISTRADO');
-- S2 a tapped sale later seen by the bank: counted once
select t.foco(:'a', 2, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(2, '10:00'), 100, 'CLIENTE DOIS');
-- S3 cash adjustment: tapped 100 as Pix, the seller said 30 was cash; the bank shows the 100 Pix
select t.foco(:'a', 3, '08:00', '17:00', 100, 0);
update public.daily_sales set cash_sales = 30, pix_sales = 70, total_profit = 100 where user_id = :'a' and date = t.dia(3);
select t.pix(:'ca', t.hora(3, '10:00'), 100, 'CLIENTE TRES');
-- S4 the same, and the seller confirmed the extra as sales: the moved cash still is not counted twice
select t.foco(:'a', 4, '08:00', '17:00', 100, 0);
update public.daily_sales set cash_sales = 30, pix_sales = 70, total_profit = 100 where user_id = :'a' and date = t.dia(4);
select t.pix(:'ca', t.hora(4, '10:00'), 100, 'CLIENTE QUATRO');
select t.pix(:'ca', t.hora(4, '15:00'), 50, 'CLIENTE QUATRO B');
insert into public.banco_excesso_ok (user_id, dia) values (:'a', t.dia(4));
-- S5 manual Pix day: the bank does not touch it
select t.foco(:'a', 5, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(5, '10:00'), 40, 'CLIENTE CINCO');
-- S6 bank far above what was sold (ten Pix of R$ 60 more): up to the usual R$ 500 counts, the rest waits for the seller
select t.foco(:'a', 6, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(6, '10:00'), 100, 'CLIENTE SEIS');
select t.pix(:'ca', t.hora(6, '11:00') + make_interval(mins => g * 10), 60, (array['ANA','BETO','CAIO','DORA','EDU','FABI','GIL','HUGO','IVO','JUCA'])[g] || ' SILVA') from generate_series(1, 10) g;
-- S7 partial receipt: tapped 100, only 70 arrived (the rest is "faltou")
select t.foco(:'a', 7, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(7, '10:00'), 70, 'CLIENTE SETE');
-- S8 cash sale tapped as cash: the bank never sees cash, nothing changes
select t.foco(:'a', 8, '08:00', '17:00', 0, 80);
-- S9 personal transfer: the seller sends money to himself; it is not a sale
select t.foco(:'a', 9, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(9, '10:00'), 100, 'CLIENTE NOVE');
select t.pix(:'ca', t.hora(9, '15:00'), 300, 'EU MESMO');
update public.auto_detected_sales set own_transfer = true where user_id = :'a' and pagador_nome is null and amount = 300;
update public.auto_detected_sales set own_transfer = true where user_id = :'a' and description like '%EU MESMO%';
-- S10 receipt of an older sale through the bank: sold 100 on day 12, 60 came that day, 40 the next
-- morning before the next DEFCON; day 11 sold 50, all received
select t.foco(:'a', 12, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(12, '10:00'), 60, 'CLIENTE DOZE');
select t.foco(:'a', 11, '09:00', '17:00', 50, 0);
select t.pix(:'ca', t.hora(11, '07:30'), 40, 'CLIENTE DOZE B');
select t.pix(:'ca', t.hora(11, '12:00'), 50, 'CLIENTE ONZE');
-- the seller wrote down that "Cliente Doze B" would pay R$ 40 by Pix (the evidence FAT-01 needs)
insert into public.defcon_clients (user_id, date, amount, method, customer_name) values (:'a', t.dia(12), 40, 'pix', 'Cliente Doze B');
-- S11 no evidence: a morning Pix from someone nobody wrote down stays a bank entry of the day it arrived
select t.foco(:'a', 14, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(14, '10:00'), 70, 'CLIENTE CATORZE');
select t.foco(:'a', 13, '09:00', '17:00', 50, 0);
select t.pix(:'ca', t.hora(13, '07:30'), 30, 'JOSE DESCONHECIDO');
select t.pix(:'ca', t.hora(13, '12:00'), 50, 'CLIENTE TREZE');
-- S12 evidence by name but the payment does not fit what the customer owed: not linked
select t.foco(:'a', 16, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(16, '10:00'), 80, 'CLIENTE DEZESSEIS');
insert into public.defcon_clients (user_id, date, amount, method, customer_name) values (:'a', t.dia(16), 20, 'pix', 'Maria Souza');
select t.foco(:'a', 15, '09:00', '17:00', 60, 0);
select t.pix(:'ca', t.hora(15, '07:30'), 50, 'MARIA SOUZA LIMA');
select t.pix(:'ca', t.hora(15, '12:00'), 60, 'CLIENTE QUINZE');
commit;
select set_config('request.jwt.claim.sub', :'a', false);
select public.pix_dia_manual(t.dia(5), true);
select public.banco_reconciliar(:'a', t.dia(17));

create or replace function pg_temp.d(p_user uuid, p_dia int) returns public.daily_sales language sql as $$ select * from public.daily_sales where user_id = p_user and date = t.dia(p_dia) $$;
select t.igual('S1 a sale found only by the bank counts (100 tapped + 60 found)', (pg_temp.d(:'a', 1)).total_profit, 160);
select t.verdade('S1b ... it is a sale: caiu + faltou = vendido, nothing pending', (pg_temp.d(:'a', 1)).total_debt = 0 and not exists (select 1 from public.banco_excedente_dia where user_id = :'a' and dia = t.dia(1)));
select t.igual('S2 a tapped sale later seen by the bank is counted once', (pg_temp.d(:'a', 2)).total_profit, 100);
select t.igual('S3 cash adjustment survives the bank: cash 30 + Pix 70', (pg_temp.d(:'a', 3)).cash_sales + (pg_temp.d(:'a', 3)).pix_sales, 100);
select t.igual('S3b ... the moved cash is not counted again as Pix (no inflation)', (pg_temp.d(:'a', 3)).total_profit, 100);
select t.igual('S4 confirmed as sales: the real extra counts (100 + 50)', (pg_temp.d(:'a', 4)).total_profit, 150);
select t.igual('S4b ... but the moved cash is never re-counted by the confirmation', (pg_temp.d(:'a', 4)).cash_sales, 30);
select t.igual('S5 manual Pix day: the bank does not touch it', (pg_temp.d(:'a', 5)).pix_sales, 100);
select t.verdade('S5b pix_dia_manual writes no money, only the flag', (pg_temp.d(:'a', 5)).pix_manual and (pg_temp.d(:'a', 5)).total_profit = 100);
select t.igual('S6 far above: up to the usual R$ 500 counts as sales', (pg_temp.d(:'a', 6)).total_profit, 600);
select t.igual('S6b ... the rest waits for the seller, visible, not lost', (select valor from public.banco_excedente_dia where user_id = :'a' and dia = t.dia(6)), 100);
select t.igual('S7 partial receipt: 70 received, 30 still to receive', (pg_temp.d(:'a', 7)).total_debt, 30);
select t.igual('S7b ... vendido stays 100', (pg_temp.d(:'a', 7)).total_profit + (pg_temp.d(:'a', 7)).total_debt, 100);
select t.igual('S8 a cash sale is untouched by the bank', (pg_temp.d(:'a', 8)).total_profit, 80);
select t.igual('S9 a personal transfer is not a sale', (pg_temp.d(:'a', 9)).total_profit, 100);
-- FAT-01 fixed (04/12): the payer is the customer written down as "vai pagar no Pix" on day 12
select t.igual('S10 a proven payment of an older sale completes the day of the sale', (pg_temp.d(:'a', 12)).total_profit, 100);
select t.igual('S10b ... and is not a new sale of the day it arrived', (pg_temp.d(:'a', 11)).total_profit, 50);
select t.verdade('S10c ... the entry keeps the real date it came in (bank)', (select bool_and(transaction_date = t.dia(11)) from public.auto_detected_sales where user_id = :'a' and amount = 40 and description like '%DOZE B%'));
select t.igual('S10d Financial Core: the same payment is the recovered calote of day 12', coalesce((select sum(recuperado) from public.calote_banco_de(:'a', t.dia(12), t.dia(12))), 0), 40);
select t.igual('S10e bank reading of day 11 (ranking, Raio-X, Resumo): the payment is not a sale of day 11', (select total from public.banco_entradas_por_dia(:'a', t.dia(11), t.dia(11))), 50);
select t.igual('S11 no evidence: the morning Pix stays an entry of the day it arrived (not pinned to an older sale)', (pg_temp.d(:'a', 13)).total_profit, 80);
select t.igual('S11b ... and the older day keeps what was missing', (pg_temp.d(:'a', 14)).total_debt, 30);
select t.igual('S12 a name match that does not fit what was owed is not linked', (pg_temp.d(:'a', 16)).total_debt, 20);
select t.igual('S12b ... the entry stays on the day it arrived', (pg_temp.d(:'a', 15)).total_profit, 110);
select t.verdade('S13 single-word names are never enough evidence', cardinality(public.banco_nome_chave('Maria')) < 2);
select t.verdade('S13b accents and case do not matter', public.banco_nome_chave('José da Silva') = public.banco_nome_chave('JOSE SILVA'));

-- profiles: a seller with no bank (all manual) is never touched
begin;
select t.vendedor('Manual', 12, true) as m \gset
select t.foco(:'m', 1, '08:00', '17:00', 50, 70);
commit;
select t.igual('P1 manual seller (no bank): the reconciliation changes nothing', public.banco_reconciliar(:'m', t.dia(10)), 0);
select t.igual('P1b ... the day stays as he registered it', (pg_temp.d(:'m', 1)).total_profit, 120);
-- profile: Open Finance only (no DEFCON): the bank days count in his results, the reconciliation does not rewrite them
begin;
select t.vendedor('So banco') as o \gset
select t.conexao(:'o', 'Nubank', t.hora(20, '09:00')) as co \gset
select t.pix(:'co', t.hora(1, '10:00'), 45, 'CLIENTE BANCO');
select t.pix(:'co', t.hora(1, '11:00'), 35, 'CLIENTE BANCO 2');
commit;
select t.igual('P2 Open Finance only: the bank shows the day''s sales', (select total from public.banco_entradas_por_dia(:'o', t.dia(1), t.dia(1))), 80);
select t.igual('P2b ... and no stored day is rewritten (nothing to cap)', public.banco_reconciliar(:'o', t.dia(10)), 0);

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
