-- Constância v2 (05/12/2026, Rick, build 46 P1-4): one source, a verifiable worked day, no rescue,
-- no freezing, the past never rewritten by a planning change, the animation once. Fictional data.
\set ON_ERROR_STOP on
alter table public.profiles add column if not exists working_days text[];
create table if not exists public.objetivos_lucro (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, alvo numeric not null, inicio date not null, fim date not null,
  dias_trabalho int not null, custo_unid numeric not null default 0, lucro_unid numeric not null default 0,
  status text not null default 'ativo', analise jsonb not null default '{}'::jsonb, criado_em timestamptz not null default now(),
  plano jsonb, calote_fonte text);
\ir ../../migrations/20261105090000_constancia.sql
\ir ../../migrations/20261105100000_constancia_historico_nao_perde.sql
\ir ../../migrations/20261106230000_constancia_comeca_dia_1.sql
\ir ../../migrations/20261205140000_constancia_v2.sql

-- a DEFCON day: session opened; p_venda > 0 = one kept sale; p_bloco = a block concluded with approaches
create or replace function pg_temp.dia(p_user uuid, p_atras int, p_venda numeric default 20, p_bloco boolean default false) returns uuid language plpgsql as $$
declare s uuid := gen_random_uuid(); pl uuid := gen_random_uuid();
begin
  insert into public.challenge_sessions (id, user_id, date, status, daily_goal, total_sold, started_at, ended_at)
  values (s, p_user, t.dia(p_atras), 'completed', 100, p_venda, t.hora(p_atras, '08:00'), t.hora(p_atras, '12:00'));
  if p_venda > 0 then
    insert into public.defcon_sales (user_id, session_id, amount, method, created_at) values (p_user, s, p_venda, 'pix', t.hora(p_atras, '09:00'));
  end if;
  if p_bloco then
    insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (pl, p_user, t.dia(p_atras), 300, 3, 'normal', 100);
    insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount, timer_status) values (pl, p_user, 0, '8h', 100, 'completed');
    insert into public.defcon_abordagens (id, user_id, session_id, block_index, origem, criado_em) values (gen_random_uuid(), p_user, s, 0, 'app', t.hora(p_atras, '08:30'));
  end if;
  return s;
end $$;
create or replace function pg_temp.c(p_user uuid) returns jsonb language sql as $$ select public.constancia_v2_de(p_user, null) $$;
create or replace function pg_temp.migrar(p_user uuid, p_desde int, p_bonus int, p_recorde int) returns void language sql as $$
  insert into public.constancia_estado (user_id, desde, bonus, recorde) values (p_user, t.dia(p_desde), p_bonus, p_recorde)
  on conflict (user_id) do update set desde = excluded.desde, bonus = excluded.bonus, recorde = excluded.recorde $$;

begin;
-- M (first: before any state row exists): migration simulation writes nothing; applying writes one state row per account, never a day row
select t.vendedor('Mig R') as r \gset
select pg_temp.dia(:'r', 3); select pg_temp.dia(:'r', 2); select pg_temp.dia(:'r', 1);
select t.igual('M1 a choice for frozen streaks is required', (t.erro($q$select * from public.constancia_v2_migrar(false, 'talvez')$q$) like '%escolha_congelada%')::int, 1);
select count(*) from public.constancia_v2_migrar(false, 'preserva');
select t.igual('M2 the simulation writes nothing', (select count(*) from public.constancia_estado where user_id = :'r'), 0);
select t.igual('M3 lit streak keeps its days', (select migrado from public.constancia_v2_migrar(false, 'preserva') m where m.user_id = :'r'), 3);
select public.constancia_v2_migrar(true, 'preserva');
select t.igual('M4 applying: one state row', (select count(*) from public.constancia_estado where user_id = :'r'), 1);
select t.igual('M4b ...and no day row created by the migration', (select count(*) from public.constancia_dias where user_id = :'r'), 0);
select t.igual('M5 the flame after the migration shows the same streak', (pg_temp.c(:'r') ->> 'dias')::int, 3);
select t.igual('M6 applying twice changes nothing', (select count(*) from public.constancia_v2_migrar(true, 'preserva') m where m.user_id = :'r'), 0);

