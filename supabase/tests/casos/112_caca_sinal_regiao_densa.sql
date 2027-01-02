-- Caça-Sinal in a region with many traffic lights: answers within the time the API allows, and answers
-- exactly what the previous version answered (02/01/2027). Invented points, sellers and sales.
-- The previous version comes from the rollback file, kept under another name.
\set ON_ERROR_STOP on
set client_min_messages = warning;
select setseed(0.42);
-- tables and indexes as in production (never analyzed there either)
create table public.caca_sinais (id uuid primary key default gen_random_uuid(), osm_id bigint unique, lat double precision not null, lng double precision not null, cidade text, uf text, vias text, fonte text not null default 'teste', criado_em timestamptz not null default now(), atualizado_em timestamptz not null default now());
create index on public.caca_sinais (lat, lng);
create table public.caca_sinal_duracoes (user_id uuid not null, osm_id bigint not null, duracao text not null, created_at timestamptz not null default now(), primary key (user_id, osm_id));
create index on public.challenge_sessions (sinal_osm_id) where sinal_osm_id is not null;
create index if not exists caso112_sessao on public.defcon_sales (session_id);
create or replace function public.vant_recursos_pro(p_user uuid default null) returns boolean language sql stable as $$ select public.orbis_pro_ativo(p_user) $$;
\ir ../../rollback/rollback_20270102110000_caca_sinal_regiao_densa.sql
alter function public.caca_sinais_quentes_todos(double precision, double precision, double precision) rename to antigo_quentes;
\ir ../../migrations/20270102110000_caca_sinal_regiao_densa.sql
create function public.caca_sinais_quentes(p_lat double precision, p_lng double precision, p_raio_km double precision default 5)
returns table(osm_id bigint, lat double precision, lng double precision, vias text, distancia_km numeric, densidade integer, vendedores integer, sessoes integer, total numeric, minutos integer, rs_hora numeric, horas integer[], bom integer, medio integer, ruim integer, duracao text, duracao_votos integer, score numeric)
language sql stable security definer set search_path to 'public' as $$ select * from public.caca_sinais_quentes_todos(p_lat, p_lng, p_raio_km) where public.vant_recursos_pro(auth.uid()) $$;

-- a made-up city centre at (-10, -50) as dense as the densest in production (about 2,000 points in 5 km),
-- 1 to 3 points per crossing, plus 15,000 points far away
insert into public.caca_sinais (osm_id, lat, lng, vias)
  select row_number() over (), -10 + y + (random() - .5) * .0006, -50 + x + (random() - .5) * .0006, case when random() < .8 then 'Rua ' || i || ' x Avenida ' || i % 90 end
    from (select i, sqrt(-2 * ln(1 - random())) * cos(2 * pi() * random()) * .025 as x, sqrt(-2 * ln(1 - random())) * sin(2 * pi() * random()) * .025 as y, 1 + floor(random() * 3)::int as n
            from generate_series(1, 1250) i) c, generate_series(1, n);
insert into public.caca_sinais (osm_id, lat, lng, vias) select 100000 + i, -30 + random() * 15, -60 + random() * 8, 'Rua ' || i from generate_series(1, 15000) i;
-- 30 sellers, 60 days each: shared or not, finished or not, older than 90 days, without minutes
create temp table gente as select g, t.vendedor('Sinal ' || g) as u from generate_series(1, 30) g;
create temp table pontos as select row_number() over () as n, osm_id from (select osm_id from public.caca_sinais where osm_id < 100000 order by abs(lat + 10) + abs(lng + 50), osm_id limit 1200) x where osm_id % 9 = 0;
insert into public.challenge_sessions (user_id, date, status, daily_goal, total_sold, worked_minutes, sinal_osm_id, sinal_rating, sinal_duracao, sinal_compartilha)
  select u, current_date - d * 2, (array['completed','abandoned','active'])[1 + floor(random() * 3)::int], 300, round((random() * 500)::numeric, 2),
         case when random() < .9 then floor(random() * 500)::int end, osm_id,
         (array['bom','medio','ruim',null])[1 + floor(random() * 4)::int], (array['curto','medio','longo',null])[1 + floor(random() * 4)::int], random() < .85
    from (select g, u, d, 1 + floor(power(random(), 4) * (select count(*) from pontos))::int as n from gente, generate_series(0, 59) d) x join pontos using (n);  -- some points with many sellers, many with one or two
