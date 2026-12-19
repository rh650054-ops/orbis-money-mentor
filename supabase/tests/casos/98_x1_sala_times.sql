-- X1 de times (19/12/2026, Rick): "3 grupos de 2 pessoas" (SP x RJ x MG). The team scores the SUM of
-- what its members sold; the team name can be edited. Plain rooms and limits stay as they were. Fictional data.
\set ON_ERROR_STOP on
create table if not exists public.x1_salas (id uuid primary key default gen_random_uuid(), dono uuid, nome text default 'Sala de competição',
  scheduled_date date, stakes_amount numeric default 0 check (stakes_amount >= 0), vagas int default 4 check (vagas between 2 and 8),
  status text default 'open', pote numeric default 0, fee_amount numeric default 0, result_notes text, created_at timestamptz default now(), reviewed_at timestamptz);
create table if not exists public.x1_sala_participantes (sala_id uuid references public.x1_salas(id) on delete cascade, user_id uuid, status text default 'convidado',
  convidado_por uuid, entrou_em timestamptz, total numeric, posicao int, premio numeric default 0, created_at timestamptz default now(), primary key (sala_id, user_id));
create table if not exists public.x1_challenges (id uuid primary key default gen_random_uuid(), challenger_id uuid, opponent_id uuid, status text default 'pending');
create or replace function public.vant_recursos_pro(p_user uuid default null) returns boolean language sql stable as $$ select public.orbis_pro_ativo(p_user) $$;
-- a fixed 10h in Brasília, so the case holds whatever hour it runs (rooms take entries until 18h)
create or replace function public.x1_sala_agora_brt() returns timestamp language sql stable as $$ select date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '10 hours' $$;
create or replace function public.x1_wallet_apply(uuid, numeric, text, uuid, text, uuid) returns void language sql as $$ select $$;
\ir ../../migrations/20261219100000_x1_sala_trava_pro.sql
create trigger trg_x1_salas_pro before insert on public.x1_salas for each row execute function public.x1_exigir_pro();
create trigger trg_x1_sala_participantes_pro before insert on public.x1_sala_participantes for each row execute function public.x1_exigir_pro();
-- the plain-room opener exactly as production runs it (19/12), to prove plain rooms are untouched
create or replace function public.x1_sala_criar(p_nome text, p_stakes numeric, p_vagas integer, p_convidados uuid[] default '{}'::uuid[])
returns uuid language plpgsql security definer set search_path to 'public' as $f$
declare me uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; nid uuid; u uuid;
begin
  if me is null then raise exception 'sem login'; end if;
  if p_stakes < 0 then raise exception 'aposta inválida'; end if;
  if p_vagas < 2 or p_vagas > 8 then raise exception 'sala: de 2 a 8 lutadores'; end if;
  if extract(hour from public.x1_sala_agora_brt()) >= 18 then raise exception 'horario: sala só abre até 18h.'; end if;
  insert into public.x1_salas (dono, nome, scheduled_date, stakes_amount, vagas) values (me, coalesce(nullif(left(trim(p_nome),40),''),'Sala de competição'), hoje, p_stakes, p_vagas) returning id into nid;
  insert into public.x1_sala_participantes (sala_id, user_id, status, entrou_em) values (nid, me, 'dentro', now());
  foreach u in array coalesce(p_convidados, '{}') loop
    if u <> me then insert into public.x1_sala_participantes (sala_id, user_id, status, convidado_por) values (nid, u, 'convidado', me) on conflict do nothing; end if;
  end loop;
  return nid;
end $f$;
\ir ../../migrations/20261219140000_x1_sala_times.sql

create temp table f (k text primary key, id uuid);
insert into f select k, t.vendedor(k) from unnest(array['rick', 'sp2', 'rj1', 'rj2', 'mg1', 'mg2', 'sobra', 'link']) k;
insert into f values ('sem_pro', t.vendedor('sem_pro', 12, false));
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.vendeu(p text, v numeric, d date default (now() at time zone 'America/Sao_Paulo')::date) returns void language sql as $$
  insert into public.challenge_sessions (user_id, date, daily_goal, total_sold) values (pg_temp.id(p), d, 300, v) $$;
create or replace function pg_temp.como(p text) returns void language sql as $$ select set_config('request.jwt.claim.sub', pg_temp.id(p)::text, false) $$;
create temp table sala (id uuid);

