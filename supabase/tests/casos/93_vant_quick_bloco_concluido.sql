-- VANT Quick (09/12/2026): once the block's hour is over, a tap from the lock screen or the widget
-- is refused and nothing lands in the ended block. Fictional data.
-- The bug: at 0:00 the lock screen kept "DEFCON ATIVO" and a sale tapped minutes later was written
-- into the block that had ended (only the app closes a block, and it was suspended).
\set ON_ERROR_STOP on
-- section E uses the offline queue of build 46 (vant_quick_sincronizar), loaded as in case 87
create table if not exists public.competitions (id uuid primary key default gen_random_uuid(), starts_at timestamptz, ends_at timestamptz, status text);
create table if not exists public.competition_participants (id uuid primary key default gen_random_uuid(), competition_id uuid, user_id uuid);
\ir ../../migrations/20261205130000_vant_quick_venda_guardada.sql
\ir ../../migrations/20261209140000_vant_quick_guardada_apos_bloco.sql
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('u-' || p)::uuid $$;
create or replace function pg_temp.id(p text) returns uuid language sql immutable as $$ select md5('id-' || p)::uuid $$;
create or replace function pg_temp.esperar() returns void language sql as $$ update public.vant_quick_credenciais set ultimo_uso_em = now() - interval '5 seconds' $$;
-- the app's own writes to the block (identified as the ledger app: no "old client" mark)
create or replace function pg_temp.bloco(p_hora int, p_estado text, p_inicio timestamptz) returns void language plpgsql as $$
begin
  perform set_config('request.headers', '{"x-client-info":"vant-livro/2 supabase-js"}', false);
  update public.hourly_goal_blocks set timer_status = p_estado, timer_started_at = p_inicio where user_id = pg_temp.u('fim') and hour_index = p_hora;
  perform set_config('request.headers', '', false);
end $$;
create or replace function pg_temp.vendas() returns int language sql stable as $$ select count(*)::int from public.defcon_sales where user_id = pg_temp.u('fim') $$;
create or replace function pg_temp.feito(p_hora int) returns numeric language sql stable as $$ select achieved_amount from public.hourly_goal_blocks where user_id = pg_temp.u('fim') and hour_index = p_hora $$;

insert into auth.users (id) values (pg_temp.u('fim')) on conflict do nothing;   -- the review table points to the account
update public.defcon_persistencia_config set marcar_novas = true, vant_quick = true;
insert into public.defcon_persistencia_contas (user_id) values (pg_temp.u('fim'));
do $$
declare v uuid := gen_random_uuid();
begin
  insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (v, md5('u-fim')::uuid, (now() at time zone 'America/Sao_Paulo')::date, 200, 2, 'normal', 100);
  insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount, timer_status, timer_started_at) values
    (v, md5('u-fim')::uuid, 0, '8h', 100, 'running', now() - interval '20 minutes'), (v, md5('u-fim')::uuid, 1, '9h', 100, 'idle', null);
  insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks, current_block_index) values (md5('u-fim')::uuid, (now() at time zone 'America/Sao_Paulo')::date, 200, 'active', 2, 0);
end $$;
select t.logar(pg_temp.u('fim'));
select public.vant_quick_salvar_config(20, 'pix');
select public.vant_quick_emitir('iphone-fim-0001') ->> 'token' as tk \gset
reset role;

-- A. inside the hour: as always
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('a1'), 'atividade') as r \gset
select t.verdade('A1 20 min into the block: the sale is registered in block 1 (R$ 20)',
  ((:'r'::jsonb) ->> 'ok')::boolean and ((:'r'::jsonb) -> 'painel' ->> 'faturamentoBloco')::numeric = 20 and pg_temp.vendas() = 1);
