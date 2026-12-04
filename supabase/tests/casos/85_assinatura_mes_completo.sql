-- Subscriptions (04/12/2026, Rick): a full period per payment, renewal after a late payment, each
-- charge applied once, and safe linking of a payment to an account. Fictional data.
\set ON_ERROR_STOP on
\ir ../../migrations/20261204190000_assinatura_mes_completo_vinculo_seguro.sql
create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
-- a paid charge as the webhook stores it BEFORE deciding the access
create or replace function pg_temp.pago(tx text, sub text, valor numeric default 49.9, pago_em timestamptz default now(), plano text default 'Vant Pro', recebido timestamptz default now())
returns void language sql as $$
  insert into public.hotmart_eventos (event_type, purchase_id, subscription_id, valor, recebido_em, payload)
  values ('PURCHASE_APPROVED', tx, sub, valor, recebido, jsonb_build_object('data', jsonb_build_object(
    'purchase', jsonb_build_object('approved_date', (extract(epoch from pago_em) * 1000)::bigint, 'payment', jsonb_build_object('installments_number', 1)),
    'subscription', jsonb_build_object('plan', jsonb_build_object('name', plano))))) $$;
create or replace function pg_temp.ativar(u uuid, sub text, tx text, fim timestamptz, complete boolean default false) returns text language sql as $$
  select public.hotmart_acesso_aplicar(u, 'ativar', sub, tx, fim, complete) $$;
create or replace function pg_temp.fim(u uuid) returns timestamptz language sql as $$ select current_period_end from public.subscriptions where user_id = u $$;
create or replace function pg_temp.dias(a timestamptz, b timestamptz) returns numeric language sql as $$ select round(extract(epoch from b - a) / 86400) $$;
insert into f select k, t.vendedor(k) from unnest(array['em_dia', 'atrasado', 'tolerancia', 'anual', 'parcelado', 'zero', 'dupla', 'outra', 'webhook_tarde', 'antigo', 'anual_nome', 'longo']) k;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);

-- S1 renewal paid ON TIME (due in 2 days; Hotmart's next charge = the same day next month): same as before
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('em_dia'), 'hotmart', 'active', now() + interval '2 days', now() + interval '5 days', 'SUB-1');
select pg_temp.pago('HP-1', 'SUB-1');
select (select current_period_end + interval '1 month' from public.subscriptions where user_id = pg_temp.id('em_dia')) as prox \gset
select pg_temp.ativar(pg_temp.id('em_dia'), 'SUB-1', 'HP-1', :'prox'::timestamptz);
select t.verdade('S1 on time: ends exactly on Hotmart''s next charge (the fixed due day)', pg_temp.fim(pg_temp.id('em_dia')) = :'prox'::timestamptz);

-- S2 renewal paid 10 days late, access BLOCKED (grace over): before, only the 20 days left; now a full month
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('atrasado'), 'hotmart', 'expired', now() - interval '10 days', now() - interval '7 days', 'SUB-2');
select pg_temp.pago('HP-2', 'SUB-2');
select pg_temp.ativar(pg_temp.id('atrasado'), 'SUB-2', 'HP-2', now() + interval '20 days') as r \gset
select t.verdade('S2 paid after the block: a full month from the payment (not the 20 days left)',
  :'r' = 'ativada' and pg_temp.fim(pg_temp.id('atrasado')) between now() + interval '28 days' and now() + interval '31 days 1 hour');
select pg_temp.fim(pg_temp.id('atrasado')) as fim_atrasado \gset
-- S3 the NEXT payment, on time (Hotmart charges on the fixed day, 20 days from now): never loses the 10 days
select pg_temp.pago('HP-3', 'SUB-2');
select pg_temp.ativar(pg_temp.id('atrasado'), 'SUB-2', 'HP-3', now() + interval '30 days');
select t.verdade('S3 next payment: a full month after the period already paid',
  pg_temp.fim(pg_temp.id('atrasado')) >= :'fim_atrasado'::timestamptz + interval '28 days');
select t.verdade('S3b ... and the 3-day block moves with it', (select grace_until = current_period_end + interval '3 days' from public.subscriptions where user_id = pg_temp.id('atrasado')));

-- S4 the same charge sent again (APPROVED, then RENEWAL, then a resent webhook): applied once
select pg_temp.fim(pg_temp.id('atrasado')) as antes \gset
select t.verdade('S4 the same charge again changes nothing (ja_aplicada)',
  pg_temp.ativar(pg_temp.id('atrasado'), 'SUB-2', 'HP-3', now() + interval '30 days') = 'ja_aplicada'
  and pg_temp.fim(pg_temp.id('atrasado')) = :'antes'::timestamptz);
select t.igual('S4b one row per charge', (select count(*) from public.hotmart_periodos_aplicados where transacao = 'HP-3'), 1);

-- S2c paid 2 days late, still WITHIN the 3-day grace: keeps the usual due day
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('tolerancia'), 'hotmart', 'past_due', now() - interval '2 days', now() + interval '1 day', 'SUB-T');
select (now() - interval '2 days' + interval '1 month') as prox_t \gset
select pg_temp.pago('HP-T', 'SUB-T');
select pg_temp.ativar(pg_temp.id('tolerancia'), 'SUB-T', 'HP-T', :'prox_t'::timestamptz);
select t.verdade('S2c within the grace: the usual due day (no extra days)', abs(extract(epoch from pg_temp.fim(pg_temp.id('tolerancia')) - :'prox_t'::timestamptz)) < 2);

