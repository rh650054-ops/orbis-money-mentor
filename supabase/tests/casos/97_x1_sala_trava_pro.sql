-- X1 Sala (group X1) opens again (19/12/2026, Rick: "com 3 pessoas dá erro"). The Pro trigger read
-- new.opponent_id on tables that do not have it. The rules stay: salas and duels are Pro only. Fictional data.
\set ON_ERROR_STOP on
create table if not exists public.x1_salas (id uuid primary key default gen_random_uuid(), dono uuid, nome text, status text default 'open', vagas int, stakes_amount numeric default 0);
create table if not exists public.x1_sala_participantes (sala_id uuid, user_id uuid, status text, primary key (sala_id, user_id));
create table if not exists public.x1_challenges (id uuid primary key default gen_random_uuid(), challenger_id uuid, opponent_id uuid, status text default 'pending');
create or replace function public.vant_recursos_pro(p_user uuid default null) returns boolean language sql stable as $$ select public.orbis_pro_ativo(p_user) $$;
\ir ../../migrations/20261219100000_x1_sala_trava_pro.sql
create trigger trg_x1_salas_pro before insert on public.x1_salas for each row execute function public.x1_exigir_pro();
create trigger trg_x1_sala_participantes_pro before insert on public.x1_sala_participantes for each row execute function public.x1_exigir_pro();
create trigger trg_x1_challenges_pro before insert or update on public.x1_challenges for each row execute function public.x1_exigir_pro();

create temp table f (k text primary key, id uuid);
insert into f values ('dono', t.vendedor('dono')), ('ana', t.vendedor('ana')), ('bia', t.vendedor('bia')), ('sem_pro', t.vendedor('sem_pro', 12, false));
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
insert into public.x1_salas (id, dono, nome, vagas) values ('00000000-0000-0000-0000-0000000000a1', pg_temp.id('dono'), 'trio', 3);

select t.verdade('Pro abre uma sala de 3', t.erro(format('insert into public.x1_salas (dono, nome, vagas) values (%L, %L, 3)', pg_temp.id('dono'), 'sala'), null, pg_temp.id('dono')) = 'ok');
select t.verdade('Pro entra na sala e chama 2 pessoas', t.erro(format(
  'insert into public.x1_sala_participantes values (%L,%L,''dentro''), (%L,%L,''convidado''), (%L,%L,''convidado'')',
  '00000000-0000-0000-0000-0000000000a1', pg_temp.id('dono'), '00000000-0000-0000-0000-0000000000a1', pg_temp.id('ana'), '00000000-0000-0000-0000-0000000000a1', pg_temp.id('bia')), null, pg_temp.id('dono')) = 'ok');
select t.verdade('quem não é Pro continua sem abrir sala', t.erro(format('insert into public.x1_salas (dono, nome, vagas) values (%L, %L, 3)', pg_temp.id('sem_pro'), 'x'), null, pg_temp.id('sem_pro')) like '%O X1 é do VANT Pro');
select t.verdade('quem não é Pro continua sem entrar em sala', t.erro(format('insert into public.x1_sala_participantes values (%L,%L,''dentro'')', '00000000-0000-0000-0000-0000000000a1', pg_temp.id('sem_pro')), null, pg_temp.id('sem_pro')) like '%O X1 é do VANT Pro');
select t.verdade('X1 1x1 entre Pros segue funcionando', t.erro(format('insert into public.x1_challenges (challenger_id, opponent_id) values (%L,%L)', pg_temp.id('dono'), pg_temp.id('ana')), null, pg_temp.id('dono')) = 'ok');
select t.verdade('X1 1x1 contra quem não é Pro segue barrado', t.erro(format('insert into public.x1_challenges (challenger_id, opponent_id) values (%L,%L)', pg_temp.id('dono'), pg_temp.id('sem_pro')), null, pg_temp.id('dono')) like '%não tem o VANT Pro%');
