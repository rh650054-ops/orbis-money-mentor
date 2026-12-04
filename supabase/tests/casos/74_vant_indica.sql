-- VANT Indica (Rick, 30/11/2026): the self-service affiliate door to the existing partner program.
-- The partner program is loaded as it is in production (schema/11_parceiros.sql), an old partner is
-- computed by the OLD parc_sync first, then the migration is applied and everything is checked again.
\set ON_ERROR_STOP on
\ir ../schema/11_parceiros.sql
create extension if not exists dblink;
create or replace function public.is_orbis_crm() returns boolean language sql stable as $$
  select coalesce(current_setting('teste.crm', true), '') = 'on' or public.is_orbis_admin() $$;

create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('indica-' || p)::uuid $$;
-- a person: auth user + profile (created p_dias ago) + optional active Hotmart subscription
create or replace function pg_temp.pessoa(p text, p_ativo boolean default false, p_dias int default 1, p_cpf text default null) returns uuid language plpgsql as $$
declare u uuid := pg_temp.u(p);
begin
  insert into auth.users (id) values (u) on conflict do nothing;
  insert into public.profiles (user_id, nickname, email, cpf, phone, created_at)
  values (u, initcap(p) || ' Silva', p || '@teste.vant', coalesce(p_cpf, lpad((abs(hashtext(p)) % 99999999999)::text, 11, '0')),
          '119' || lpad((abs(hashtext(p || 'f')) % 99999999)::text, 8, '0'), now() - make_interval(days => p_dias))
  on conflict (user_id) do nothing;
  if p_ativo then
    insert into public.subscriptions (user_id, status, current_period_end) values (u, 'active', now() + interval '20 days')
    on conflict (user_id) do update set status = 'active', current_period_end = excluded.current_period_end;
  end if;
  return u;
end $$;
-- a Hotmart event as the webhook stores it
create or replace function pg_temp.compra(p_user uuid, p_purchase text, p_valor numeric, p_oferta text default '8qbxvm9p',
  p_tipo text default 'CREDIT_CARD', p_parcelas int default 1, p_rec int default 1, p_evento text default 'PURCHASE_APPROVED',
  p_sck text default 'orbis_app', p_oferta_nome text default null, p_full numeric default null) returns void language sql as $$
  insert into public.hotmart_eventos (event_type, purchase_id, subscription_id, buyer_email, buyer_cpf, valor, user_id, origem_src, eh_renovacao, recebido_em, payload)
  select p_evento, p_purchase, 'sub-' || p_purchase, pr.email, pr.cpf, p_valor, p_user, p_sck, p_rec > 1, now(),
    jsonb_build_object('data', jsonb_build_object(
      'product', jsonb_build_object('warranty_date', to_char((now() + interval '7 days') at time zone 'UTC', 'YYYY-MM-DD"T"00:00:00"Z"')),
      'purchase', jsonb_build_object('price', jsonb_build_object('value', p_valor), 'full_price', jsonb_build_object('value', coalesce(p_full, p_valor)),
        'offer', jsonb_build_object('code', p_oferta, 'name', p_oferta_nome), 'recurrence_number', p_rec,
        'payment', jsonb_build_object('type', p_tipo, 'installments_number', p_parcelas)),
      'commissions', jsonb_build_array(jsonb_build_object('source', 'PRODUCER', 'value', round(p_valor * 0.82, 2)))))
    from public.profiles pr where pr.user_id = p_user
$$;
create or replace function pg_temp.erro(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'sem erro'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.saldo(p_code text, p_campo text) returns numeric language plpgsql as $$ begin return (public.indica_saldo(p_code) ->> p_campo)::numeric; end $$;
create or replace function pg_temp.codigo(p text) returns text language sql as $$ select code from public.parceiros where user_id = pg_temp.u(p) $$;

-- ============================================================ before the migration: an old partner
insert into public.parceiros (code, slug, nome, tipo, pct_recorrente, pct_bonus_primeira, whatsapp)
values ('ZECK5', 'zeck5', 'Zeck', 'influenciador', 7, 43, '11988887777'), ('ANA5', 'ana5', 'Ana', 'afiliado', 10, 5, null);
select pg_temp.pessoa('cliente_zeck', true, 3);
update public.profiles set origem_ref = 'ZECK5' where user_id = pg_temp.u('cliente_zeck');
select pg_temp.compra(pg_temp.u('cliente_zeck'), 'HP-ZECK-1', 29.90);
select public.parc_sync();
create temp table antes as select purchase_id, code, tipo, bruto, liquido, pct_aplicado, pct_bonus, comissao, status from public.parc_cobrancas;

\ir ../../migrations/20261130170000_vant_indica.sql
update public.parc_config set valor = 'true' where chave = 'indica_libera_real_automatico';   -- sections C-F: as after Rick's confirmation

-- ============================================================ A) old partners: nothing changes
select t.verdade('A1 the commission computed before the migration is untouched',
  (select count(*) from public.parc_cobrancas c join antes a using (purchase_id, code, tipo, bruto, liquido, pct_aplicado, pct_bonus, comissao, status)) = 1);
