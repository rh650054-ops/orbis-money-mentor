-- VANT Quick for every iPhone account (29/12): no release list, no plan rule. Fictional data.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('u-' || p)::uuid $$;
create or replace function pg_temp.id(p text) returns uuid language sql immutable as $$ select md5('id-' || p)::uuid $$;
create or replace function pg_temp.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function pg_temp.dia(p_user uuid) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid(); sid uuid;
begin
  insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (v, p_user, pg_temp.hoje(), 258, 1, 'normal', 258);
  insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount, timer_status, timer_started_at) values (v, p_user, 0, '8h', 258, 'running', now());
  insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks, current_block_index) values (p_user, pg_temp.hoje(), 258, 'active', 1, 0) returning id into sid;
  return sid;
end $$;
create or replace function pg_temp.pode(p text) returns boolean language plpgsql as $$
begin perform t.logar(pg_temp.u(p)); return (public.vant_quick_disponivel() ->> 'interativo')::boolean; end $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['nova','no_meio','bloq','desligada','so_site']) x on conflict do nothing;

update public.defcon_persistencia_config set marcar_novas = true, vant_quick = false;
select t.verdade('A1 global switch off: no buttons, and nobody is switched on',
  not pg_temp.pode('nova') and not exists (select 1 from public.defcon_persistencia_contas where user_id = pg_temp.u('nova')));
update public.defcon_persistencia_config set vant_quick = true;

-- a brand-new account, free days only (no paid plan), first DEFCON of its life
select t.verdade('B1 a new account without a paid plan gets the buttons at once', not public.orbis_pro_ativo(pg_temp.u('nova')) and pg_temp.pode('nova'));
select public.vant_quick_salvar_config(20, 'pix');
select public.vant_quick_emitir('iphone-nova-0001') ->> 'token' as tk \gset n_
select pg_temp.dia(pg_temp.u('nova')) as s \gset n_
select t.verdade('B2 its first DEFCON is server-derived', (select totais_servidor from public.challenge_sessions where id = :'n_s'));
select t.verdade('B3 the buttons stay during that DEFCON', pg_temp.pode('nova'));
select t.verdade('B4 the lock screen sale is registered', (public.vant_quick_executar(:'n_tk', 'venda', pg_temp.id('v1'), 'atividade') ->> 'aplicado')::boolean);
select pg_sleep(0.75);
select t.verdade('B5 and so is the approach', (public.vant_quick_executar(:'n_tk', 'abordagem', pg_temp.id('a1'), 'atividade') ->> 'aplicado')::boolean);
select t.igual('B6 the day adds up', (select total_sold from public.challenge_sessions where id = :'n_s'), 20);

-- an account that was already in a DEFCON when this went live
select pg_temp.dia(pg_temp.u('no_meio')) as s \gset m_
select t.verdade('C1 a DEFCON that began before: no buttons that would fail', not pg_temp.pode('no_meio'));
select t.verdade('C2 that session is left exactly as it was', (select not totais_servidor from public.challenge_sessions where id = :'m_s'));
update public.challenge_sessions set status = 'abandoned' where id = :'m_s';
select t.verdade('C2b ended today: starting again reuses that row, so still no buttons that would fail', not pg_temp.pode('no_meio'));
update public.challenge_sessions set date = date - 1, status = 'completed' where id = :'m_s';
select t.verdade('C3 the next day it has them', pg_temp.pode('no_meio'));

-- what was cut off by hand stays cut off
select public.vant_quick_bloquear_conta(pg_temp.u('bloq'));
select t.verdade('D1 blocked by hand: still no buttons', not pg_temp.pode('bloq'));
insert into public.defcon_persistencia_contas (user_id, ativo) values (pg_temp.u('desligada'), false);
select t.verdade('D2 switched off by hand: still off', not pg_temp.pode('desligada')
  and not (select ativo from public.defcon_persistencia_contas where user_id = pg_temp.u('desligada')));

-- an account that never opens the iPhone app never asks, so nothing changes for it
select pg_temp.dia(pg_temp.u('so_site')) as s \gset w_
select t.verdade('E1 web or Android only: its DEFCON works as before', (select not totais_servidor from public.challenge_sessions where id = :'w_s'));
select t.verdade('E2 signed out: refused', t.erro('select public.vant_quick_disponivel()', 'anon') like '42501|%');
