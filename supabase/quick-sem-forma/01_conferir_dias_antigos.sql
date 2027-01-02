-- READ ONLY. Days closed without the cash typed whose cash came only from VANT Quick taps (no form was
-- ever asked: the button guessed it). Each one needs the seller's own word; nothing here fixes a day.
-- A tap made online by the iPhone has microseconds in created_at; the app writes milliseconds. A tap kept
-- offline and sent later also has milliseconds and cannot be told apart from a sale of the app.
with toques as (
  select s.user_id, (s.created_at at time zone 'America/Sao_Paulo')::date as dia,
         sum(s.amount) filter (where s.method = 'dinheiro') as dinheiro_chutado,
         sum(s.amount) as pelo_quick, count(*) as toques
  from public.defcon_sales s
  where s.created_at >= '2026-11-28' and mod(extract(microseconds from s.created_at)::bigint, 1000) <> 0
  group by 1, 2)
select t.dia, t.toques, t.pelo_quick, t.dinheiro_chutado, d.cash_sales, d.pix_sales, d.card_sales, d.total_debt,
       exists (select 1 from public.bank_connections b where b.user_id = t.user_id) as tem_banco,
       left(t.user_id::text, 8) as conta
from toques t join public.daily_sales d on d.user_id = t.user_id and d.date = t.dia
where t.dinheiro_chutado > 0 and d.dinheiro_informado is null
order by t.dia;