select pg_temp.pessoa('cliente_ana', true, 2);
update public.profiles set origem_ref = 'ANA5' where user_id = pg_temp.u('cliente_ana');
select pg_temp.compra(pg_temp.u('cliente_ana'), 'HP-ANA-1', 29.90);
select public.parc_sync();
select t.igual('A2 a new old-partner purchase gets the old formula (líquido 24.52 x 15% = 3.68), confirmed at once',
  (select comissao from public.parc_cobrancas where purchase_id = 'HP-ANA-1' and tipo = 'nova' and status = 'confirmada'), 3.68);
select t.igual('A3 the influencer keeps 50% of the líquido on the first charge',
  (select comissao from public.parc_cobrancas where purchase_id = 'HP-ZECK-1'), round(round(29.90 * 0.82, 2) * 0.50, 2));
select t.verdade('A4 plan names: display only, slugs and ranges unchanged',
  (select string_agg(slug || ':' || nome || ':' || bruto_min || '-' || bruto_max, ',' order by slug) from public.parc_planos)
  = 'mensal:Essencial:0.01-45.00,plus:Pro mensal:45.01-90.00,pro:Pro anual:90.01-999.00');

-- ============================================================ B) joining the program
select pg_temp.pessoa('rodrigo', true, 200);         -- paying subscriber: the affiliate
select t.logar(pg_temp.u('rodrigo'));
select t.verdade('B0 homologation: while closed, only the test accounts can join (the app hides it)',
  pg_temp.erro($$select public.indica_participar('2026-11-30')$$) like '%em_homologacao%' and public.indica_painel() is null);
update public.parc_config set valor = 'true' where chave = 'indica_aberto';
select pg_temp.pessoa('semplano', false, 200);
select t.logar(pg_temp.u('semplano'));
select t.verdade('B1 only active subscribers can join', pg_temp.erro($$select public.indica_participar('2026-11-30')$$) like '%precisa_assinatura_ativa%');
select t.verdade('B2 not joined: the panel says so and shows the rules',
  (select (j ->> 'participa')::boolean = false and (j -> 'regras' ->> 'saque_minimo')::numeric = 50 from public.indica_painel() j));
select t.logar(pg_temp.u('rodrigo'));
select t.verdade('B3 old terms are refused', pg_temp.erro($$select public.indica_participar('2020-01-01')$$) like '%termos_desatualizados%');
select public.indica_participar('2026-11-30');
select public.indica_participar('2026-11-30');
select t.igual('B4 joining twice creates one partner only', (select count(*) from public.parceiros where user_id = pg_temp.u('rodrigo')), 1);
select t.verdade('B5 own exclusive code: 8 characters without 0/O/1/I/L, VANT- id, /i/ link, 30%',
  (select code ~ '^[2-9ABCDEFGHJKMNPQRSTUVWXYZ]{8}$' and tipo = 'indica' and comissao = 30 and termos_versao = '2026-11-30' and slug = code
     from public.parceiros where user_id = pg_temp.u('rodrigo'))
  and (select j ->> 'vant_id' = 'VANT-' || pg_temp.codigo('rodrigo') and j ->> 'link' like '%/i/' || pg_temp.codigo('rodrigo') from public.indica_painel() j));
create temp table cods as select public.indica_gerar_codigo() c from generate_series(1, 10000);
select t.verdade('B6 10 000 generated codes: all distinct, none carries personal data',
  (select count(distinct c) = 10000 and bool_and(c ~ '^[2-9ABCDEFGHJKMNPQRSTUVWXYZ]{8}$') from cods));
select pg_temp.pessoa('camila', true, 150);
select t.logar(pg_temp.u('camila'));
select public.indica_participar('2026-11-30');
select pg_temp.pessoa('zeckapp', true, 50);
update public.profiles set phone = '11988887777' where user_id = pg_temp.u('zeckapp');
select t.logar(pg_temp.u('zeckapp'));
select t.verdade('B7 an influencer with a contract cannot become an Indica affiliate', pg_temp.erro($$select public.indica_participar('2026-11-30')$$) like '%ja_e_parceiro%');

-- ============================================================ C) attribution and commissions
-- referred accounts: the account is stamped by the link, then they buy
create or replace function pg_temp.indicado(p text, p_afiliado text, p_dias int default 2) returns uuid language plpgsql as $$
declare u uuid := pg_temp.pessoa(p, false, p_dias);
begin
  perform t.logar(u);
  perform public.parc_fixar_minha_origem(pg_temp.codigo(p_afiliado));
  return u;
