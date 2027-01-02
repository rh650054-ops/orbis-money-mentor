-- Closed competition vs money that keeps flowing (05/12/2026, Rick). Fictional data.
-- A Sunday sale with a pending payment (fiado), received on Tuesday after the weekly closing.
\set ON_ERROR_STOP on
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
\ir ../../migrations/20261205150000_ranking_encerrado_imutavel.sql

begin;
select t.vendedor('Fecha Sem') as a \gset
select t.conexao(:'a', 'Nubank', t.hora(20, '09:00')) as ca \gset
-- "Sunday" = 3 days ago: 150 tapped as Pix, of which 50 Maria Souza "vai pagar no Pix" later
select t.foco(:'a', 3, '08:00', '17:00', 150, 0);
update public.defcon_sales s set created_at = cs.started_at + interval '1 hour' from public.challenge_sessions cs where cs.id = s.session_id and s.user_id = :'a';
insert into public.defcon_clients (user_id, date, amount, method, customer_name, created_at) values (:'a', t.dia(3), 50, 'pix', 'Maria Souza', t.hora(3, '12:00'));
select t.pix(:'ca', t.hora(3, '10:00'), 100, 'CLIENTE DOMINGO');
-- the week containing Sunday: closed and homologated; the ranking had Sunday frozen at 100
insert into public.premio_fechamento (tipo, inicio, fim, user_id, posicao, valor, dias, verificado, leva_premio, congelado_em, status, homologado_em)
values ('semana', t.dia(9), t.dia(3), :'a', 1, 100, 1, true, true, now() - interval '1 day', 'homologado', now() - interval '1 day');
insert into public.ranking_dia_cache (user_id, dia, valor, pelo_banco, atualizado_em) values (:'a', t.dia(3), 100, true, now() - interval '2 days');
insert into public.leaderboard_stats (user_id, mes_referencia, faturamento_total_mes) values (:'a', to_char(t.dia(3), 'YYYY-MM'), 100)
on conflict (user_id, mes_referencia) do update set faturamento_total_mes = excluded.faturamento_total_mes;  -- since 02/01/2027 the sale itself creates the row
select (public.financeiro_periodo_de(:'a', t.dia(9), t.dia(0)) ->> 'faturamento')::numeric as fat_antes \gset

-- before Maria pays: the bank saw 100 of the 150, so 50 is "faltou"
select public.banco_reconciliar(:'a', t.dia(10));
select t.igual('F0 before the payment: 50 still missing on Sunday', (select total_debt from public.daily_sales where user_id = :'a' and date = t.dia(3)), 50);
-- "Tuesday" = 1 day ago: Maria pays the 50, after the week was closed and homologated
select t.pix(:'ca', t.hora(1, '11:00'), 50, 'MARIA SOUZA');
select public.banco_reconciliar(:'a', t.dia(10));

-- money: flows as before
select t.igual('F1 the debt paid on Tuesday is regularized on the Sunday of the sale (faltou 50 → 0)',
  (select total_debt from public.daily_sales where user_id = :'a' and date = t.dia(3)), 0);
select t.igual('F2 ...the sold amount of Sunday is unchanged (150: received, not a new sale)',
  (select total_profit + total_debt from public.daily_sales where user_id = :'a' and date = t.dia(3)), 150);
select t.verdade('F3 FAT-01 links the Tuesday receipt to the Sunday sale, the bank keeps its real date (Tuesday)',
  exists (select 1 from public.banco_recebimentos_vinculados(:'a', t.dia(3), t.dia(0)) v join public.auto_detected_sales x on x.transaction_id = v.transaction_id
           where v.dia_venda = t.dia(3) and x.transaction_date = t.dia(1) and x.amount = 50));
select t.igual('F4 the receipt is not a sale of Tuesday (never counted twice)', t.caiu(:'a', 1), 0);
select t.igual('F5 the period revenue did not grow with the receipt (the sale counts once)',
  (public.financeiro_periodo_de(:'a', t.dia(9), t.dia(0)) ->> 'faturamento')::numeric, :'fat_antes'::numeric);
select t.verdade('F6 the Tuesday money is in the account movement of Tuesday (cash flow / personal finance)',
  exists (select 1 from public.auto_detected_sales where user_id = :'a' and transaction_date = t.dia(1) and amount = 50 and coalesce(status, 'pending') <> 'ignored'));

-- competition: closed, immutable
select public.ranking_atualizar(:'a', to_char(t.dia(3), 'YYYY-MM'));
select t.igual('C1 the homologated day keeps its frozen ranking value', (select valor from public.ranking_dia_cache where user_id = :'a' and dia = t.dia(3)), 100);
select t.igual('C2 the monthly ranking counts the homologated day with its frozen value (100), open days live',
  (select faturamento_total_mes from public.leaderboard_stats where user_id = :'a' and mes_referencia = to_char(t.dia(3), 'YYYY-MM')),
  100 + coalesce((select sum(x.valor) from public.ranking_valor_dias(date_trunc('month', t.dia(3))::date, (date_trunc('month', t.dia(3)) + interval '1 month - 1 day')::date, :'a') x
                   where x.dia <> t.dia(3)), 0));
select t.igual('C3 a homologated prize is never rewritten', public.premio_congelar('semana', t.dia(9), t.dia(3)), 0);
select t.igual('C4 ...its value and winner stay', (select valor from public.premio_fechamento where user_id = :'a' and tipo = 'semana' and inicio = t.dia(9) and leva_premio), 100);
commit;