insert into public.defcon_sales (user_id, session_id, amount, created_at)
  select user_id, id, round((5 + random() * 20)::numeric, 2), date + interval '10 hour' + random() * interval '14 hour' from public.challenge_sessions, generate_series(1, 12);
insert into public.caca_sinal_duracoes (user_id, osm_id, duracao) select u, osm_id, (array['curto','medio','longo'])[1 + (g + n)::int % 3] from gente, pontos where (g + n) % 4 = 0;
analyze public.challenge_sessions; analyze public.defcon_sales;

-- 1) the time the API allows, on every radius of the screen (2, 5 and 10 km), at the centre
create function pg_temp.responde(p_raio float8) returns int language plpgsql as $$
begin
  return (select count(*) from public.caca_sinais_quentes_todos(-10, -50, p_raio));
exception when query_canceled then return -1;  -- what the seller's phone got as error 500
end $$;
set statement_timeout = '8s';
select t.igual('D1 2 km answers within 8 s', pg_temp.responde(2), 40);
select t.igual('D2 5 km answers within 8 s', pg_temp.responde(5), 40);
select t.igual('D3 10 km answers within 8 s', pg_temp.responde(10), 40);
reset statement_timeout;
select t.verdade('D4 the region is as dense as the densest in production', (select count(*) > 1900 from public.caca_sinais where lat between -10 - 5/111.0 and -10 + 5/111.0 and lng between -50 - 5/109.3 and -50 + 5/109.3));

-- 2) the same answer as before, row by row and in the same order
set enable_nestloop = off;  -- does not change any answer; without it the previous version never finishes at 5 km
create temp table onde as select row_number() over () as i, la, lo, r from
  (values (-10.0,-50.0,0.3),(-10.0,-50.0,1),(-10.0,-50.0,2),(-10.0,-50.0,5),(-10.0,-50.0,10),(-10.02,-49.98,2),(-9.985,-50.03,3),(-10.05,-50.05,5),(-10.001,-50.002,0.5),(-20.0,-55.0,10),(-20.0,-55.0,50),(5.0,-20.0,10)) v(la, lo, r);
create temp table comparado as
  with a as materialized (select i, x.n, x::text as linha from onde, lateral (select row_number() over () as n, f.* from public.antigo_quentes(la, lo, r) f) x),
       b as materialized (select i, x.n, x::text as linha, x.horas, x.duracao, x.vendedores, x.total, x.minutos, x.rs_hora from onde, lateral (select row_number() over () as n, f.* from public.caca_sinais_quentes_todos(la, lo, r) f) x)
  select i, n, a.linha as antes, b.linha as agora, b.horas, b.duracao, b.vendedores, b.total, b.minutos, b.rs_hora from a full join b using (i, n);
reset enable_nestloop;
select t.igual('D5 same rows in the same order, 12 places and radiuses', (select count(*) from comparado where antes is distinct from agora), 0);
select t.verdade('D6 the comparison had full lists, hours, red lights, places without sales and an empty region', (select
    count(*) > 250 and count(horas) > 20 and count(duracao) > 40 and count(*) filter (where vendedores = 0) > 20 and count(*) filter (where vendedores in (1, 2)) > 2
    and count(*) filter (where i = 12) = 0 from comparado));
-- 3) nobody's sales are shown alone
select t.igual('D7 money, minutes and hours only with 3 or more sellers', (select count(*) from comparado where vendedores < 3 and (total is not null or minutos is not null or rs_hora is not null or horas is not null)), 0);
-- 4) who can call it did not change
select t.verdade('D8 the app cannot call the function that skips the plan check', not has_function_privilege('authenticated', 'public.caca_sinais_quentes_todos(double precision, double precision, double precision)', 'execute')
  and not has_function_privilege('anon', 'public.caca_sinais_quentes_todos(double precision, double precision, double precision)', 'execute')
  and has_function_privilege('service_role', 'public.caca_sinais_quentes_todos(double precision, double precision, double precision)', 'execute'));
select t.logar((select u from gente limit 1));
select t.igual('D9 with the plan, the app gets the list', (select count(*) from public.caca_sinais_quentes(-10, -50, 5)), 40);
delete from public.teste_pro;
select t.igual('D10 without the plan, it gets nothing', (select count(*) from public.caca_sinais_quentes(-10, -50, 5)), 0);