end $$;
select pg_temp.indicado('ana_p', 'rodrigo');
select pg_temp.indicado('marcos', 'rodrigo');
select pg_temp.indicado('bruno', 'rodrigo');
select pg_temp.indicado('julia', 'rodrigo');
select pg_temp.indicado('renato', 'rodrigo');
select pg_temp.indicado('antigo', 'rodrigo');
select pg_temp.indicado('davi', 'rodrigo');
select t.verdade('C1 the referred account carries the affiliate code (the account decides)',
  (select origem_ref from public.profiles where user_id = pg_temp.u('ana_p')) = pg_temp.codigo('rodrigo'));
select pg_temp.compra(pg_temp.u('ana_p'), 'HP-ANA-P', 29.90);
select pg_temp.compra(pg_temp.u('ana_p'), 'HP-ANA-P', 29.90, p_evento => 'PURCHASE_COMPLETE');   -- the same purchase again
select pg_temp.compra(pg_temp.u('marcos'), 'HP-MARCOS', 22.00, p_oferta => '8qbxvm9p', p_tipo => 'PIX');   -- coupon / discount, paid by Pix
select pg_temp.compra(pg_temp.u('bruno'), 'HP-BRUNO', 337.45, p_oferta => 'ew11enu0', p_parcelas => 12, p_full => 418.80);
select pg_temp.compra(pg_temp.u('julia'), 'HP-JULIA', 337.45, p_oferta => 'ew11enu0', p_tipo => 'HOTMART_INSTALLMENTS', p_parcelas => 12);
select pg_temp.compra(pg_temp.u('renato'), 'HP-RENATO', 49.90, p_oferta => '5y86n311', p_rec => 2);   -- a renewal
-- "antigo" had paid before with another account e-mail? here: the same CPF bought last month
insert into public.hotmart_eventos (event_type, purchase_id, buyer_cpf, valor, recebido_em)
select 'PURCHASE_APPROVED', 'HP-ANTIGO-0', cpf, 29.90, now() - interval '40 days' from public.profiles where user_id = pg_temp.u('antigo');
select pg_temp.compra(pg_temp.u('antigo'), 'HP-ANTIGO', 29.90);
select public.parc_sync();
select public.parc_sync();     -- a second hour: nothing doubles
select t.igual('C2 the full payment: 30% of R$ 29,90', (select comissao from public.parc_cobrancas where purchase_id = 'HP-ANA-P'), 8.97);
select t.igual('C3 duplicated webhook + two syncs: one commission', (select count(*) from public.parc_cobrancas where purchase_id = 'HP-ANA-P'), 1);
select t.igual('C4 a discount reduces the commission in proportion (R$ 22,00 -> 6,60)', (select comissao from public.parc_cobrancas where purchase_id = 'HP-MARCOS'), 6.60);
select t.igual('C5 annual in 12x on the card: 30% of the price without interest (337,45 -> 101,24)',
  (select comissao from public.parc_cobrancas where purchase_id = 'HP-BRUNO' and status = 'pendente'), 101.24);
select t.verdade('C6 annual installments outside the card: em análise, never in the balance',
  (select status = 'em_analise' and motivo = 'parcelado_sem_cartao' from public.parc_cobrancas where purchase_id = 'HP-JULIA'));
select t.verdade('C7 renewal: no commission', not exists (select 1 from public.parc_cobrancas where purchase_id = 'HP-RENATO')
  and (select motivo from public.indica_decisoes where purchase_id = 'HP-RENATO') = 'renovacao');
select t.verdade('C8 not the first payment (same CPF paid before): no commission',
  (select motivo from public.indica_decisoes where purchase_id = 'HP-ANTIGO') = 'nao_e_primeiro_pagamento');
select t.verdade('C9 Pix (Hotmart releases in 2 days): one day after the guarantee date of the purchase itself',
  (select libera_em = (((now() + interval '7 days') at time zone 'UTC')::date + 1)::timestamp at time zone 'America/Sao_Paulo' and status = 'pendente'
     from public.parc_cobrancas where purchase_id = 'HP-MARCOS'));
select t.verdade('C9b card (Hotmart releases in 30 days): only when the money is released to VANT, never earlier',
  (select bool_and(libera_em between now() + interval '29 days 23 hours' and now() + interval '30 days 1 hour' and status = 'pendente')
     from public.parc_cobrancas where purchase_id in ('HP-ANA-P', 'HP-BRUNO')));
select t.verdade('C10 the plan comes from the offer code, not from a price range',
  (select string_agg(plano, ',' order by purchase_id) from public.parc_cobrancas where purchase_id in ('HP-ANA-P', 'HP-BRUNO', 'HP-MARCOS')) = 'essencial,pro_anual,essencial');
select t.igual('C11 nothing is available before the date', pg_temp.saldo(pg_temp.codigo('rodrigo'), 'disponivel'), 0);
select t.igual('C12 pending shows 8,97 + 6,60 + 101,24', pg_temp.saldo(pg_temp.codigo('rodrigo'), 'pendente'), 116.81);
select t.logar(pg_temp.u('rodrigo'));
select t.verdade('C12b below the minimum (nothing available yet): no withdrawal', pg_temp.erro($$select public.indica_pedir_saque('cpf', '12345678909')$$) like '%abaixo_do_minimo%');

