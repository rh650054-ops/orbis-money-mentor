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
insert into public.challenge_blocks (session_id, user_id, block_index, sold_amount, started_at, updated_at, status)
values (pg_temp.u('ontem'), pg_temp.u('b'), 0, 240, now() - interval '1 day 2 hours', now() - interval '1 day', 'active');
-- the production total floor trigger (raises total_sold to the sum of the sales when a session ends)
drop trigger if exists trg_challenge_sessions_total_piso on public.challenge_sessions;
create trigger trg_challenge_sessions_total_piso before update on public.challenge_sessions for each row execute function public.challenge_sessions_total_piso();
-- a session whose saved total (R$ 100) is below its sales (R$ 300), and one still selling after midnight
insert into public.challenge_sessions (id, user_id, date, daily_goal, status, total_blocks, total_sold, started_at, updated_at) values
  (pg_temp.u('piso'), pg_temp.u('a'), t.dia(2), 300, 'active', 2, 100, now() - interval '2 days', now() - interval '2 days'),
  (pg_temp.u('madrugada'), pg_temp.u('c'), t.dia(1), 300, 'active', 2, 50, now() - interval '20 hours', now() - interval '20 hours'),
  (pg_temp.u('app'), pg_temp.u('b'), t.dia(0), 300, 'active', 2, 0, now(), now());
insert into public.defcon_sales (user_id, session_id, amount, method, created_at) values
  (pg_temp.u('a'), pg_temp.u('piso'), 300, 'pix', now() - interval '2 days'),
  (pg_temp.u('c'), pg_temp.u('madrugada'), 50, 'pix', now() - interval '1 hour'),
  (pg_temp.u('b'), pg_temp.u('app'), 70, 'pix', now());
select count(*) as vendas_antes, sum(amount) as valor_antes from public.defcon_sales \gset

select t.verdade('A0 the old single update fails on the refused row (what production does since 31/10)',
  t.erro($$update public.challenge_sessions set status = 'abandoned' where status = 'active' and date < current_date$$) like '23514|%');
select public.defcon_encerrar_abandonadas() as n \gset
select t.igual('A1 the job runs and closes the two quiet past sessions', :n, 2);
select t.verdade('A2 yesterday''s session is abandoned, with an end time and worked minutes',
  (select status = 'abandoned' and ended_at is not null and worked_minutes is not null from public.challenge_sessions where id = pg_temp.u('ontem')));
select t.verdade('A3 its open block is closed', (select status = 'done' and ended_at is not null from public.challenge_blocks where session_id = pg_temp.u('ontem')));
select t.verdade('A4 the refused session stays exactly as it was', (select status = 'active' and total_sold = 15117 from public.challenge_sessions where id = pg_temp.u('troll')));
select t.verdade('A5 today''s session is never closed', (select status from public.challenge_sessions where id = pg_temp.u('hoje')) = 'active');
select t.verdade('A6 no money moves: totals unchanged', (select total_sold from public.challenge_sessions where id = pg_temp.u('ontem')) = 240);
select t.igual('A7 running it again closes nothing more', public.defcon_encerrar_abandonadas()::numeric, 0);
select t.verdade('B1 the session total is preserved: R$ 100 stays R$ 100 although its sales sum R$ 300',
  (select status = 'abandoned' and total_sold = 100 from public.challenge_sessions where id = pg_temp.u('piso')));
select t.verdade('B2 a session with a sale in the last 3 hours is never closed (still selling after midnight)',
  (select status from public.challenge_sessions where id = pg_temp.u('madrugada')) = 'active');
select t.verdade('B3 no sale is created, changed or deleted',
  (select count(*) = :vendas_antes and sum(amount) = :valor_antes from public.defcon_sales));
update public.challenge_sessions set status = 'completed' where id = pg_temp.u('app');
select t.verdade('B4 any other closing (app "Encerrar") still applies the total floor (R$ 0 -> R$ 70)',
  (select total_sold from public.challenge_sessions where id = pg_temp.u('app')) = 70);
select t.verdade('A8 the app cannot call it', t.erro('select public.defcon_encerrar_abandonadas()', 'authenticated', pg_temp.u('b')) like '42501|%');
alter table public.challenge_sessions drop constraint challenge_sessions_total_sold_teto;
drop trigger trg_challenge_sessions_total_piso on public.challenge_sessions;
