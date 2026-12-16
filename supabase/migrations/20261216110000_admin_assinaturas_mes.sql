-- ============================================================
-- CRM ADMIN · ASSINATURAS: WHO ALREADY PAID THIS MONTH (Rick, 16/12/2026)
-- "Faltou incluir lá quantas assinaturas pagaram já."
--
-- Same read-only function of 20261216100000, with six more numbers about the calendar month
-- (Brasília clock). Every running subscription falls in exactly one group, so
--   mes_pagaram + mes_a_vencer + aguardando + mes_depois = total
--     mes_pagaram   had a plan charge approved this month and is up to date
--     mes_a_vencer  up to date, no charge this month yet, due date still inside this month
--     aguardando    (already returned) due date passed or Hotmart reported the charge late
--     mes_depois    up to date and only due after this month (annual plans, mostly)
-- A charge of the Open Finance add-on alone does not count as "paid the plan".
-- mes_pagamentos / mes_recebido: all approved charges of the month, same rule as the 30-day
-- money (one row per purchase, refunds and chargebacks out).
--
-- Still READ ONLY: no table, no trigger, no write. Nothing that was returned is removed.
-- Rollback: run 20261216100000_admin_assinaturas_resumo.sql again.
-- ============================================================
create or replace function public.admin_assinaturas_resumo()
returns jsonb
language plpgsql stable security definer set search_path to 'public' as $function$
declare
  v_agora timestamptz := now();
  v_t0 timestamptz := now() - interval '30 days';
  -- the calendar month on the Brasília clock
  v_ini_mes timestamptz := date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  v_fim_mes timestamptz := (date_trunc('month', now() at time zone 'America/Sao_Paulo') + interval '1 month') at time zone 'America/Sao_Paulo';
  v jsonb;