-- 90 days, self-referral, inactive affiliate, influencer conflict, sck divergence, Apple
select pg_temp.pessoa('tardio', false, 100);     -- stamped at its sign-up, 100 days ago
update public.profiles set origem_ref = pg_temp.codigo('rodrigo') where user_id = pg_temp.u('tardio');
select pg_temp.compra(pg_temp.u('tardio'), 'HP-TARDIO', 29.90);
-- an account of the affiliate himself (same e-mail) stamped with his code: refused at the purchase
select pg_temp.pessoa('rodrigo3', false, 1);
update public.profiles set email = (select email from public.profiles where user_id = pg_temp.u('rodrigo')), origem_ref = pg_temp.codigo('rodrigo')
 where user_id = pg_temp.u('rodrigo3');
select pg_temp.compra(pg_temp.u('rodrigo3'), 'HP-RODRIGO3', 29.90);
select pg_temp.pessoa('rodrigo2', false, 1, (select cpf from public.profiles where user_id = pg_temp.u('rodrigo')));
select t.logar(pg_temp.u('rodrigo2'));
create temp table c14 as select public.parc_fixar_minha_origem(pg_temp.codigo('rodrigo')) r;
select t.verdade('C14 a second account with the affiliate CPF cannot use his code',
  (select r from c14) is null
  and exists (select 1 from public.parc_alertas where tipo = 'autoindicacao' and user_id = pg_temp.u('rodrigo2')));
select pg_temp.indicado('zeca', 'rodrigo');
select pg_temp.compra(pg_temp.u('zeca'), 'HP-ZECA', 29.90, p_oferta_nome => 'ZECK5');      -- bought with the influencer coupon
select pg_temp.indicado('sara', 'rodrigo');
select pg_temp.compra(pg_temp.u('sara'), 'HP-SARA', 29.90, p_sck => pg_temp.codigo('camila'));
insert into public.apple_assinaturas (original_transaction_id, user_id, direito, nivel, anual, ambiente, status, expira_em, assinado_em)
values ('2000001', pg_temp.u('davi'), 'plano', 'pro', true, 'Production', 'ativa', now() + interval '1 year', now());
select public.parc_sync();
select t.verdade('C13 self-referral at the purchase (same e-mail as the affiliate): no commission, alert',
  (select motivo from public.indica_decisoes where purchase_id = 'HP-RODRIGO3') = 'autoindicacao'
  and exists (select 1 from public.parc_alertas where tipo = 'autoindicacao' and chave = 'HP-RODRIGO3'));
select t.verdade('C15 outside the 90 days from the referred sign-up: no commission',
  (select motivo from public.indica_decisoes where purchase_id = 'HP-TARDIO') = 'fora_do_prazo');
select t.verdade('C16 one acquisition never pays two partners: the influencer coupon keeps it with the influencer',
  (select count(*) from public.parc_cobrancas where purchase_id = 'HP-ZECA') = 1
  and (select code from public.parc_cobrancas where purchase_id = 'HP-ZECA') = 'ZECK5'
  and exists (select 1 from public.parc_alertas where tipo = 'conflito_parceiro' and chave = 'HP-ZECA'));
select t.verdade('C17 a different sck: the account still decides, the divergence is logged',
  (select code from public.parc_cobrancas where purchase_id = 'HP-SARA') = pg_temp.codigo('rodrigo')
  and exists (select 1 from public.parc_alertas where tipo = 'sck_divergente' and chave = 'HP-SARA'));
select t.verdade('C18 Apple purchase: em análise, without value',
  (select status = 'em_analise' and comissao = 0 and origem = 'apple' from public.parc_cobrancas where purchase_id = 'apple:2000001'));
select t.verdade('C19 the database refuses a second paid acquisition for the same purchase',
  pg_temp.erro($$insert into public.parc_cobrancas (purchase_id, code, tipo, ocorreu_em) values ('HP-ANA-P', 'ZECK5', 'nova', now())$$) like '%parc_cobrancas_aquisicao_unica%');

-- inactive affiliate: keeps what he has, earns nothing new; reactivating does not bring it back
update public.subscriptions set status = 'canceled' where user_id = pg_temp.u('rodrigo');
select pg_temp.indicado('leo', 'rodrigo');
select pg_temp.compra(pg_temp.u('leo'), 'HP-LEO', 29.90);
select public.parc_sync();
update public.subscriptions set status = 'active' where user_id = pg_temp.u('rodrigo');
select public.parc_sync();
select t.verdade('C20 a purchase while the affiliate is inactive generates nothing, even after he reactivates',
  (select motivo from public.indica_decisoes where purchase_id = 'HP-LEO') = 'afiliado_inativo'
  and not exists (select 1 from public.parc_cobrancas where purchase_id = 'HP-LEO'));

