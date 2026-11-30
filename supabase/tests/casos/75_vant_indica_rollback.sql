-- VANT Indica rollback (supabase/rollback/20261130170000_vant_indica_rollback.sql): the partner program comes back
-- exactly as before, every Indica row is kept, and the old rule never pays an Indica partner afterwards.
\set ON_ERROR_STOP on
\ir ../schema/11_parceiros.sql
create or replace function public.is_orbis_crm() returns boolean language sql stable as $$ select public.is_orbis_admin() $$;
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('rb-' || p)::uuid $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['af', 'cli', 'velho']) x;
insert into public.profiles (user_id, nickname, email, cpf, created_at) values
  (pg_temp.u('af'), 'Afiliado', 'af@t.v', '11111111111', now() - interval '90 days'),
  (pg_temp.u('cli'), 'Cliente', 'cli@t.v', '22222222222', now() - interval '1 day'),
  (pg_temp.u('velho'), 'Velho', 'velho@t.v', '33333333333', now() - interval '1 day');
insert into public.subscriptions (user_id, status, current_period_end) values (pg_temp.u('af'), 'active', now() + interval '10 days');
insert into public.parceiros (code, slug, nome, tipo, pct_recorrente, pct_bonus_primeira) values ('ANA5', 'ana5', 'Ana', 'afiliado', 10, 5);

\ir ../../migrations/20261130170000_vant_indica.sql

update public.parc_config set valor = 'true' where chave = 'indica_aberto';
select t.logar(pg_temp.u('af'));
select public.indica_participar('2026-11-30');
update public.profiles set origem_ref = (select code from public.parceiros where tipo = 'indica') where user_id = pg_temp.u('cli');
insert into public.hotmart_eventos (event_type, purchase_id, user_id, valor, recebido_em, payload)
values ('PURCHASE_APPROVED', 'RB-1', pg_temp.u('cli'), 49.90, now(), '{"data":{"purchase":{"payment":{"type":"PIX"}}}}');
select public.parc_sync();
create temp table antes as select count(*) n from public.parc_cobrancas where tipo = 'indica';

\ir ../../rollback/20261130170000_vant_indica_rollback.sql

-- md5(prosrc) read in PRODUCTION on 30/11/2026 (before the Indica migration)
select t.verdade('R1 the four shared functions are byte-identical to production',
  (select count(*) from pg_proc p join (values ('parc_sync', 'ca270439d01eff1222276ec029e6c95e'), ('parc_fixar_minha_origem', '10e6e539819d5dcf35bf0edcffe80abe'),
     ('crm_afiliados', 'f626d77fb75203fa65d1887f47210160'), ('crm_comissao_pagar', '71d87b04b12f41e9899a63abe730add2')) v(n, h)
     on p.proname = v.n and md5(p.prosrc) = v.h where p.pronamespace = 'public'::regnamespace) = 4);
select t.verdade('R2 every Indica function is gone',
  not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and (proname like 'indica%' or proname like 'crm_indica%')));
select t.verdade('R3 the data stays: the Indica partner (blocked), its commission, the tables',
  (select count(*) from public.parc_cobrancas where tipo = 'indica') = (select n from antes) and (select n from antes) = 1
  and (select status from public.parceiros where tipo = 'indica') = 'bloqueado'
  and to_regclass('public.parc_saques') is not null and to_regclass('public.indica_decisoes') is not null);
select t.verdade('R4 plan names back to production', (select string_agg(nome, ',' order by slug) from public.parc_planos) = 'Mensal,Plus,Pro');
update public.profiles set origem_ref = 'ANA5' where user_id = pg_temp.u('velho');
insert into public.hotmart_eventos (event_type, purchase_id, user_id, valor, recebido_em, payload)
values ('PURCHASE_APPROVED', 'RB-2', pg_temp.u('velho'), 29.90, now(), '{"data":{"commissions":[{"source":"PRODUCER","value":24.52}]}}');
select public.parc_sync();
select t.verdade('R5 the restored program pays the old partner as always and never treats the Indica partner as an old one',
  (select comissao from public.parc_cobrancas where purchase_id = 'RB-2') = 3.68
  and (select count(*) from public.parc_cobrancas where purchase_id = 'RB-1') = 1);