begin
  if not public.is_orbis_admin() then
    raise exception 'apenas admin';
  end if;

  with
  s as (
    select x.user_id, x.status, x.current_period_end as fim, x.created_at, nullif(x.hotmart_subscription_id, '') as sub,
           x.status in ('active', 'past_due') as vigente,
           -- an active row with no due date on record has nothing to be late on
           x.status = 'active' and coalesce(x.current_period_end >= v_agora, true) as em_dia
      from public.subscriptions x
  ),
  aprovadas as (
    -- one row per approved purchase (Hotmart may send APPROVED and COMPLETE for the same one)
    select distinct on (coalesce(nullif(e.purchase_id, ''), e.id::text))
           e.recebido_em, coalesce(e.valor, 0) as valor, e.user_id, nullif(e.subscription_id, '') as sub,
           -- the Open Finance add-on is a second Hotmart subscription of someone who already has a plan
           coalesce(e.payload #>> '{data,subscription,plan,name}', '') ~* 'open\s*finance' as adicional
      from public.hotmart_eventos e
     where upper(coalesce(e.event_type, '')) in ('PURCHASE_APPROVED', 'PURCHASE_COMPLETE', 'SUBSCRIPTION_RENEWAL')
       and not exists (select 1 from public.hotmart_eventos r
                        where nullif(e.purchase_id, '') is not null and r.purchase_id = e.purchase_id
                          and upper(coalesce(r.event_type, '')) in ('PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK'))
     order by coalesce(nullif(e.purchase_id, ''), e.id::text), e.recebido_em
  ),
  mes as (
    -- each running subscription in ONE group of the month, so the four groups add up to the total:
    -- waiting for payment first (it owes now), then who had a plan charge approved this month,
    -- then who is still due this month, then who is only due later (annual plans, mostly)
    select case when not s.em_dia then 'aguardando'
                when p.pagou then 'pagou'
                when s.fim < v_fim_mes then 'a_vencer'
                else 'depois' end as grupo,
           s.created_at >= v_ini_mes as nova
      from s
      cross join lateral (select exists (
               select 1 from aprovadas a
                where a.recebido_em >= v_ini_mes and a.recebido_em < v_fim_mes and not a.adicional
                  and (a.user_id = s.user_id or (a.sub is not null and a.sub = s.sub))) as pagou) p
     where s.vigente
  ),
  cartoes as (
    select c.id, c.user_id, c.responsavel,
           exists (select 1 from public.crm_estado e where e.cartao_id = c.id) as tocado
      from public.crm_cartoes c
     where c.pipeline = 'inadimplente' and c.status = 'aberto'
  ),
  nunca as (
    -- an open card nobody touched, of someone who is not up to date again (the next crm_sync
    -- closes the card of whoever paid; until then it must not be listed as "to call")
    select c.id, c.user_id, c.responsavel, s.fim,
           case when coalesce(s.vigente, false) then 'aguardando' else 'saiu' end as situacao
      from cartoes c
      left join s on s.user_id = c.user_id
     where not c.tocado and not coalesce(s.em_dia, false)
  ),
  closers as (
    select e.user_id, split_part(btrim(coalesce(p.nickname, '')), ' ', 1) as nome
      from public.crm_equipe e
      left join public.profiles p on p.user_id = e.user_id
     where e.closer and e.ativo
  )
  select jsonb_build_object(
    'em', v_agora,
    'total',      (select count(*) from s where vigente),
    'em_dia',     (select count(*) from s where vigente and em_dia),
    'aguardando', (select count(*) from s where vigente and not em_dia),
    'vencem_7d',  (select count(*) from s where em_dia and fim < v_agora + interval '7 days'),
    'vencem_15d', (select count(*) from s where em_dia and fim < v_agora + interval '15 days'),
    'base_30d',   (select count(*) from s where created_at <= v_t0 and (vigente or fim > v_t0)),
    'sairam_30d', (select count(*) from s where created_at <= v_t0 and not vigente and fim > v_t0),
    'entraram_30d',    (select count(*) from s where created_at > v_t0),
    'entraram_ativas', (select count(*) from s where created_at > v_t0 and vigente),
    'pagamentos_30d',  (select count(*) from aprovadas where recebido_em >= v_t0),
    'recebido_30d',    coalesce((select round(sum(valor)::numeric, 2) from aprovadas where recebido_em >= v_t0), 0),
    'mes_pagaram',       (select count(*) from mes where grupo = 'pagou'),
    'mes_pagaram_novas', (select count(*) from mes where grupo = 'pagou' and nova),
    'mes_a_vencer',      (select count(*) from mes where grupo = 'a_vencer'),
    'mes_depois',        (select count(*) from mes where grupo = 'depois'),
    'mes_pagamentos',    (select count(*) from aprovadas where recebido_em >= v_ini_mes and recebido_em < v_fim_mes),
    'mes_recebido',      coalesce((select round(sum(valor)::numeric, 2) from aprovadas
                                    where recebido_em >= v_ini_mes and recebido_em < v_fim_mes), 0),
    'apple_producao',  (select count(*) from public.apple_assinaturas a
                         where a.ambiente = 'Production' and a.direito = 'plano' and a.revogada_em is null
                           and greatest(a.expira_em, coalesce(a.tolerancia_ate, a.expira_em)) > v_agora),
    'abertos',          (select count(*) from cartoes),
    'nunca_chamados',   (select count(*) from nunca),
    'nunca_sairam',     (select count(*) from nunca where situacao = 'saiu'),
    'nunca_aguardando', (select count(*) from nunca where situacao = 'aguardando'),
    'nunca_sem_dono',   (select count(*) from nunca where responsavel is null),
    'ultima_acao', (select max(e.atualizado_em) from public.crm_estado e
                      join public.crm_cartoes c on c.id = e.cartao_id
                     where c.pipeline = 'inadimplente'),
    'closers', coalesce((select jsonb_agg(jsonb_build_object('user_id', k.user_id, 'nome', k.nome) order by k.user_id)
                           from closers k), '[]'::jsonb),
    'lista', coalesce((select jsonb_agg(x.linha order by x.fim desc nulls last, x.id) from (
        select n.id, n.fim, jsonb_build_object(
                 'cartao', n.id,
                 -- a nickname with no letter in it is a CPF or a phone typed in the wrong field
                 'nome', case when p.nickname ~ '[[:alpha:]]' then btrim(p.nickname) end,
                 'whatsapp', nullif(btrim(coalesce(p.phone, '')), ''),
                 'situacao', n.situacao,
                 'venceu', n.fim,
                 'ultima_venda', greatest(
                     (select max(d.created_at at time zone 'America/Sao_Paulo')::date
                        from public.defcon_sales d where d.user_id = n.user_id),
                     (select max(d.date) from public.daily_sales d
                       where d.user_id = n.user_id and coalesce(d.total_profit, 0) + coalesce(d.total_debt, 0) > 0)),
                 'responsavel', n.responsavel,
                 'responsavel_nome', (select split_part(btrim(coalesce(r.nickname, '')), ' ', 1)
                                        from public.profiles r where r.user_id = n.responsavel)) as linha
          from nunca n
          left join public.profiles p on p.user_id = n.user_id
         order by n.fim desc nulls last, n.id
         limit 300) x), '[]'::jsonb)
  ) into v;

  return v;
end $function$;

revoke all on function public.admin_assinaturas_resumo() from public, anon;
grant execute on function public.admin_assinaturas_resumo() to authenticated, service_role;