-- ============================================================ D) release, refunds
select pg_temp.compra(pg_temp.u('marcos'), 'HP-MARCOS', 22.00, p_evento => 'PURCHASE_REFUNDED');
update public.parc_cobrancas set libera_em = now() - interval '1 minute' where purchase_id in ('HP-ANA-P', 'HP-MARCOS', 'HP-BRUNO', 'HP-SARA');
select public.parc_sync();
select t.verdade('D1 refund during the guarantee: cancelled, never released',
  (select status = 'cancelada' and motivo = 'PURCHASE_REFUNDED' from public.parc_cobrancas where purchase_id = 'HP-MARCOS'));
select t.igual('D2 after the date: 8,97 + 101,24 + 8,97 available', pg_temp.saldo(pg_temp.codigo('rodrigo'), 'disponivel'), 119.18);
select t.verdade('D3 parc_sync never confirms an Indica commission before its date (old step 4 filtered)',
  (select status from public.parc_cobrancas where purchase_id = 'HP-JULIA') = 'em_analise');

-- ============================================================ E) withdrawals
select t.logar(pg_temp.u('rodrigo'));
select t.verdade('E1 invalid Pix key', pg_temp.erro($$select public.indica_pedir_saque('cpf', '123')$$) like '%pix_invalido%');
select public.indica_pedir_saque('cpf', '123.456.789-09');
select t.verdade('E2 the withdrawal takes the whole available balance and reserves it',
  (select valor = 119.18 and status = 'solicitado' and pix_mascarado = '123•••••909' from public.parc_saques where code = pg_temp.codigo('rodrigo'))
  and pg_temp.saldo(pg_temp.codigo('rodrigo'), 'disponivel') = 0 and pg_temp.saldo(pg_temp.codigo('rodrigo'), 'em_processamento') = 119.18);
select t.verdade('E3 a second request while one is open is refused', pg_temp.erro($$select public.indica_pedir_saque('cpf', '12345678909')$$) like '%saque_aberto%');
select t.verdade('E4 the panel only ever shows the masked key',
  (select j -> 'pix' ->> 'mascarado' = '123•••••909' and j::text not like '%12345678909%' from public.indica_painel() j));
-- refund of a commission reserved in the open withdrawal: the payer pays only what is still valid
select pg_temp.compra(pg_temp.u('sara'), 'HP-SARA', 29.90, p_evento => 'PURCHASE_CHARGEBACK');
select public.parc_sync();
select t.verdade('E5 chargeback of a reserved commission: cancelled, withdrawal flagged for review',
  (select status from public.parc_cobrancas where purchase_id = 'HP-SARA') = 'cancelada'
  and (select revisar from public.parc_saques where code = pg_temp.codigo('rodrigo')));
select t.logar(pg_temp.u('ana_p'));
select t.verdade('E6 only the payer account approves or pays (Yan/Paulo read only)',
  pg_temp.erro(format($$select public.indica_saque_admin(%s, 'aprovar')$$, (select id from public.parc_saques limit 1))) like '%sem_permissao%');
insert into auth.users (id) values ('79312077-3496-44b0-b543-4c9f81425425') on conflict do nothing;
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
select t.verdade('E7 paying needs the Pix transaction id', pg_temp.erro(format($$select public.indica_saque_admin(%s, 'pagar')$$, (select id from public.parc_saques limit 1))) like '%transacao_obrigatoria%');
select public.indica_saque_admin((select id from public.parc_saques limit 1), 'aprovar');
select public.indica_saque_admin((select id from public.parc_saques limit 1), 'pagar', 'E00000000202611301500', 'https://comprovantes.vant/1.pdf');
select t.verdade('E8 paid: 110,21 (the chargeback left), one payment in parc_pagamentos, commissions paid, full history',
  (select status = 'pago' and valor = 110.21 and not revisar from public.parc_saques limit 1)
  and (select count(*) = 1 and sum(valor) = 110.21 from public.parc_pagamentos where code = pg_temp.codigo('rodrigo'))
  and (select count(*) from public.parc_cobrancas where code = pg_temp.codigo('rodrigo') and status = 'paga') = 2
  and (select string_agg(para, '>' order by id) from public.parc_saques_historico where de is distinct from para) = 'solicitado>aprovado>pago'
  and exists (select 1 from public.parc_admin_log where acao = 'saque_pagar'));
-- refund after the payment: negative balance, compensated by the next commissions
select pg_temp.compra(pg_temp.u('ana_p'), 'HP-ANA-P', 29.90, p_evento => 'PURCHASE_REFUNDED');
select public.parc_sync();
select public.parc_sync();
select t.verdade('E9 refund after the payment: history kept (still paid), one negative entry of 8,97',
  (select status = 'paga' and cancelada_em is not null from public.parc_cobrancas where purchase_id = 'HP-ANA-P' and tipo = 'indica')
  and (select count(*) = 1 and sum(comissao) = -8.97 from public.parc_cobrancas where purchase_id = 'HP-ANA-P' and tipo = 'estorno'));
