-- VANT Quick: a quick sale kept on the phone without a connection, sent later (05/12/2026, P0-2).
-- Fictional data.
\set ON_ERROR_STOP on
create table if not exists public.competitions (id uuid primary key default gen_random_uuid(), starts_at timestamptz, ends_at timestamptz, status text);
create table if not exists public.competition_participants (id uuid primary key default gen_random_uuid(), competition_id uuid, user_id uuid);
\ir ../../migrations/20261205130000_vant_quick_venda_guardada.sql
\ir ../../migrations/20261209140000_vant_quick_guardada_apos_bloco.sql

create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('u-' || p)::uuid $$;
create or replace function pg_temp.id(p text) returns uuid language sql immutable as $$ select md5('id-' || p)::uuid $$;
create or replace function pg_temp.hoje() returns date language sql stable as $$ select (now() at time zone 'America/Sao_Paulo')::date $$;
create or replace function pg_temp.dia(p_user uuid) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid(); sid uuid; i int;
begin
  insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (v, p_user, pg_temp.hoje(), 300, 3, 'normal', 100);
  for i in 0..2 loop
    insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount, timer_status, timer_started_at)
    values (v, p_user, i, (8+i)::text || 'h', 100, case when i = 0 then 'running' else 'idle' end, case when i = 0 then now() - interval '20 minutes' end);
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

-- G1 a sale tapped 20 min ago offline, sent now: written once, at its original time, with its price and product
select pg_temp.sinc(:'v_tk', 'g1', :'v_s'::uuid, now() - interval '20 minutes', 20, pg_temp.id('prod'), 1) as j \gset g1_
select t.verdade('G1 written', (:'g1_j'::jsonb ->> 'ok')::boolean);
select t.verdade('G1 ...at the original time of the tap (not the sync time)',
  (select abs(extract(epoch from (created_at - (now() - interval '20 minutes')))) < 2 from public.defcon_sales where id = pg_temp.id('g1')));
select t.verdade('G1 ...in its session and block, with its product, quantity and method',
  (select session_id = :'v_s'::uuid and block_index = 1 and product_id = pg_temp.id('prod') and qty = 1 and method = 'pix' from public.defcon_sales where id = pg_temp.id('g1')));
-- G2 the product's price changed after the tap: the price of the moment of the sale stands (Rick, 05/12)
update public.products set sale_price = 25 where id = pg_temp.id('prod');
select pg_temp.sinc(:'v_tk', 'g2', :'v_s'::uuid, now() - interval '10 minutes', 20, pg_temp.id('prod')) as j \gset g2_
select t.igual('G2 the price of the moment of the tap, not today''s product price', (select amount from public.defcon_sales where id = pg_temp.id('g2')), 20);
-- G3 sent twice (the first answer was lost): once
select pg_temp.sinc(:'v_tk', 'g1', :'v_s'::uuid, now() - interval '20 minutes', 20, pg_temp.id('prod'), 1) as j \gset g3_
select t.verdade('G3 a resend is answered ok as repeated', (:'g3_j'::jsonb ->> 'ok')::boolean and (:'g3_j'::jsonb ->> 'repetido')::boolean);
select t.igual('G3 ...and the sale exists once', (select count(*) from public.defcon_sales where id = pg_temp.id('g1')), 1);
-- G4 more than 48 h after the tap: never written, never dropped: review
select pg_temp.sinc(:'v_tk', 'g4', :'v_s'::uuid, now() - interval '49 hours', 20) as j \gset g4_
select t.verdade('G4 older than 48 h: review', :'g4_j'::jsonb ->> 'motivo' = 'revisao_mais_de_48h');
select t.verdade('G4 ...not written', not exists (select 1 from public.defcon_sales where id = pg_temp.id('g4')));
select t.verdade('G4 ...kept with everything of the tap', (select dados ->> 'valor' = '20' and motivo = 'mais_de_48h' from public.vant_quick_revisao where id = pg_temp.id('g4')));
select t.verdade('G4b sent again: still review, kept once', pg_temp.sinc(:'v_tk', 'g4', :'v_s'::uuid, now() - interval '49 hours', 20) ->> 'motivo' = 'revisao_mais_de_48h'
  and (select count(*) from public.vant_quick_revisao where id = pg_temp.id('g4')) = 1);