-- 1) Rick opens SP x RJ x MG, 2 per team, and calls 4 people already into teams
select pg_temp.como('rick');
insert into sala select public.x1_sala_criar_times('Estados', array['SP', 'RJ', 'MG'], 2, 1, jsonb_build_array(
  jsonb_build_object('user_id', pg_temp.id('sp2'), 'time', 1), jsonb_build_object('user_id', pg_temp.id('rj1'), 'time', 2),
  jsonb_build_object('user_id', pg_temp.id('rj2'), 'time', 2), jsonb_build_object('user_id', pg_temp.id('mg1'), 'time', 3)));
select t.igual('sala de 3 times de 2 = 6 vagas', (select vagas from public.x1_salas where id = (select id from sala)), 6);
select t.verdade('modo times', (select modo from public.x1_salas where id = (select id from sala)) = 'times');
select t.igual('3 times criados', (select count(*) from public.x1_sala_times where sala_id = (select id from sala)), 3);
select t.verdade('o dono está no time SP', (select tm.nome from public.x1_sala_participantes p join public.x1_sala_times tm on tm.id = p.time_id where p.sala_id = (select id from sala) and p.user_id = pg_temp.id('rick')) = 'SP');
select t.igual('4 chamados, cada um no seu time', (select count(*) from public.x1_sala_participantes where sala_id = (select id from sala) and status = 'convidado' and time_id is not null), 4);
select t.verdade('chamar 2 pro time de quem já tem o dono estoura a vaga', t.erro(format(
  'select public.x1_sala_criar_times(%L, array[%L,%L], 2, 1, %L::jsonb)', 'x', 'A', 'B',
  jsonb_build_array(jsonb_build_object('user_id', pg_temp.id('sp2'), 'time', 1), jsonb_build_object('user_id', pg_temp.id('rj1'), 'time', 1))::text), null, pg_temp.id('rick')) like '%time cheio%');
select t.verdade('times passa de 8 pessoas: recusa', t.erro(format('select public.x1_sala_criar_times(%L, array[%L,%L,%L], 4, 1)', 'x', 'A', 'B', 'C'), null, pg_temp.id('rick')) like '%até 8 pessoas%');
select t.verdade('quem não é Pro não abre sala de times', t.erro(format('select public.x1_sala_criar_times(%L, array[%L,%L], 2, 1)', 'x', 'A', 'B'), null, pg_temp.id('sem_pro')) like '%O X1 é do VANT Pro');

-- 2) entering: the called ones go to their team (also through the old x1_sala_entrar); the link picks a team with a spot
select pg_temp.como('sp2'); select public.x1_sala_entrar((select id from sala));
select pg_temp.como('rj1'); select public.x1_sala_entrar_time((select id from sala));
select pg_temp.como('rj2'); select public.x1_sala_entrar_time((select id from sala));
select pg_temp.como('mg1'); select public.x1_sala_entrar_time((select id from sala));
select t.verdade('o chamado entra no time em que foi chamado, até pelo botão antigo', (select tm.nome from public.x1_sala_participantes p join public.x1_sala_times tm on tm.id = p.time_id where p.user_id = pg_temp.id('sp2') and p.sala_id = (select id from sala)) = 'SP');
select t.verdade('pelo link, sem escolher time: pede o time', t.erro(format('select public.x1_sala_entrar_time(%L)', (select id from sala)), null, pg_temp.id('link')) like '%escolha um time%');
select t.verdade('pelo link, time cheio (SP): recusa', t.erro(format('select public.x1_sala_entrar_time(%L, %L)', (select id from sala),
  (select id from public.x1_sala_times where sala_id = (select id from sala) and ordem = 1)), null, pg_temp.id('link')) like '%time cheio%');
select t.verdade('pelo link, time com vaga (MG): entra', t.erro(format('select public.x1_sala_entrar_time(%L, %L)', (select id from sala),
  (select id from public.x1_sala_times where sala_id = (select id from sala) and ordem = 3)), null, pg_temp.id('mg2')) = 'ok');
select t.verdade('sala lotada: ninguém mais entra', t.erro(format('select public.x1_sala_entrar_time(%L, %L)', (select id from sala),
  (select id from public.x1_sala_times where sala_id = (select id from sala) and ordem = 3)), null, pg_temp.id('sobra')) like '%cheia%');

-- 3) the team name
select t.verdade('membro do time renomeia', t.erro(format('select public.x1_sala_time_renomear(%L, %L)',
  (select id from public.x1_sala_times where sala_id = (select id from sala) and ordem = 2), 'Carioca Bolado'), null, pg_temp.id('rj1')) = 'ok');