select pg_temp.bloco(0, 'running', now() - interval '59 minutes 50 seconds');
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('a2'), 'widget') as r \gset
select t.verdade('A2 at 59:50: still this block''s sale', ((:'r'::jsonb) ->> 'ok')::boolean and pg_temp.feito(0) = 40);
select pg_temp.bloco(0, 'running', now() - interval '1 hour 4 seconds');
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('a3'), 'atividade') as r \gset
select t.verdade('A3 a tap made at 59:59 that arrives 4 s after the hour (network): still this block''s (10 s of tolerance)',
  ((:'r'::jsonb) ->> 'ok')::boolean and pg_temp.feito(0) = 60 and pg_temp.vendas() = 3);

-- B. the hour is over and the app has not closed the block (phone locked): nothing lands in it
select pg_temp.bloco(0, 'running', now() - interval '1 hour 3 minutes');
select usos_no_dia as usos from public.vant_quick_credenciais where user_id = pg_temp.u('fim') \gset
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('b1'), 'atividade') as r \gset
select t.verdade('B1 a sale tapped 3 min after 0:00 is refused: bloco_concluido',
  not ((:'r'::jsonb) ->> 'ok')::boolean and (:'r'::jsonb) ->> 'motivo' = 'bloco_concluido');
select t.verdade('B2 nothing was written: no sale row, the ended block keeps its R$ 60, the day too',
  pg_temp.vendas() = 3 and pg_temp.feito(0) = 60
  and not exists (select 1 from public.defcon_sales where id = pg_temp.id('b1'))
  and (public.vant_quick_painel(pg_temp.u('fim')) ->> 'faturamento')::numeric = 60);
select t.verdade('B3 the refusal carries the fresh panel (the phone redraws) with the block''s real end in the past',
  ((:'r'::jsonb) -> 'painel' ->> 'bloco')::int = 1 and ((:'r'::jsonb) -> 'painel' ->> 'blocoFim')::timestamptz < now());
select t.verdade('B4 a refused tap does not count against the day''s limit',
  (select usos_no_dia from public.vant_quick_credenciais where user_id = pg_temp.u('fim')) = :usos);
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'abordagem', pg_temp.id('b2'), 'atividade') as r \gset
select t.verdade('B5 an approach after the hour is refused the same way (it would count in the ended block)',
  (:'r'::jsonb) ->> 'motivo' = 'bloco_concluido' and not exists (select 1 from public.defcon_abordagens where id = pg_temp.id('b2')));
select t.verdade('B6 reading still works after the hour: the panel answers',
  ((public.vant_quick_executar(:'tk', 'painel', null, 'widget')) ->> 'ok')::boolean);
select t.verdade('B7 "did my tap land?" still works after the hour: a sale of the block answers "existe"',
  ((public.vant_quick_executar(:'tk', 'status', pg_temp.id('a1'), 'atividade')) ->> 'existe')::boolean);
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('a1'), 'atividade') as r \gset
select t.verdade('B8 the resend of a tap already applied inside the hour still answers "repetido" (never a refusal, never twice)',
  ((:'r'::jsonb) ->> 'ok')::boolean and ((:'r'::jsonb) ->> 'repetido')::boolean and pg_temp.vendas() = 3);

-- C. a paused block answers as before, even long after its start
select pg_temp.bloco(0, 'pausado', now() - interval '3 hours');
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('c1'), 'atividade') as r \gset
select t.verdade('C1 block paused: bloco_parado, as before', (:'r'::jsonb) ->> 'motivo' = 'bloco_parado');
-- the app resumes: it moves timer_started_at forward by the paused time, so the hour is not over
select pg_temp.bloco(0, 'running', now() - interval '30 minutes');
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('c2'), 'atividade') as r \gset
select t.verdade('C2 resumed (the app moved the block''s start): selling again in the same block, paused time never counts',
  ((:'r'::jsonb) ->> 'ok')::boolean and pg_temp.feito(0) = 80);