-- G5 a time in the future (phone clock wrong): review
select t.verdade('G5 a time in the future: review', pg_temp.sinc(:'v_tk', 'g5', :'v_s'::uuid, now() + interval '2 hours', 20) ->> 'motivo' = 'revisao_horario');
-- G6 another account's session: review, nothing written there
select t.verdade('G6 another account''s session: review', pg_temp.sinc(:'v_tk', 'g6', :'o_s'::uuid, now() - interval '5 minutes', 20) ->> 'motivo' = 'revisao_sessao');
select t.verdade('G6 ...nothing written in it', not exists (select 1 from public.defcon_sales where session_id = :'o_s'::uuid));
-- G7 another account's product: review
select t.verdade('G7 another account''s product: review', pg_temp.sinc(:'v_tk', 'g7', :'v_s'::uuid, now() - interval '5 minutes', 10, pg_temp.id('prod-outro')) ->> 'motivo' = 'revisao_produto');
-- G8 a session deleted meanwhile ("Reiniciar o dia"): review, never an orphan sale
insert into public.challenge_sessions (id, user_id, date, daily_goal, status, total_blocks, current_block_index)
values (pg_temp.id('sess-velha'), pg_temp.u('vend'), pg_temp.hoje() - 1, 300, 'completed', 3, 0);
delete from public.challenge_sessions where id = pg_temp.id('sess-velha');
select t.verdade('G8 a deleted session: review', pg_temp.sinc(:'v_tk', 'g8', pg_temp.id('sess-velha'), now() - interval '5 minutes', 20) ->> 'motivo' = 'revisao_sessao');
-- G9 a value outside the limits of any sale: review
select t.verdade('G9 a value above the limit of any sale: review', pg_temp.sinc(:'v_tk', 'g9', :'v_s'::uuid, now() - interval '5 minutes', 9000) ->> 'motivo' = 'revisao_valor');
-- G12 synced after the DEFCON was closed: written in its (closed) session at the original time
update public.challenge_sessions set status = 'completed', ended_at = now() - interval '1 minute' where id = :'v_s'::uuid;
select pg_temp.sinc(:'v_tk', 'g12', :'v_s'::uuid, now() - interval '30 minutes', 20) as j \gset g12_
select t.verdade('G12 the DEFCON already closed: still written in its session', (:'g12_j'::jsonb ->> 'ok')::boolean
  and exists (select 1 from public.defcon_sales where id = pg_temp.id('g12') and session_id = :'v_s'::uuid));
-- G13 sold before midnight, synced the next day: the day of the sale, not the day of the sync
insert into public.challenge_sessions (id, user_id, date, daily_goal, status, total_blocks, current_block_index)
values (pg_temp.id('ontem'), pg_temp.u('vend'), pg_temp.hoje() - 1, 300, 'completed', 3, 0);
select pg_temp.sinc(:'v_tk', 'g13', pg_temp.id('ontem'), ((pg_temp.hoje() - 1)::timestamp + time '23:50') at time zone 'America/Sao_Paulo', 20) as j \gset g13_
select t.verdade('G13 yesterday 23:50, synced today: written in yesterday''s session at 23:50',
  (:'g13_j'::jsonb ->> 'ok')::boolean
  and (select (created_at at time zone 'America/Sao_Paulo')::time = time '23:50' and session_id = pg_temp.id('ontem') from public.defcon_sales where id = pg_temp.id('g13')));
-- G14 stock, cost and revenue once, however many times the phone sends it
update public.products set stock_quantity = 50 where id = pg_temp.id('prod');
select pg_temp.sinc(:'v_tk', 'g14', :'v_s'::uuid, now() - interval '3 minutes', 20, pg_temp.id('prod'));
select pg_temp.sinc(:'v_tk', 'g14', :'v_s'::uuid, now() - interval '3 minutes', 20, pg_temp.id('prod'));
select pg_temp.sinc(:'v_tk', 'g14', :'v_s'::uuid, now() - interval '3 minutes', 20, pg_temp.id('prod'));
select t.igual('G14 one sale', (select count(*) from public.defcon_sales where id = pg_temp.id('g14')), 1);
select t.igual('G14 ...stock taken once', (select stock_quantity from public.products where id = pg_temp.id('prod')), 49);
select t.igual('G14 ...one cost line', (select count(*) from public.product_sales_log where defcon_sale_id = pg_temp.id('g14')), 1);
-- G15 a frozen weekly prize over that day: review (never changes a closed ranking)
insert into public.premio_fechamento (tipo, inicio, fim, user_id, posicao, valor, dias, verificado, leva_premio, congelado_em, status)
values ('semanal', pg_temp.hoje() - 1, pg_temp.hoje() - 1, pg_temp.u('outro'), 1, 100, 1, true, true, now(), 'congelado');
select t.verdade('G15 a frozen weekly prize over that day: review',
  pg_temp.sinc(:'v_tk', 'g15', pg_temp.id('ontem'), ((pg_temp.hoje() - 1)::timestamp + time '22:00') at time zone 'America/Sao_Paulo', 20) ->> 'motivo' = 'revisao_ranking_encerrado');

-- G10 a revoked credential: refused (the phone keeps the sale and sends it with the new credential)
update public.vant_quick_credenciais set revogado_em = now() where user_id = pg_temp.u('vend');
select t.verdade('G10 revoked credential: refused, nothing written or kept for review',
  pg_temp.sinc(:'v_tk', 'g10', :'v_s'::uuid, now() - interval '5 minutes', 20) ->> 'motivo' = 'credencial_invalida'
  and not exists (select 1 from public.defcon_sales where id = pg_temp.id('g10')) and not exists (select 1 from public.vant_quick_revisao where id = pg_temp.id('g10')));
-- G11 a client never calls it directly, and reads only its own reviews
select t.verdade('G11 a client cannot call the sync directly', t.erro($q$select public.vant_quick_sincronizar('x', gen_random_uuid(), 'widget', now(), 1)$q$, 'authenticated', pg_temp.u('vend')) like '42501|%');
select t.igual('G11 ...and reads only its own reviews', t.linhas_como('authenticated', pg_temp.u('outro'), 'select * from public.vant_quick_revisao'), 0);