select t.igual('E10 the balance goes negative', pg_temp.saldo(pg_temp.codigo('rodrigo'), 'disponivel'), -8.97);
select pg_temp.indicado('nina', 'rodrigo');
select pg_temp.compra(pg_temp.u('nina'), 'HP-NINA', 49.90, p_oferta => '5y86n311');
select public.parc_sync();
update public.parc_cobrancas set libera_em = now() - interval '1 minute' where purchase_id = 'HP-NINA';
select public.parc_sync();
select t.igual('E11 the next commission compensates it (14,97 - 8,97)', pg_temp.saldo(pg_temp.codigo('rodrigo'), 'disponivel'), 6.00);

-- two phones asking at the same moment (two real sessions)
update public.parc_cobrancas set comissao = 60 where purchase_id = 'HP-NINA';
create or replace function pg_temp.conectar(p_nome text, p_user uuid) returns void language plpgsql as $$
begin
  perform dblink_connect(p_nome, format('dbname=%s host=%s port=%s user=%s', current_database(),
    split_part(current_setting('unix_socket_directories'), ',', 1), current_setting('port'), current_user));
  perform dblink_exec(p_nome, format('set "request.jwt.claim.sub" = %L', p_user));
end $$;
select pg_temp.conectar('a', pg_temp.u('rodrigo'));
select pg_temp.conectar('b', pg_temp.u('rodrigo'));
select dblink_exec('a', 'begin');
select * from dblink('a', $$select public.indica_pedir_saque('email', 'Rodrigo@Teste.vant')::text$$) as x(r text);
select dblink_send_query('b', $$select public.indica_pedir_saque('email', 'rodrigo@teste.vant')::text$$);
select pg_sleep(0.3);
select t.igual('E12 the second phone waits for the first (row lock)', dblink_is_busy('b'), 1);
select dblink_exec('a', 'commit');
select pg_sleep(0.3);
create temp table resp as select * from dblink_get_result('b', false) as x(r text);
select t.verdade('E13 the second request is refused: one withdrawal, never a negative or double reserve',
  dblink_error_message('b') like '%saque_aberto%'
  and (select count(*) from public.parc_saques where code = pg_temp.codigo('rodrigo') and status = 'solicitado') = 1
  and (select valor from public.parc_saques where code = pg_temp.codigo('rodrigo') and status = 'solicitado') = 51.03);
select dblink_disconnect('a'); select dblink_disconnect('b');
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
select t.verdade('E14 refusing needs a reason and gives the reserve back',
  pg_temp.erro(format($$select public.indica_saque_admin(%s, 'recusar')$$, (select id from public.parc_saques where status = 'solicitado'))) like '%motivo_obrigatorio%');
select public.indica_saque_admin((select id from public.parc_saques where status = 'solicitado'), 'recusar', p_motivo => 'chave de outra pessoa');
select t.igual('E15 refused: the balance is available again', pg_temp.saldo(pg_temp.codigo('rodrigo'), 'disponivel'), 51.03);
update public.subscriptions set status = 'canceled' where user_id = pg_temp.u('rodrigo');
select t.logar(pg_temp.u('rodrigo'));
select public.indica_pedir_saque('', '');
select t.verdade('E16 an affiliate without a subscription still withdraws what he earned (saved key reused)',
  (select count(*) from public.parc_saques where code = pg_temp.codigo('rodrigo') and status = 'solicitado' and pix_tipo = 'email') = 1
  and (select (j ->> 'ativo')::boolean = false from public.indica_painel() j));

-- ============================================================ F) CRM, kit, privacy
select t.logar(pg_temp.u('rodrigo'));
select t.verdade('F1 kit: participants read only the active materials (empty until the team adds them)', public.indica_kit() = '[]'::jsonb);
select t.verdade('F2 only the payer account edits materials',
  pg_temp.erro($$select public.crm_indica_material_salvar(null, 'mensagem', 'Convite', 'Conheça a VANT: {link}', null)$$) like '%sem_permissao%');
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
select public.crm_indica_material_salvar(null, 'mensagem', 'Convite', 'Conheça a VANT: {link}', null);
select t.verdade('F3 a story without a file is refused', pg_temp.erro($$select public.crm_indica_material_salvar(null, 'story', 'Banner', null, null)$$) like '%arquivo_obrigatorio%');
select t.logar(pg_temp.u('rodrigo'));
select t.igual('F4 the participant sees the new message', jsonb_array_length(public.indica_kit()), 1);
set teste.admin = 'on';
select t.verdade('F5 the old Afiliados tab lists only the old program', (select bool_and(x ->> 'tipo' <> 'indica') and count(*) = 2 from jsonb_array_elements(public.crm_afiliados()) x));
select t.verdade('F6 an Indica code is never paid by the old manual payment', pg_temp.erro(format($$select public.crm_comissao_pagar(%L, 10)$$, pg_temp.codigo('rodrigo'))) like '%fila de saques%');
reset teste.admin;
set teste.crm = 'on';
select t.verdade('F7 CRM dashboard (read only for the team): conversions, revenue, commissions, cost per subscriber',
  (select (j ->> 'novos_afiliados')::int = 2 and (j ->> 'assinaturas')::int = 2 and (j -> 'comissoes' ->> 'pagas')::numeric = 110.21
          and (j -> 'saques' ->> 'abertos')::int = 1 and (j ->> 'custo_por_assinante') is not null
     from public.crm_indica_resumo(t.dia(30), t.dia(0), 'indica') j));