-- D. the seller opens the VANT: the app closes block 1 and starts block 2 (its own rules, untouched)
select pg_temp.bloco(0, 'finalizado', now() - interval '1 hour 6 minutes');
select pg_temp.bloco(1, 'running', now());
select set_config('request.headers', '{"x-client-info":"vant-livro/2 supabase-js"}', false) is not null as x \gset
update public.challenge_sessions set current_block_index = 1 where user_id = pg_temp.u('fim');
select set_config('request.headers', '', false) is not null as x \gset
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('d1'), 'atividade') as r \gset
select t.verdade('D1 next block running: the sale lands in block 2 (R$ 20), the day is R$ 100',
  ((:'r'::jsonb) ->> 'ok')::boolean and ((:'r'::jsonb) -> 'painel' ->> 'bloco')::int = 2
  and ((:'r'::jsonb) -> 'painel' ->> 'faturamentoBloco')::numeric = 20 and ((:'r'::jsonb) -> 'painel' ->> 'faturamento')::numeric = 100);
select t.verdade('D2 the ended block was never touched again: still R$ 80', pg_temp.feito(0) = 80 and pg_temp.feito(1) = 20);

-- E. Consolidated version (09/12): the refusal above must never catch a LEGITIMATE sale tapped before
--    the block's end, kept on the phone without a connection (build 46) and synced after the end.
--    Block 2 (index 1): its hour is over and the app has not closed it.
select pg_temp.bloco(1, 'running', now() - interval '1 hour 3 minutes');
select id as sessao from public.challenge_sessions where user_id = pg_temp.u('fim') \gset
select usos_no_dia as usos from public.vant_quick_credenciais where user_id = pg_temp.u('fim') \gset
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('e0'), 'atividade') as r \gset
select t.verdade('E1 a LIVE tap now is refused (the hour is over): bloco_concluido', (:'r'::jsonb) ->> 'motivo' = 'bloco_concluido');
-- the kept sale: tapped 13 min ago = 10 min BEFORE that block's end, with the block of the moment of the tap
select public.vant_quick_sincronizar(:'tk', pg_temp.id('e1'), 'atividade', now() - interval '13 minutes', 20, 'pix', null, 1, :'sessao'::uuid, 1, null) as r \gset
select t.verdade('E2 the sale tapped BEFORE the end and synced AFTER it is accepted (never bloco_concluido)',
  ((:'r'::jsonb) ->> 'ok')::boolean and (:'r'::jsonb) ->> 'motivo' is null);
select t.verdade('E3 ...written in ITS block, at the original time of the tap',
  (select block_index = 1 and abs(extract(epoch from (created_at - (now() - interval '13 minutes')))) < 2 from public.defcon_sales where id = pg_temp.id('e1')));
select t.verdade('E4 ...and counted once: block 2 goes from R$ 20 to R$ 40, block 1 keeps its R$ 80, the day is R$ 120',
  pg_temp.feito(1) = 40 and pg_temp.feito(0) = 80 and (public.vant_quick_painel(pg_temp.u('fim')) ->> 'faturamento')::numeric = 120);
select public.vant_quick_sincronizar(:'tk', pg_temp.id('e1'), 'atividade', now() - interval '13 minutes', 20, 'pix', null, 1, :'sessao'::uuid, 1, null) as r \gset
select t.verdade('E5 the same kept sale sent again: "repetido", still once', ((:'r'::jsonb) ->> 'repetido')::boolean and pg_temp.feito(1) = 40);
select t.verdade('E6 syncing kept sales does not spend the live taps'' daily limit',
  (select usos_no_dia from public.vant_quick_credenciais where user_id = pg_temp.u('fim')) = :usos);
-- a kept sale of the block the app already closed (block 1, index 0), synced even later
select public.vant_quick_sincronizar(:'tk', pg_temp.id('e2'), 'widget', now() - interval '1 hour 20 minutes', 20, 'pix', null, 1, :'sessao'::uuid, 0, null) as r \gset
select t.verdade('E7 a sale kept during a block the app has since CLOSED still lands in that block (R$ 80 -> R$ 100)',
  ((:'r'::jsonb) ->> 'ok')::boolean and pg_temp.feito(0) = 100 and pg_temp.feito(1) = 40);

