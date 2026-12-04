-- Subscriptions (Rick, 04/12/2026): renewal after a late payment, a full monthly period per payment,
-- and safe linking of payments to accounts.
--
-- 1) Full period after a blocked access (policy of 01/12/2026). Until now the access ended on
--    Hotmart's next charge date (the fixed due day): a renewal paid late got only what was left until
--    the next due day. Production, last 90 days: 33 of 276 approved payments gave less than 27 days of
--    access (average 15.6, minimum 2). Now, monthly plans only:
--    * paid on time or within the 3-day grace -> the usual due day (unchanged);
--    * paid after the access was blocked      -> a full month from the payment;
--    * the next payments                      -> a full month after the end already paid (never lost).
--    Annual plans and instalments keep Hotmart's date. Only a paid charge (hotmart_eventos.valor > 0,
--    stored by the webhook first) counts. One transaction is applied once (hotmart_periodos_aplicados):
--    APPROVED, RENEWAL and a resent webhook of the same charge never add twice. Cancellations, refunds,
--    PURCHASE_COMPLETE and the 3-day block are unchanged. Hotmart's own due day is never changed, and
--    nothing is applied in bulk: the rule acts from each account's next payment on.
-- 2) Safe linking (orbis_achar_usuario): a CPF in profiles only links when ONE account has it.
--    (The webhook now trusts the app's checkout link, xcod, before CPF/e-mail: see hotmart-webhook.)
-- Rollback: re-run hotmart_acesso_aplicar from 20261127120000 and orbis_achar_usuario as it was;
-- the table can stay.

create table if not exists public.hotmart_periodos_aplicados (
  transacao text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  subscription_id text,
  fim timestamptz not null,
  aplicado_em timestamptz not null default now()
);
alter table public.hotmart_periodos_aplicados enable row level security;
revoke all on public.hotmart_periodos_aplicados from public, anon, authenticated;

create or replace function public.hotmart_acesso_aplicar(
  p_user uuid, p_acao text, p_sub text, p_purchase text, p_fim timestamptz default null, p_complete boolean default false
) returns text
language plpgsql security definer set search_path = public as $$
declare
  s public.subscriptions;
  v_sub text := nullif(btrim(coalesce(p_sub, '')), '');
  v_tx text := nullif(btrim(coalesce(p_purchase, '')), '');
  v_outra text; v_outra_fim timestamptz;
  v_dono boolean; v_fim timestamptz; v_base timestamptz; v_periodo interval;
begin
  if auth.jwt() ->> 'role' is distinct from 'service_role' then raise exception 'so o servidor'; end if;
  -- 27/11: one access decision at a time per account (the same lock apple_acesso_recalcular takes)
  perform pg_advisory_xact_lock(hashtextextended('acesso:' || p_user::text, 0));
  select * into s from public.subscriptions where user_id = p_user for update;
  v_dono := s.id is null or v_sub is null or nullif(s.hotmart_subscription_id, '') is null
            or s.hotmart_subscription_id = v_sub;

  if p_acao = 'ativar' then
    if p_fim is null then raise exception 'fim obrigatorio'; end if;
    -- 05/11: COMPLETE never changes an existing access row (it only confirms)
    if p_complete and s.id is not null then return 'complete_ignorado'; end if;
    -- 04/12: the same charge never adds a second period
    if v_tx is not null and exists (select 1 from public.hotmart_periodos_aplicados a where a.transacao = v_tx) then
      return 'ja_aplicada';
    end if;
    if not v_dono and s.status in ('active', 'past_due') and s.current_period_end > p_fim then
      return 'outra_assinatura_paga_mais_longe';
    end if;
    -- 04/12: one full period per payment, counted from the payment or from the end already paid
    -- Policy of 01/12 (Rick): only a renewal paid AFTER the access was blocked starts a full month
    -- from the payment; paying on time or within the 3-day grace keeps the usual due day; the next
    -- payments continue from the end already paid (the days are never lost). Monthly plans only:
    -- annual plans and instalments keep Hotmart's date. Only a real paid charge, stored by the
    -- webhook before this call, counts (a R$ 0 charge or an event not stored keeps Hotmart's date).
    v_fim := p_fim;
    if v_tx is not null and p_fim <= now() + interval '45 days'
       and exists (select 1 from public.hotmart_eventos e where e.purchase_id = v_tx and coalesce(e.valor, 0) > 0
                     and coalesce((e.payload -> 'data' -> 'purchase' -> 'payment' ->> 'installments_number')::int, 1) <= 1) then
      v_periodo := interval '1 month';
      v_base := case when v_dono and s.status in ('active', 'past_due') and coalesce(s.grace_until, s.current_period_end) >= now()
                     then s.current_period_end   -- not blocked: from the end already paid (= the usual due day)
                     else now() end;             -- blocked (or no access): from the payment
      v_fim := greatest(p_fim, v_base + v_periodo);
    end if;
    if v_tx is not null then
      insert into public.hotmart_periodos_aplicados (transacao, user_id, subscription_id, fim) values (v_tx, p_user, v_sub, v_fim);
    end if;
    insert into public.subscriptions as x (user_id, provider, status, current_period_end, grace_until,
                                           hotmart_purchase_id, hotmart_subscription_id, last_event_at)
    values (p_user, 'hotmart', 'active', v_fim, v_fim + interval '3 days', p_purchase, v_sub, now())
    on conflict (user_id) do update set
      provider = 'hotmart', status = 'active', current_period_end = excluded.current_period_end,
      grace_until = excluded.grace_until, hotmart_purchase_id = coalesce(excluded.hotmart_purchase_id, x.hotmart_purchase_id),
      hotmart_subscription_id = coalesce(excluded.hotmart_subscription_id, x.hotmart_subscription_id),
      last_event_at = now(), updated_at = now();
    update public.profiles set plan_status = 'active', is_trial_active = false where user_id = p_user;
    return 'ativada';

  elsif p_acao = 'atrasar' then
    if s.id is null or not v_dono then return 'outra_assinatura'; end if;
    update public.subscriptions
       set status = 'past_due', last_event_at = now(), updated_at = now(),
           hotmart_purchase_id = coalesce(nullif(p_purchase, ''), hotmart_purchase_id)
     where id = s.id;
    return 'atrasada';

  elsif p_acao = 'cancelar' then
    if not v_dono then return 'outra_assinatura'; end if;
    select a.subscription_id, a.proxima_cobranca into v_outra, v_outra_fim
      from public.orbis_hotmart_assinatura a
     where a.user_id = p_user and a.status_hotmart = 'ACTIVE'
       and a.subscription_id <> coalesce(v_sub, '') and a.subscription_id <> ''
       and a.proxima_cobranca > now()
       and not exists (select 1 from public.bancos_extra_compras b where b.chave = a.subscription_id)
     order by a.proxima_cobranca desc limit 1;
    if v_outra is not null then
      insert into public.subscriptions as x (user_id, provider, status, current_period_end, grace_until,
                                             hotmart_subscription_id, last_event_at)
      values (p_user, 'hotmart', 'active', v_outra_fim, v_outra_fim + interval '3 days', v_outra, now())
      on conflict (user_id) do update set
        status = 'active', current_period_end = excluded.current_period_end, grace_until = excluded.grace_until,
        hotmart_subscription_id = excluded.hotmart_subscription_id, last_event_at = now(), updated_at = now();
      update public.profiles set plan_status = 'active' where user_id = p_user;
      return 'trocou_para_outra';
    end if;
    insert into public.subscriptions as x (user_id, provider, status, grace_until, hotmart_purchase_id,
                                           hotmart_subscription_id, last_event_at)
    values (p_user, 'hotmart', 'canceled', now(), p_purchase, v_sub, now())
    on conflict (user_id) do update set
      status = 'canceled', grace_until = now(),
      hotmart_purchase_id = coalesce(excluded.hotmart_purchase_id, x.hotmart_purchase_id),
      hotmart_subscription_id = coalesce(excluded.hotmart_subscription_id, x.hotmart_subscription_id),
      last_event_at = now(), updated_at = now();
    -- 27/11: a Hotmart cancellation ends the HOTMART right only. The account keeps its access while
    -- another paying provider still holds a valid plan (public.vant_plano_pago_por_outro).
    update public.profiles set plan_status = 'expired'
     where user_id = p_user and not public.vant_plano_pago_por_outro(p_user, 'hotmart');
    return 'cancelada';
  end if;
  raise exception 'acao invalida';
end $$;
revoke all on function public.hotmart_acesso_aplicar(uuid, text, text, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.hotmart_acesso_aplicar(uuid, text, text, text, timestamptz, boolean) to service_role;

create or replace function public.orbis_achar_usuario(p_email text, p_cpf text)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare v_id uuid; v_n int; v_email text := lower(btrim(coalesce(p_email, '')));
        v_cpf text := regexp_replace(coalesce(p_cpf, ''), '\D', '', 'g');
begin
  if v_cpf <> '' then
    select id into v_id from auth.users where lower(email) = v_cpf || '@orbis.internal' limit 1;
    if v_id is not null then return v_id; end if;
    -- 04/12: a CPF typed in a profile links only when exactly one account has it
    select min(user_id::text)::uuid, count(*) into v_id, v_n from public.profiles
     where regexp_replace(coalesce(cpf, ''), '\D', '', 'g') = v_cpf;
    if v_n = 1 then return v_id; end if;
  end if;
  if v_email <> '' then
    select id into v_id from auth.users where lower(email) = v_email limit 1;
    if v_id is not null then return v_id; end if;
  end if;
  return null;
end $$;