-- every day planned (no working_days) unless set; every scenario ends yesterday (a day before today
-- without work would itself be a break)
select t.vendedor('Chama A1') as a \gset
select pg_temp.migrar(:'a', 3, 0, 0);
select pg_temp.dia(:'a', 3); select pg_temp.dia(:'a', 2); select pg_temp.dia(:'a', 1);
select t.igual('N1 each worked day adds exactly one (3 days)', (pg_temp.c(:'a') ->> 'dias')::int, 3);
select t.vendedor('Chama A2') as a2 \gset
select pg_temp.migrar(:'a2', 4, 0, 2);
select pg_temp.dia(:'a2', 4); select pg_temp.dia(:'a2', 3);
select pg_temp.dia(:'a2', 2, 0);          -- only opened the DEFCON: no sale, no block
select pg_temp.dia(:'a2', 1, 0, true);    -- a block concluded with approaches
select t.igual('N2 opening the DEFCON is not work: that planned day ended the streak; the block day starts at 1', (pg_temp.c(:'a2') ->> 'dias')::int, 1);
select t.igual('N2b ...the record is kept', (pg_temp.c(:'a2') ->> 'recorde')::int, 2);

-- B: closed days keep THEIR plan
select t.vendedor('Chama B') as b \gset
select pg_temp.migrar(:'b', 2, 5, 5);
select pg_temp.dia(:'b', 2); select pg_temp.dia(:'b', 1);
select t.igual('N4 carried days + worked days (5 + 2)', (pg_temp.c(:'b') ->> 'dias')::int, 7);
select public.constancia_fechar_dia(:'b', t.dia(d)) from generate_series(1, 5) d;
select t.igual('N5 closed days from the cutover on, written once', (select count(*) from public.constancia_dias where user_id = :'b'), 2);
update public.profiles set working_days = array['nenhum'] where user_id = :'b';
select public.constancia_fechar_dia(:'b', t.dia(d)) from generate_series(1, 5) d;
select t.verdade('N6 a later planning change never rewrites a closed day', (select bool_and(planejado) and count(*) = 2 from public.constancia_dias where user_id = :'b'));
select t.igual('N6b ...nor the streak', (pg_temp.c(:'b') ->> 'dias')::int, 7);

-- C: a planned day off without work neither adds nor breaks; working on a day off adds one
select t.vendedor('Chama C') as c \gset
select pg_temp.migrar(:'c', 5, 10, 10);
insert into public.objetivos_lucro (user_id, alvo, inicio, fim, dias_trabalho, plano)
select :'c', 1000, t.dia(5), t.dia(-5), 5, jsonb_agg(jsonb_build_object('d', t.dia(k), 't', k not in (3, 2), 'u', 10)) from generate_series(-5, 5) k;
select pg_temp.dia(:'c', 5); select pg_temp.dia(:'c', 4);
select pg_temp.dia(:'c', 2);           -- day 2 is a day off in the plan, worked anyway
select pg_temp.dia(:'c', 1);           -- day 3 (off) not worked: neutral
select t.igual('N7 day off not worked is neutral, worked on a day off adds one (10 + 4)', (pg_temp.c(:'c') ->> 'dias')::int, 14);
select t.igual('N8 no rescue, no freezing in the answer', (pg_temp.c(:'c') ->> 'resgate')::int + (pg_temp.c(:'c') ->> 'guardados')::int, 0);

-- D: the carried bonus is lost at the first break; the record stays
select t.vendedor('Chama D') as d \gset
select pg_temp.migrar(:'d', 4, 87, 87);
select pg_temp.dia(:'d', 4); select pg_temp.dia(:'d', 2); select pg_temp.dia(:'d', 1);     -- day 3 planned, not worked
select t.igual('N9 a break after the cutover ends the carried streak too (2 days since)', (pg_temp.c(:'d') ->> 'dias')::int, 2);
select t.igual('N9b ...the record is preserved', (pg_temp.c(:'d') ->> 'recorde')::int, 87);