-- F. Rick, 09/12: the same rule with or without a connection. A sale an OLDER build kept on the phone
--    after its block's hour was over is never written and never lost: it waits for review.
--    Block 2 (index 1) started 1 h 03 min ago: its hour ended 3 minutes ago.
select public.vant_quick_sincronizar(:'tk', pg_temp.id('f0'), 'widget', now() - interval '2 minutes 30 seconds', 20, 'pix', null, 1, :'sessao'::uuid, 1, null) as r \gset
select t.verdade('F1 tapped 30 s after the end (the phone''s clock can be a little off): still that block''s sale (1 min of tolerance)',
  ((:'r'::jsonb) ->> 'ok')::boolean and pg_temp.feito(1) = 60);
select public.vant_quick_sincronizar(:'tk', pg_temp.id('f1'), 'widget', now() - interval '1 minute', 35, 'pix', null, 1, :'sessao'::uuid, 1, null) as r \gset
select t.verdade('F2 tapped 2 min after the end, kept by an older build: not registered, sent to review',
  not ((:'r'::jsonb) ->> 'ok')::boolean and (:'r'::jsonb) ->> 'motivo' = 'revisao_bloco_concluido');
select t.verdade('F3 nothing was written: no sale row, block 2 keeps R$ 60, block 1 its R$ 100, the day R$ 160',
  not exists (select 1 from public.defcon_sales where id = pg_temp.id('f1'))
  and pg_temp.feito(1) = 60 and pg_temp.feito(0) = 100 and (public.vant_quick_painel(pg_temp.u('fim')) ->> 'faturamento')::numeric = 160);
select t.verdade('F4 nothing was lost: the review row keeps the time, price, method, session and block of the tap',
  (select motivo = 'bloco_concluido' and (dados ->> 'valor')::numeric = 35 and dados ->> 'metodo' = 'pix' and dados ->> 'sessao' = :'sessao'
          and (dados ->> 'bloco')::int = 1 and abs(extract(epoch from ((dados ->> 'quando')::timestamptz - (now() - interval '1 minute')))) < 2
     from public.vant_quick_revisao where id = pg_temp.id('f1') and user_id = pg_temp.u('fim')));
-- the app closes block 2; the phone sends the kept sale again
select pg_temp.bloco(1, 'finalizado', now() - interval '1 hour 3 minutes');
select public.vant_quick_sincronizar(:'tk', pg_temp.id('f1'), 'widget', now() - interval '1 minute', 35, 'pix', null, 1, :'sessao'::uuid, 1, null) as r \gset
select t.verdade('F5 sent again later: the same answer, still one review row, still no sale (never moved to another block)',
  (:'r'::jsonb) ->> 'motivo' = 'revisao_bloco_concluido' and not exists (select 1 from public.defcon_sales where id = pg_temp.id('f1'))
  and (select count(*) from public.vant_quick_revisao where id = pg_temp.id('f1')) = 1 and pg_temp.vendas() = 8);
select public.vant_quick_sincronizar(:'tk', pg_temp.id('f2'), 'atividade', now() - interval '1 minute', 20, 'pix', null, 1, :'sessao'::uuid, null, null) as r \gset
select t.verdade('F6 the phone sent no block: the session''s current block decides, and its hour is over: review too',
  (:'r'::jsonb) ->> 'motivo' = 'revisao_bloco_concluido' and not exists (select 1 from public.defcon_sales where id = pg_temp.id('f2')));
select t.verdade('F7 through all of this the sales written before stay exactly as they were (R$ 100 + R$ 60)',
  pg_temp.feito(0) = 100 and pg_temp.feito(1) = 60);

