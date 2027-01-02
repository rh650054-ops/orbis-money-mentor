-- READ ONLY. Who sold this month, is not hidden and has no row in the ranking, and the amount each one
-- would enter with. Run it right before 02 and again right after (after: zero rows).
with hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d)
select p.user_id, coalesce(nullif(p.nickname, ''), split_part(coalesce(p.email, ''), '@', 1)) as nome,
       round(sum(case when c.pelo_banco and c.dia < h.d then c.valor else coalesce(s.total_profit, 0) end), 2) as entra_com,
       count(*) filter (where coalesce(s.total_profit, 0) > 0) as dias
  from hoje h
  join public.daily_sales s on s.date between date_trunc('month', h.d)::date and h.d
  join public.profiles p on p.user_id = s.user_id and not coalesce(p.ranking_hidden, false) and not coalesce(p.ranking_oculto, false)
  left join public.ranking_dia_cache c on c.user_id = s.user_id and c.dia = s.date
 where not exists (select 1 from public.leaderboard_stats ls where ls.user_id = s.user_id and ls.mes_referencia = to_char(h.d, 'YYYY-MM'))
 group by p.user_id, 2
having sum(case when c.pelo_banco and c.dia < h.d then c.valor else coalesce(s.total_profit, 0) end) > 0
 order by entra_com desc;
