-- The 3 free days count from the marked day, capped at 7 days after the sign-up (25/12/2026).
-- Fictional data. Off by default; whoever does not mark keeps sign-up + 3.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create table if not exists public.contas_teste (user_id uuid primary key, criado_em timestamptz default now());
alter table auth.users add column if not exists created_at timestamptz default now();
alter table public.profiles add column if not exists trial_start date, add column if not exists trial_end date,
  add column if not exists trial_started_at timestamptz default now(), add column if not exists is_trial_active boolean,
  add column if not exists plan_status text, add column if not exists is_demo boolean, add column if not exists billing_exempt boolean;
\ir ../../migrations/20261226100000_comeco_dia_marcado.sql

create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
-- a vendor who signed up N days ago, with the current test (sign-up + 3)
create or replace function pg_temp.novo(p text, p_dias int default 0) returns void language plpgsql as $$
declare u uuid := t.vendedor(p); begin
  insert into f values (p, u);
  perform set_config('request.jwt.claim.role', 'service_role', false);
  update auth.users set created_at = now() - make_interval(days => p_dias) where id = u;
  update public.profiles set trial_start = t.dia(p_dias), trial_end = t.dia(p_dias) + 3, plan_status = 'trial', is_trial_active = true,
    trial_started_at = now() - make_interval(days => p_dias) where user_id = u;
end $$;
-- as the app calls it: logged in, with the profile lock on
create or replace function pg_temp.erro(p text, s text) returns text language plpgsql as $$ begin
  perform set_config('request.jwt.claim.role', 'authenticated', false); return t.erro(s, 'authenticated', pg_temp.id(p)); end $$;
create or replace function pg_temp.marca(p text, p_mais int, p_hora int default 9) returns text language sql as $$
  select pg_temp.erro(p, format('select public.comeco_marcar(%L::date, %s)', t.dia(-p_mais), p_hora)) $$;
create or replace function pg_temp.dura(p text) returns int language sql as $$ select trial_end - t.dia(0) from public.profiles where user_id = pg_temp.id(p) $$;
create or replace function pg_temp.comeca(p text) returns int language sql as $$ select trial_start - t.dia(0) from public.profiles where user_id = pg_temp.id(p) $$;

-- pure rule: every sign-up day of two years (leap day, turn of month and year) x every markable day
select t.igual('conta das datas: marcado + 2, no máximo cadastro + 7', count(*) filter (where public.comeco_fim_do_teste(c::date, c::date + n) <> c::date + least(n + 2, 7)), 0)
  from generate_series('2027-01-01'::date, '2028-12-31', '1 day') c, generate_series(1, 7) n;
select t.verdade('cadastro 25/12, marcou 26/12: até 28/12 (igual a hoje)', public.comeco_fim_do_teste('2026-12-25', '2026-12-26') = '2026-12-28');
select t.verdade('cadastro 25/12, marcou 30/12: até 01/01', public.comeco_fim_do_teste('2026-12-25', '2026-12-30') = '2027-01-01');
select t.verdade('cadastro 25/12, marcou 01/01: só até 01/01', public.comeco_fim_do_teste('2026-12-25', '2027-01-01') = '2027-01-01');

-- switched off: nobody marks, nothing changes
select pg_temp.novo('desligado');
select t.verdade('desligado: não marca', pg_temp.marca('desligado', 1) like '%fora_da_regra%');
select t.igual('desligado: continua cadastro + 3', pg_temp.dura('desligado'), 3);
update public.comeco_config set ligado = true, desde = now() - interval '10 minutes';

-- each day the person can mark
select pg_temp.novo('d' || n), t.verdade('marca daqui a ' || n, pg_temp.marca('d' || n, n) = 'ok') from generate_series(1, 7) n;
select t.igual('marcou daqui a ' || n || ': teste acaba em', pg_temp.dura('d' || n), least(n + 2, 7)) from generate_series(1, 7) n;
select t.igual('marcou daqui a ' || n || ': dia 1 da jornada e do CRM é o marcado', pg_temp.comeca('d' || n), n - 1) from generate_series(1, 7) n;

-- limits
select pg_temp.novo('ana');
select t.verdade('não marca hoje (vender agora segue a conta atual)', pg_temp.marca('ana', 0) like '%dia_fora_do_limite%');
select t.verdade('não marca ontem', pg_temp.marca('ana', -1) like '%dia_fora_do_limite%');
select t.verdade('não marca depois de 7 dias', pg_temp.marca('ana', 8) like '%dia_fora_do_limite%');
select t.verdade('não marca às 3h', pg_temp.marca('ana', 1, 3) like '%dia_ou_hora_invalido%');
select t.igual('quem não marcou: cadastro + 3', pg_temp.dura('ana'), 3);
select t.verdade('sem login não marca', t.erro(format('select public.comeco_marcar(%L::date, 9)', t.dia(-1)), 'anon', null) like '%permission denied%');

