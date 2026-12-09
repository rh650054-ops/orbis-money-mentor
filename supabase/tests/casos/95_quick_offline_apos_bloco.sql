-- 09/12/2026 (Rick, before applying #464): a VANT Quick sale kept on the phone DURING a block and sent
-- only after the block's hour is over is still recorded in that block, at the time of the tap
-- (vant_quick_sincronizar is not touched by #464). A live tap after the hour is refused, nothing written.
-- Fictional data.
\set ON_ERROR_STOP on
create table if not exists public.competitions (id uuid primary key default gen_random_uuid(), starts_at timestamptz, ends_at timestamptz, status text);
create table if not exists public.competition_participants (id uuid primary key default gen_random_uuid(), competition_id uuid, user_id uuid);
\ir ../../migrations/20261205130000_vant_quick_venda_guardada.sql

create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('u-' || p)::uuid $$;
create or replace function pg_temp.id(p text) returns uuid language sql immutable as $$ select md5('id-' || p)::uuid $$;
create or replace function pg_temp.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function pg_temp.dia(p_user uuid) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid(); sid uuid; i int;
begin
  insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (v, p_user, pg_temp.hoje(), 300, 3, 'normal', 100);
  for i in 0..2 loop
    insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount, timer_status, timer_started_at)
    values (v, p_user, i, (8+i)::text || 'h', 100, case when i = 0 then 'running' else 'idle' end, case when i = 0 then now() - interval '80 minutes' end);
  end loop;
  insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks, current_block_index) values (p_user, pg_temp.hoje(), 300, 'active', 3, 0) returning id into sid;
  return sid;
end $$;
create or replace function pg_temp.emitir(p_user uuid) returns text language plpgsql as $$
begin perform t.logar(p_user); return public.vant_quick_emitir('iphone-de-teste-1') ->> 'token'; end $$;
create or replace function pg_temp.sinc(p_tk text, p_id text, p_sessao uuid, p_quando timestamptz, p_valor numeric, p_produto uuid default null, p_bloco int default 0)
returns jsonb language sql as $$
  select public.vant_quick_sincronizar(p_tk, pg_temp.id(p_id), 'atividade', p_quando, p_valor, 'pix', p_produto, 1, p_sessao, p_bloco, null) $$;

insert into auth.users (id) select pg_temp.u(k) from unnest(array['vend', 'outro']) k on conflict do nothing;
update public.defcon_persistencia_config set marcar_novas = true, vant_quick = true;
insert into public.defcon_persistencia_contas (user_id) select pg_temp.u(k) from unnest(array['vend', 'outro']) k;
select pg_temp.dia(pg_temp.u('vend')) as s \gset v_
select pg_temp.emitir(pg_temp.u('vend')) as tk \gset v_
select pg_temp.dia(pg_temp.u('outro')) as s \gset o_
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.id('prod'), pg_temp.u('vend'), 'Batida', 6, 20, 50);
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.id('prod-outro'), pg_temp.u('outro'), 'Trufa', 3, 10, 50);

\ir ../../migrations/20261209120000_vant_quick_bloco_concluido.sql

-- block 0 started 80 min ago: its hour is over, the app (phone locked) has not closed it yet
select t.verdade('O0 setup: block 0 still running past its hour',
  (select timer_status = 'running' and timer_started_at < now() - interval '1 hour' from public.hourly_goal_blocks b join public.daily_goal_plans p on p.id = b.plan_id
    where p.user_id = pg_temp.u('vend') and b.hour_index = 0));

-- O1 tapped offline 30 min ago (inside block 0), sent now, after the block's hour
select pg_temp.sinc(:'v_tk', 'off1', :'v_s'::uuid, now() - interval '30 minutes', 20, pg_temp.id('prod'), 0) as j \gset o1_
select t.verdade('O1 the offline sale is recorded even after the block''s hour', (:'o1_j'::jsonb ->> 'ok')::boolean);
select t.verdade('O1 ...in block 0, at the time of the tap (not the sync time)',
  (select block_index = 0 and abs(extract(epoch from (created_at - (now() - interval '30 minutes')))) < 2 from public.defcon_sales where id = pg_temp.id('off1')));
select t.verdade('O1 ...never sent to review', not exists (select 1 from public.vant_quick_revisao where id = pg_temp.id('off1')));

-- O2 the same sale sent again (first answer lost): once
select t.verdade('O2 a resend is answered as repeated', (pg_temp.sinc(:'v_tk', 'off1', :'v_s'::uuid, now() - interval '30 minutes', 20, pg_temp.id('prod'), 0) ->> 'repetido')::boolean);
select t.igual('O2 ...and the sale exists once', (select count(*) from public.defcon_sales where id = pg_temp.id('off1')), 1);

-- O3 a live tap NOW (after the hour) through vant_quick_executar: refused, nothing written
select public.vant_quick_executar(:'v_tk', 'venda', pg_temp.id('vivo1'), 'atividade', null, 20) as j \gset o3_
select t.verdade('O3 a live tap after the block''s hour is refused as bloco_concluido', :'o3_j'::jsonb ->> 'motivo' = 'bloco_concluido');
select t.verdade('O3 ...nothing written', not exists (select 1 from public.defcon_sales where id = pg_temp.id('vivo1')));