select t.verdade('o novo nome ficou', (select nome from public.x1_sala_times where sala_id = (select id from sala) and ordem = 2) = 'Carioca Bolado');
select t.verdade('dono renomeia qualquer time', t.erro(format('select public.x1_sala_time_renomear(%L, %L)',
  (select id from public.x1_sala_times where sala_id = (select id from sala) and ordem = 3), 'Uai'), null, pg_temp.id('rick')) = 'ok');
select t.verdade('quem é de outro time não renomeia', t.erro(format('select public.x1_sala_time_renomear(%L, %L)',
  (select id from public.x1_sala_times where sala_id = (select id from sala) and ordem = 3), 'Zoado'), null, pg_temp.id('rj1')) like '%só o dono%');
select t.verdade('nome vazio: recusa', t.erro(format('select public.x1_sala_time_renomear(%L, %L)',
  (select id from public.x1_sala_times where sala_id = (select id from sala) and ordem = 1), '  '), null, pg_temp.id('rick')) like '%vazio%');

-- 4) live scoreboard = the sum of the team. SP 300+100=400 · RJ 150+150=300 · MG 500+0=500
select pg_temp.vendeu('rick', 300); select pg_temp.vendeu('sp2', 100); select pg_temp.vendeu('rj1', 150); select pg_temp.vendeu('rj2', 150); select pg_temp.vendeu('mg1', 500);
select pg_temp.como('rick');
select t.igual('SP soma 400', (select total from public.x1_sala_times((select id from sala)) where ordem = 1), 400);
select t.igual('RJ soma 300', (select total from public.x1_sala_times((select id from sala)) where ordem = 2), 300);
select t.igual('MG soma 500 e lidera', (select posicao from public.x1_sala_times((select id from sala)) where ordem = 3), 1);
select t.igual('MG mostra os 2 de dentro', (select cardinality(dentro) from public.x1_sala_times((select id from sala)) where ordem = 3), 2);

-- 5) closing at midnight stores each team's sum and place (room moved to yesterday, sales too)
update public.challenge_sessions set date = date - 1 where user_id in (select id from f);
update public.x1_salas set scheduled_date = scheduled_date - 1 where id = (select id from sala);
select set_config('request.jwt.claim.sub', '', false);
select public.x1_sala_settle_due();
select t.verdade('sala de times fechou', (select status from public.x1_salas where id = (select id from sala)) = 'finished');
select t.igual('MG 1º com 500', (select posicao from public.x1_sala_times where sala_id = (select id from sala) and ordem = 3), 1);
select t.igual('SP 2º com 400', (select total from public.x1_sala_times where sala_id = (select id from sala) and ordem = 1), 400);
select t.igual('RJ 3º', (select posicao from public.x1_sala_times where sala_id = (select id from sala) and ordem = 2), 3);
select t.igual('ninguém ganha dinheiro: X1 é só pontos', (select coalesce(sum(premio), 0) from public.x1_sala_participantes where sala_id = (select id from sala)), 0);

-- 6) a team room where only one team showed up does not close as a win
create temp table sala2 (id uuid);
select pg_temp.como('rick');
insert into sala2 select public.x1_sala_criar_times('Um time só', array['A', 'B'], 2, 1, jsonb_build_array(jsonb_build_object('user_id', pg_temp.id('sp2'), 'time', 1)));
select pg_temp.como('sp2'); select public.x1_sala_entrar_time((select id from sala2));
update public.x1_salas set scheduled_date = scheduled_date - 1 where id = (select id from sala2);
select set_config('request.jwt.claim.sub', '', false);
select public.x1_sala_settle_due();
select t.verdade('um time só: cancela (menos de 2 times)', (select status = 'cancelled' and result_notes = 'Menos de 2 times' from public.x1_salas where id = (select id from sala2)));

-- 7) plain rooms are untouched: "cada um por si" still opens and enters as before
select pg_temp.como('rick');
create temp table sala3 (id uuid);
insert into sala3 select public.x1_sala_criar('Solo', 0, 3, array[pg_temp.id('rj1')]::uuid[]);
select t.verdade('sala cada um por si continua solo', (select modo = 'solo' and por_time is null from public.x1_salas where id = (select id from sala3)));
select t.verdade('entrar na sala solo pelo botão antigo continua igual', t.erro(format('select public.x1_sala_entrar(%L)', (select id from sala3)), null, pg_temp.id('rj1')) = 'ok');