-- S5 annual plan paid after the block: keeps Hotmart's date (annual is not changed)
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('anual'), 'hotmart', 'expired', now() - interval '5 days', now() - interval '2 days', 'SUB-5');
select pg_temp.pago('HP-5', 'SUB-5', 399);
select pg_temp.ativar(pg_temp.id('anual'), 'SUB-5', 'HP-5', now() + interval '360 days');
select t.igual('S5 annual: Hotmart''s date, unchanged', pg_temp.dias(now(), pg_temp.fim(pg_temp.id('anual'))), 360);

-- S5b an instalment (parcelamento) paid after the block: keeps Hotmart's date
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('parcelado'), 'hotmart', 'expired', now() - interval '10 days', now() - interval '7 days', 'SUB-P');
insert into public.hotmart_eventos (event_type, purchase_id, subscription_id, valor, payload)
values ('PURCHASE_APPROVED', 'HP-P', 'SUB-P', 34.99, '{"data":{"purchase":{"payment":{"installments_number":12}}}}');
select pg_temp.ativar(pg_temp.id('parcelado'), 'SUB-P', 'HP-P', now() + interval '20 days');
select t.igual('S5b instalments: Hotmart''s date, unchanged', pg_temp.dias(now(), pg_temp.fim(pg_temp.id('parcelado'))), 20);

-- S6 a charge of R$ 0 (or an event the webhook could not store) keeps Hotmart's date
select pg_temp.pago('HP-6', 'SUB-6', 0);
select pg_temp.ativar(pg_temp.id('zero'), 'SUB-6', 'HP-6', now() + interval '3 days');
select t.igual('S6 no paid charge: no extra period (3 days, as Hotmart says)', pg_temp.dias(now(), pg_temp.fim(pg_temp.id('zero'))), 3);

-- S7 PURCHASE_COMPLETE after APPROVED: only confirms (unchanged rule)
select t.verdade('S7 COMPLETE never extends', pg_temp.ativar(pg_temp.id('em_dia'), 'SUB-1', 'HP-1C', now() + interval '60 days', true) = 'complete_ignorado');

-- S8 another subscription's payment never shortens access paid further ahead (unchanged rule)
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('outra'), 'hotmart', 'active', now() + interval '90 days', now() + interval '93 days', 'SUB-PRO');
select t.verdade('S8 an older plan''s charge does not cut the Pro paid ahead',
  pg_temp.ativar(pg_temp.id('outra'), 'SUB-VELHA', null, now() + interval '10 days') = 'outra_assinatura_paga_mais_longe');

-- W1 the webhook arrives 5 days after the payment (made after the block): counts from the PAYMENT date
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('webhook_tarde'), 'hotmart', 'expired', now() - interval '20 days', now() - interval '17 days', 'SUB-W');
select pg_temp.pago('HP-W', 'SUB-W', 49.9, now() - interval '5 days');
select pg_temp.ativar(pg_temp.id('webhook_tarde'), 'SUB-W', 'HP-W', now() + interval '10 days');
select t.verdade('W1 late webhook: a month from the payment date (about 25 days left), not from the arrival',
  pg_temp.fim(pg_temp.id('webhook_tarde')) between now() + interval '24 days' and now() + interval '27 days');

-- W2 a charge first received BEFORE the migration, sent again by Hotmart now: never a new extra period
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('antigo'), 'hotmart', 'expired', now() - interval '10 days', now() - interval '7 days', 'SUB-A');
select pg_temp.pago('HP-A', 'SUB-A', 49.9, now() - interval '2 days', 'Vant Pro', public.assinatura_regra_desde() - interval '1 day');
select pg_temp.ativar(pg_temp.id('antigo'), 'SUB-A', 'HP-A', now() + interval '20 days');
select t.igual('W2 resend of a charge from before the migration: Hotmart''s date (old rule)', pg_temp.dias(now(), pg_temp.fim(pg_temp.id('antigo'))), 20);

-- W3 a plan named "Anual" is annual even with a near date: Hotmart's date
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('anual_nome'), 'hotmart', 'expired', now() - interval '10 days', now() - interval '7 days', 'SUB-AN');
select pg_temp.pago('HP-AN', 'SUB-AN', 319.08, now(), 'VANT Pro Anual');
select pg_temp.ativar(pg_temp.id('anual_nome'), 'SUB-AN', 'HP-AN', now() + interval '20 days');
select t.igual('W3 plan named anual: never treated as monthly', pg_temp.dias(now(), pg_temp.fim(pg_temp.id('anual_nome'))), 20);

-- W4 access already paid far ahead (e.g. 60 days) is preserved and the month is added on top
insert into public.subscriptions (user_id, provider, status, current_period_end, grace_until, hotmart_subscription_id)
values (pg_temp.id('longo'), 'hotmart', 'active', now() + interval '60 days', now() + interval '63 days', 'SUB-L');
select pg_temp.pago('HP-L', 'SUB-L');
select pg_temp.ativar(pg_temp.id('longo'), 'SUB-L', 'HP-L', now() + interval '30 days');
select t.verdade('W4 access already acquired is never shortened: the end already paid + one month',
  pg_temp.fim(pg_temp.id('longo')) > now() + interval '87 days');  -- 60 days + 1 calendar month

-- linking: a CPF in profiles links only when ONE account has it
update public.profiles set cpf = '123.456.789-09' where user_id = pg_temp.id('dupla');
select t.verdade('V1 a CPF of one account links to it', public.orbis_achar_usuario('', '12345678909') = pg_temp.id('dupla'));
update public.profiles set cpf = '12345678909' where user_id = pg_temp.id('zero');
select t.verdade('V2 the same CPF in two accounts: never linked automatically', public.orbis_achar_usuario('', '12345678909') is null);
select set_config('request.jwt.claims', '', false);