-- L: the 48 h of the Quick sync and an undone sale
select t.vendedor('Chama L') as l \gset
select pg_temp.migrar(:'l', 3, 10, 10);
select pg_temp.dia(:'l', 3); select pg_temp.dia(:'l', 2, 0); select pg_temp.dia(:'l', 1);
select public.constancia_fechar_dia(:'l', t.dia(d)) from generate_series(1, 3) d;
select t.igual('L1 day 2 closed without a sale: the streak broke (1)', (pg_temp.c(:'l') ->> 'dias')::int, 1);
-- the offline sale of day 2 arrives the next day (synced with its original time)
insert into public.defcon_sales (user_id, session_id, amount, method, created_at)
select :'l', id, 20, 'pix', t.hora(2, '18:00') from public.challenge_sessions where user_id = :'l' and date = t.dia(2);
select t.igual('L2 a legitimate sale synced the next day restores the day: no unfair loss (10 + 3)', (pg_temp.c(:'l') ->> 'dias')::int, 13);
select public.constancia_fechar_dias();
select t.verdade('L3 the nightly close records it on the closed day (plan untouched)', (select valido and planejado from public.constancia_dias where user_id = :'l' and dia = t.dia(2)));
-- the last (only) sale of day 1 undone the next day: day 1 is no longer worked
delete from public.defcon_sales s using public.challenge_sessions cs where cs.id = s.session_id and cs.user_id = :'l' and cs.date = t.dia(1);
select t.igual('L4 the last sale of a day undone: that day does not count (break at day 1)', (pg_temp.c(:'l') ->> 'dias')::int, 0);
select t.igual('L4b ...the record keeps the best streak', (select recorde from public.constancia_estado where user_id = :'l'), 13);
-- a day older than the window is final
select t.verdade('L5 a day older than 48 h is final', (select valido from public.constancia_dias where user_id = :'l' and dia = t.dia(3)));
-- today: the last sale of today undone → not worked today
select t.vendedor('Chama T') as tt \gset
select pg_temp.migrar(:'tt', 0, 4, 4);
select pg_temp.dia(:'tt', 0);
delete from public.defcon_sales s using public.challenge_sessions cs where cs.id = s.session_id and cs.user_id = :'tt';
select t.verdade('L6 today''s only sale undone: today not worked, no celebration', (pg_temp.c(:'tt') ->> 'dias')::int = 4 and not (pg_temp.c(:'tt') ->> 'celebrar')::boolean);

-- E: today's work and the animation once
select t.vendedor('Chama E') as e \gset
select pg_temp.migrar(:'e', 0, 4, 4);
select pg_temp.dia(:'e', 0);
select t.verdade('A1 today''s first valid sale: celebrate', (pg_temp.c(:'e') ->> 'celebrar')::boolean);
select t.igual('A1b ...from the day before to today (4 → 5)', (pg_temp.c(:'e') -> 'antes' ->> 'dias')::int, 4);
select t.logar(:'e');
select public.constancia_celebrar();
select set_config('request.jwt.claims', '', false);
select t.verdade('A2 once played, never again (reopen, reconnect, another device)', not (pg_temp.c(:'e') ->> 'celebrar')::boolean);
insert into public.defcon_sales (user_id, session_id, amount, method, created_at)
select :'e', id, 35, 'pix', now() from public.challenge_sessions where user_id = :'e' and date = t.dia(0);
select t.verdade('A3 a second sale the same day does not celebrate again', not (pg_temp.c(:'e') ->> 'celebrar')::boolean);
select t.igual('A3b ...and still one day for today', (pg_temp.c(:'e') ->> 'dias')::int, 5);

-- F: the calendar of the month comes from the same source
select t.verdade('K1 the calendar marks today worked from the same rule',
  exists (select 1 from jsonb_array_elements(public.constancia_v2_de(:'e', t.dia(0)) -> 'mes') x where x ->> 'd' = t.dia(0)::text and x ->> 's' = 'trabalhou'));

commit;
