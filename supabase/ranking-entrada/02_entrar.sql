-- Puts in the current month's ranking whoever 01_conferir.sql lists, recalculated now. Needs migration
-- 20270102150000. Creates ONE row per seller and redoes the positions: no sale, no day, no amount of
-- anyone else changes. Running it twice creates nothing new. Without it the hourly ranking-virada (:20)
-- does the same by itself.
do $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  m text := to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM');
  u uuid; antes integer; depois integer; n integer := 0;
begin
  select count(*) into antes from public.leaderboard_stats where mes_referencia = m;
  for u in
    select s.user_id from public.daily_sales s
     where s.date between date_trunc('month', hoje)::date and hoje
       and not exists (select 1 from public.leaderboard_stats ls where ls.user_id = s.user_id and ls.mes_referencia = m)
     group by s.user_id having sum(coalesce(s.total_profit, 0)) > 0
  loop
    perform public.ranking_linha_garantir(u, m);  -- skips whoever is hidden
  end loop;
  perform public.recalculate_ranking_positions(m);
  select count(*) into depois from public.leaderboard_stats where mes_referencia = m;
  n := depois - antes;
  raise notice 'ranking %: % linhas antes, % depois, % entraram', m, antes, depois, n;
end $$;