-- whoever was already in the test when it was switched on keeps the current rule
select pg_temp.novo('antigo', 1);
select t.verdade('quem já estava em teste não entra', pg_temp.marca('antigo', 1) like '%fora_da_regra%');
select t.igual('quem já estava em teste: cadastro + 3', pg_temp.dura('antigo'), 2);

-- the person cannot stretch the test by writing on the own profile
select pg_temp.erro('ana', format('update public.profiles set trial_end = trial_end + 30, trial_start = trial_start + 30 where user_id = %L', pg_temp.id('ana')));
select t.igual('a pessoa não estica o próprio teste', pg_temp.dura('ana'), 3);

-- moving the day never gives more days
select t.verdade('muda do dia 1 pro dia 3', pg_temp.marca('d1', 3) = 'ok');
select t.igual('mudou o dia: o fim do teste fica onde estava', pg_temp.dura('d1'), 3);
select t.verdade('não muda pra depois do fim', pg_temp.marca('d1', 4) like '%dia_fora_do_limite%');

-- the app cannot write the dates or the table by itself
select t.verdade('tabela fechada pro app', pg_temp.erro('ana', 'select * from public.comeco_combinados') like '%permission denied%');
select t.verdade('chave liga/desliga fechada pro app', pg_temp.erro('ana', 'update public.comeco_config set ligado = true') like '%permission denied%');
select t.verdade('lista de avisos fechada pro app', pg_temp.erro('ana', 'select * from public.comeco_avisos_pegar()') like '%permission denied%');
select t.verdade('depois de marcar, o papel da pessoa volta', auth.role() = 'authenticated');

-- the notice: right hour in Brasília, once, one reminder, never to who already started
select t.verdade('endereço de aviso só de Apple/Google/Mozilla', pg_temp.erro('d2', 'select public.comeco_guardar_aviso(''https://push.apple.com.evil.test/a'')') like '%endereco_invalido%');
select pg_temp.erro('d2', 'select public.comeco_guardar_aviso(''https://web.push.apple.com/d2'')');
select t.igual('aviso guardado', (select count(*) from public.comeco_combinados where push_endpoint is not null), 1);
-- (the eve at 19h and the other free days are in case 103)
create or replace function pg_temp.chama(p_hhmm text, p_dia int default 2) returns bigint language sql as $$ select count(*) from public.comeco_avisos_pegar(t.hora(-p_dia, p_hhmm)) $$;
select t.igual('véspera às 9h: nada', pg_temp.chama('09:00', 1), 0);
select t.igual('no dia às 08:59: nada', pg_temp.chama('08:59'), 0);
select t.igual('no dia às 09:00 de Brasília: chama', pg_temp.chama('09:00'), 1);
select t.igual('5 min depois: não repete', pg_temp.chama('09:05'), 0);
select t.igual('1h depois: um lembrete', pg_temp.chama('10:00'), 1);
select t.igual('depois do lembrete: silêncio', pg_temp.chama('10:05') + pg_temp.chama('11:30'), 0);
update public.comeco_combinados set avisado_em = null;
insert into public.challenge_sessions (user_id, date, daily_goal) values (pg_temp.id('d2'), t.dia(-2), 250);
select t.igual('já começou o Foco: não chama', pg_temp.chama('09:00'), 0);
delete from public.challenge_sessions;
select t.igual('atrasou mais de 2h: não chama', pg_temp.chama('11:00'), 0);

-- midnight in Brasília is 03:00 UTC: 23:59 still belongs to the marked day
select t.verdade('23:59 de Brasília ainda é o mesmo dia', ('2026-12-29 02:59+00'::timestamptz at time zone 'America/Sao_Paulo')::date = '2026-12-28');

-- a team test account that is reset starts over
insert into public.contas_teste (user_id) values (pg_temp.id('d5'));
select set_config('request.jwt.claim.role', 'service_role', false);
update public.profiles set trial_start = t.dia(0), trial_end = t.dia(0) + 3, trial_started_at = now() + interval '1 second' where user_id = pg_temp.id('d5');
select t.logar(pg_temp.id('d5'));
select t.verdade('conta de teste zerada marca de novo', (public.comeco_estado() ->> 'pode_marcar')::boolean);

-- way back: fast (switch) and full (rollback file)
select t.logar(pg_temp.id('d4'));
update public.comeco_config set ligado = false;
select t.verdade('desligou: quem marcou não perde o combinado', public.comeco_estado() -> 'combinado' ->> 'hora' = '9');
select pg_temp.novo('depois');
select t.verdade('desligou: conta nova volta ao de antes', pg_temp.marca('depois', 1) like '%fora_da_regra%');
select set_config('request.jwt.claim.role', 'service_role', false);
\ir ../../rollback/rollback_20261226100000_comeco_dia_marcado.sql
select t.igual('volta completa: começo do teste volta pro cadastro', pg_temp.comeca('d4'), 0);
select t.igual('volta completa: ninguém perde dia prometido', pg_temp.dura('d4'), 6);
select t.verdade('volta completa: nada sobra', to_regclass('public.comeco_combinados') is null and to_regproc('public.comeco_marcar') is null);
