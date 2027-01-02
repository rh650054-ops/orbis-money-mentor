-- Undo of 20270102150000 (the sale itself puts the seller in the month's ranking).
-- Gives ranking_virada back exactly as it was (20261011070000) and drops what was added.
-- The rows already created are CORRECT and stay: without the trigger they only stop following the
-- sales of VANT Quick sessions, as before. To also take out the sellers entered by hand on the
-- release day, use supabase/ranking-entrada/03_desfazer_entrada.sql.
drop trigger if exists trg_ranking_venda_entrou on public.daily_sales;
drop function if exists public.ranking_venda_entrou();
CREATE OR REPLACE FUNCTION public.ranking_virada()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  m text;
  u uuid;
  n integer := 0;
begin
  begin perform public.banco_revisao_registrar(); exception when others then raise notice 'revisao: %', sqlerrm; end;
  foreach m in array array[to_char(hoje - 1, 'YYYY-MM'), to_char(hoje, 'YYYY-MM')] loop
    for u in
      select distinct bc.user_id from public.bank_connections bc
        join public.leaderboard_stats ls on ls.user_id = bc.user_id and ls.mes_referencia = m
       where coalesce(bc.status, '') <> 'deleted'
    loop
      perform public.ranking_atualizar(u, m);
      n := n + 1;
    end loop;
    perform public.recalculate_ranking_positions(m);
  end loop;
  return n;
end $function$;
drop function if exists public.ranking_linha_garantir(uuid, text);
drop table if exists public.ranking_recalculo;
