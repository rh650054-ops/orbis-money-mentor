-- DEFCON (29/11/2026): one session the database refuses can no longer stop the nightly closing of
-- every other abandoned session (failing every night since 31/10 in production).
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('ab-' || p)::uuid $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['a','b','c']) x on conflict do nothing;
-- as in production: an old session above the R$ 5.000 ceiling, then the CHECK added NOT VALID
insert into public.challenge_sessions (id, user_id, date, daily_goal, status, total_blocks, total_sold, started_at, updated_at)
values (pg_temp.u('troll'), pg_temp.u('a'), t.dia(30), 15000, 'active', 6, 15117, now() - interval '30 days', now() - interval '30 days');
alter table public.challenge_sessions drop constraint if exists challenge_sessions_total_sold_teto;
alter table public.challenge_sessions add constraint challenge_sessions_total_sold_teto
  check (total_sold is null or (total_sold >= 0 and total_sold <= 5000)) not valid;
insert into public.challenge_sessions (id, user_id, date, daily_goal, status, total_blocks, total_sold, started_at, updated_at) values
  (pg_temp.u('ontem'), pg_temp.u('b'), t.dia(1), 300, 'active', 2, 240, now() - interval '1 day 2 hours', now() - interval '1 day'),
  (pg_temp.u('hoje'),  pg_temp.u('c'), t.dia(0), 300, 'active', 2, 90, now(), now());
insert into public.challenge_blocks (session_id, user_id, block_index, sold_amount, started_at, status)
values (pg_temp.u('ontem'), pg_temp.u('b'), 0, 240, now() - interval '1 day 2 hours', 'active');

select t.verdade('A0 the old single update fails on the refused row (what production does since 31/10)',
  t.erro($$update public.challenge_sessions set status = 'abandoned' where status = 'active' and date < current_date$$) like '23514|%');
select public.defcon_encerrar_abandonadas() as n \gset
select t.igual('A1 the job runs and closes the other past session', :n, 1);
select t.verdade('A2 yesterday''s session is abandoned, with an end time and worked minutes',
  (select status = 'abandoned' and ended_at is not null and worked_minutes is not null from public.challenge_sessions where id = pg_temp.u('ontem')));
select t.verdade('A3 its open block is closed', (select status = 'done' and ended_at is not null from public.challenge_blocks where session_id = pg_temp.u('ontem')));
select t.verdade('A4 the refused session stays exactly as it was', (select status = 'active' and total_sold = 15117 from public.challenge_sessions where id = pg_temp.u('troll')));
select t.verdade('A5 today''s session is never closed', (select status from public.challenge_sessions where id = pg_temp.u('hoje')) = 'active');
select t.verdade('A6 no money moves: totals unchanged', (select total_sold from public.challenge_sessions where id = pg_temp.u('ontem')) = 240);
select t.igual('A7 running it again closes nothing more', public.defcon_encerrar_abandonadas()::numeric, 0);
select t.verdade('A8 the app cannot call it', t.erro('select public.defcon_encerrar_abandonadas()', 'authenticated', pg_temp.u('b')) like '42501|%');
alter table public.challenge_sessions drop constraint challenge_sessions_total_sold_teto;