select t.verdade('F8 the team sees the masked key in the queue; the payer sees the full key',
  (select bool_and(x ->> 'pix' like '%•%') from jsonb_array_elements(public.crm_indica_saques()) x));
reset teste.crm;
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
select t.verdade('F8b the payer sees the full key to pay', (select bool_or(x ->> 'pix' = 'rodrigo@teste.vant') from jsonb_array_elements(public.crm_indica_saques()) x));
set teste.crm = 'on';
reset teste.crm;
delete from public.profiles where user_id = pg_temp.u('rodrigo');
select t.verdade('F9 a deleted account takes its Pix key with it (only the masked copy stays)',
  (select pix_chave is null from public.parceiros where user_id = pg_temp.u('rodrigo'))
  and (select bool_and(pix_chave = pix_mascarado) from public.parc_saques where user_id = pg_temp.u('rodrigo')));

-- ============================================================ G) kill switch and homologation purchases
update public.parc_config set valor = 'false' where chave = 'indica_ativo';
select t.logar(pg_temp.u('camila'));
select t.verdade('G1 switched off: panel hidden, kit hidden, no withdrawal', public.indica_painel() is null and public.indica_kit() is null
  and pg_temp.erro($$select public.indica_pedir_saque('cpf', '12345678909')$$) like '%programa_desligado%');
select pg_temp.pessoa('novo_af', true, 30);
select t.logar(pg_temp.u('novo_af'));
select t.verdade('G2 switched off: nobody joins, even calling the server directly', pg_temp.erro($$select public.indica_participar('2026-11-30')$$) like '%programa_desligado%');
select pg_temp.pessoa('cliente_ana2', true, 2);
update public.profiles set origem_ref = 'ANA5' where user_id = pg_temp.u('cliente_ana2');
select pg_temp.compra(pg_temp.u('cliente_ana2'), 'HP-ANA-2', 29.90);
select pg_temp.indicado('off', 'camila');
select pg_temp.compra(pg_temp.u('off'), 'HP-OFF', 29.90);
select public.parc_sync();
select t.verdade('G3 switched off: the old program still runs (ANA5 paid by the old rule), Indica generates nothing',
  (select comissao from public.parc_cobrancas where purchase_id = 'HP-ANA-2') = 3.68
  and not exists (select 1 from public.parc_cobrancas where purchase_id = 'HP-OFF')
  and not exists (select 1 from public.indica_decisoes where purchase_id = 'HP-OFF'));
update public.parc_config set valor = 'true' where chave = 'indica_ativo';
select public.parc_sync();
select t.verdade('G4 switched on again: the pending purchase is evaluated, nothing was lost',
  exists (select 1 from public.parc_cobrancas where purchase_id = 'HP-OFF' and code = pg_temp.codigo('camila')));
update public.parc_config set valor = 'false' where chave = 'indica_aberto';
select t.logar(pg_temp.u('novo_af'));
select t.verdade('G5 closed again: a non-test subscriber cannot join by calling the server', pg_temp.erro($$select public.indica_participar('2026-11-30')$$) like '%em_homologacao%'
  and not exists (select 1 from public.parceiros where user_id = pg_temp.u('novo_af')));

-- homologation: the homologation account is a test affiliate; fictitious purchases never touch hotmart_eventos
insert into auth.users (id) values ('6261573e-d339-466d-b7de-665d2b6c76f4') on conflict do nothing;
insert into public.profiles (user_id, nickname, email, cpf, phone, created_at)
values ('6261573e-d339-466d-b7de-665d2b6c76f4', 'Homologacao Vant', 'homolog@teste.vant', '11122233344', '11911112222', now() - interval '60 days');
select t.logar('6261573e-d339-466d-b7de-665d2b6c76f4');
select public.indica_participar('2026-11-30');
select t.verdade('G6 a test account joins while closed (no paid plan needed)', exists (select 1 from public.parceiros where user_id = '6261573e-d339-466d-b7de-665d2b6c76f4' and tipo = 'indica'));
select pg_temp.pessoa('ficticio', false, 1);
update public.profiles set origem_ref = (select code from public.parceiros where user_id = '6261573e-d339-466d-b7de-665d2b6c76f4') where user_id = pg_temp.u('ficticio');
create temp table ev_antes as select count(*) n from public.hotmart_eventos;
select t.verdade('G7 only the payer account creates fictitious purchases', pg_temp.erro(format($$select public.indica_teste_acao('compra', %L, 'pro_anual')$$, pg_temp.u('ficticio'))) like '%sem_permissao%');
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
select t.verdade('G8 never for an account outside the homologation', pg_temp.erro(format($$select public.indica_teste_acao('compra', %L, 'pro_anual')$$, pg_temp.u('ana_p'))) like '%conta_fora_da_homologacao%');
create temp table tc as select public.indica_teste_acao('compra', pg_temp.u('ficticio'), 'pro_anual') ->> 'purchase_id' id;
select t.verdade('G9 fictitious annual purchase: 30% of 337,45 = 101,24, pending 30 days, and no Hotmart event was written',
  (select comissao = 101.24 and status = 'pendente' and origem = 'homologacao' and libera_em > now() + interval '29 days'
     from public.parc_cobrancas where purchase_id = (select id from tc))
  and (select count(*) from public.hotmart_eventos) = (select n from ev_antes));
