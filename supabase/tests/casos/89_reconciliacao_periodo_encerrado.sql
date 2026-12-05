-- Reconciliation never rewrites a frozen prize period (05/12/2026, Rick). Fictional data.
\set ON_ERROR_STOP on
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
\ir ../../migrations/20261205150000_reconciliacao_respeita_periodo_encerrado.sql

begin;
select t.vendedor('Rec P') as a \gset
select t.conexao(:'a', 'Nubank', t.hora(20, '09:00')) as ca \gset
-- day 5: inside a weekly period already frozen; day 2: an open period. Both: tapped 100, the bank shows 100 + 60.
select t.foco(:'a', 5, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(5, '10:00'), 100, 'CLIENTE UM');
select t.pix(:'ca', t.hora(5, '15:00'), 60, 'CLIENTE DOIS');
select t.foco(:'a', 2, '08:00', '17:00', 100, 0);
select t.pix(:'ca', t.hora(2, '10:00'), 100, 'CLIENTE TRES');
select t.pix(:'ca', t.hora(2, '15:00'), 60, 'CLIENTE QUATRO');
insert into public.premio_fechamento (tipo, inicio, fim, user_id, posicao, valor, dias, verificado, leva_premio, congelado_em, status)
values ('semana', t.dia(7), t.dia(4), :'a', 1, 100, 1, true, false, now() - interval '1 day', 'provisorio');
select public.banco_reconciliar(:'a', t.dia(10));
select t.igual('P1 a day inside a frozen prize period keeps its numbers (not rewritten)',
  (select total_profit from public.daily_sales where user_id = :'a' and date = t.dia(5)), 100);
select t.igual('P2 an open day is still reconciled as before (100 + 60 found by the bank)',
  (select total_profit from public.daily_sales where user_id = :'a' and date = t.dia(2)), 160);
-- a period without a frozen prize row is still open
delete from public.premio_fechamento where user_id = :'a';
select public.banco_reconciliar(:'a', t.dia(10));
select t.igual('P3 a period without a frozen prize is still reconciled', (select total_profit from public.daily_sales where user_id = :'a' and date = t.dia(5)), 160);
commit;
