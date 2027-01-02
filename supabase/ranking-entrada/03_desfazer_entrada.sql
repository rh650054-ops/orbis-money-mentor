-- Undo of 02: takes out ONLY the rows listed by id. Fill in the ids 02 created (keep them when running:
-- select id, user_id from leaderboard_stats where mes_referencia = '2027-01' and created_at >= '<time 02 ran>').
-- Undo the migration FIRST (supabase/rollback), or the next sale / the hourly net puts them back.
delete from public.leaderboard_stats where id = any(array[]::uuid[]);
select public.recalculate_ranking_positions(to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM'));