select public.indica_teste_acao('liberar', p_purchase => (select id from tc));
select t.verdade('G10 "liberar" releases only that fictitious commission', (select status from public.parc_cobrancas where purchase_id = (select id from tc)) = 'confirmada');
select t.logar('6261573e-d339-466d-b7de-665d2b6c76f4');
select public.indica_pedir_saque('email', 'homolog@teste.vant');
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
select public.indica_saque_admin((select id from public.parc_saques where user_id = '6261573e-d339-466d-b7de-665d2b6c76f4'), 'pagar', 'TESTE-PIX-1');
select public.indica_teste_acao('reembolso', p_purchase => (select id from tc));
select t.verdade('G11 refund after the paid withdrawal: negative balance of 101,24',
  (select (public.indica_saldo(code) ->> 'disponivel')::numeric from public.parceiros where user_id = '6261573e-d339-466d-b7de-665d2b6c76f4') = -101.24);
create temp table lim as select public.indica_teste_limpar() r;
select t.verdade('G12 cleaning removes only the fictitious data (real commissions untouched)',
  not exists (select 1 from public.parc_cobrancas where purchase_id like 'TESTE-%')
  and not exists (select 1 from public.parc_saques where user_id = '6261573e-d339-466d-b7de-665d2b6c76f4')
  and not exists (select 1 from public.parc_pagamentos where transacao = 'TESTE-PIX-1')
  and (select count(*) from public.parc_cobrancas where purchase_id = 'HP-BRUNO') = 1
  and (select count(*) from public.parc_pagamentos where code = pg_temp.codigo('rodrigo')) = 1);

-- ============================================================ H) real money waits for Rick's confirmation; fictitious stays apart
update public.parc_config set valor = 'false' where chave = 'indica_libera_real_automatico';
select pg_temp.indicado('real_h', 'camila');
select pg_temp.compra(pg_temp.u('real_h'), 'HP-REAL-H', 29.90, p_tipo => 'PIX');
select public.parc_sync();
update public.parc_cobrancas set libera_em = now() - interval '1 minute' where purchase_id = 'HP-REAL-H';
select public.parc_sync();
select t.verdade('H1 a real commission never becomes available on its own until the Hotmart receiving setting is confirmed',
  (select status from public.parc_cobrancas where purchase_id = 'HP-REAL-H') = 'pendente');
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
create temp table th as select public.indica_teste_acao('compra', pg_temp.u('ficticio'), 'pro_anual') ->> 'purchase_id' id;
select public.indica_teste_acao('liberar', p_purchase => (select id from th));
select t.verdade('H2 the fictitious one is released by "liberar" (homologation only)', (select status from public.parc_cobrancas where purchase_id = (select id from th)) = 'confirmada');
select t.logar('6261573e-d339-466d-b7de-665d2b6c76f4');
select public.indica_pedir_saque('email', 'homolog@teste.vant');
select t.logar('79312077-3496-44b0-b543-4c9f81425425');
select public.indica_saque_admin((select id from public.parc_saques where user_id = '6261573e-d339-466d-b7de-665d2b6c76f4' and status = 'solicitado'), 'pagar', 'TESTE-PIX-2');
select t.verdade('H3 a fictitious withdrawal is marked HOMOLOGAÇÃO in the payment and in the queue',
  (select referencia like 'HOMOLOGAÇÃO%' from public.parc_pagamentos where transacao = 'TESTE-PIX-2')
  and (select bool_and((x ->> 'homologacao')::boolean) from jsonb_array_elements(public.crm_indica_saques()) x where x ->> 'transacao' = 'TESTE-PIX-2'));
select t.verdade('H4 real payments never carry the HOMOLOGAÇÃO mark',
  not exists (select 1 from public.parc_pagamentos where referencia like 'HOMOLOGAÇÃO%' and transacao <> 'TESTE-PIX-2'));
select t.verdade('H5 the CRM indicators count only real data; fictitious appears apart',
  (select (j -> 'homologacao' ->> 'comissoes')::int >= 1 and (j -> 'comissoes' ->> 'pagas')::numeric = 110.21 from public.crm_indica_resumo(t.dia(30), t.dia(0), 'indica') j));
