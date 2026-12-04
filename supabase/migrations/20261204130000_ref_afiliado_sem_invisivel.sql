-- Affiliate code without invisible characters (Rick, 04/12/2026).
-- A link copied from some apps carries an invisible character glued to the code
-- ("ALEFF59" + U+2060). The landing page writes the lead straight into public.leads, so the
-- panel saw two codes and the affiliate lost the leads with the invisible one.
-- From now on every writer (landing page, app sign-up, CRM) gets the same clean code: the database
-- removes zero-width / BOM / no-break spaces and trims, before the row is stored.
-- History is NOT touched here (5 old leads): that is a separate, explicitly authorised step.
-- The panel (orbis_painel_periodo) reads codes through the same cleaning, so the 5 old leads stored
-- with the invisible character are counted for their affiliate without rewriting them. The body is
-- production's current one (= 20261022130000 without comments); only the code reads change (leads, sign-up origin, partner codes, Hotmart coupon and affiliate)
-- and two keys are added: subscribers by unique customer, add-ons apart. 04/12 check: no coupon,
-- affiliate, partner or sign-up code in production has an invisible character, so no commission changes.
-- The attribution view itself is NOT changed: the one sign-up whose stored origin has the
-- invisible character keeps its current attribution until a separate decision.
-- Rollback: drop the two triggers and the two trigger functions, then re-run the panel function of
-- 20261022130000_painel_sem_reembolso.sql; ref_limpo can stay.

create or replace function public.ref_limpo(p text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select nullif(btrim(regexp_replace(coalesce(p, ''), '[​-‏⁠-⁤﻿ ]', '', 'g')), '')
$$;

create or replace function public.leads_ref_limpo() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.ref := public.ref_limpo(new.ref);
  return new;
end $$;

-- orbis_atribuicao is a VIEW (built from profiles.origem_ref, Hotmart coupons and leads), so the
-- sign-up side is cleaned where it is written: profiles.origem_ref.
create or replace function public.perfil_origem_limpa() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.origem_ref := public.ref_limpo(new.origem_ref);
  return new;
end $$;

drop trigger if exists leads_ref_limpo on public.leads;
create trigger leads_ref_limpo before insert or update of ref on public.leads
  for each row execute function public.leads_ref_limpo();

drop trigger if exists profiles_origem_limpa on public.profiles;
create trigger profiles_origem_limpa before insert or update of origem_ref on public.profiles
  for each row execute function public.perfil_origem_limpa();

revoke all on function public.leads_ref_limpo() from public, anon, authenticated;
revoke all on function public.perfil_origem_limpa() from public, anon, authenticated;

-- ---------- panel: same counts, codes read clean ----------
create or replace function public.orbis_painel_periodo(p_inicio date, p_fim date, p_comissao numeric default null)
returns jsonb language plpgsql stable security definer set search_path = public as $function$
declare
  ini timestamptz;
  fim timestamptz;
  resultado jsonb;
begin
  if not public.is_orbis_admin() then
    raise exception 'apenas admin';
  end if;
  ini := (p_inicio::timestamp at time zone 'America/Sao_Paulo');
  fim := ((p_fim + 1)::timestamp at time zone 'America/Sao_Paulo');

  with
  origem as (select user_id, upper(public.ref_limpo(code)) as ref from public.orbis_atribuicao),
  codigos as (select upper(public.ref_limpo(code)) as ref, nome, tipo, comissao, recorrente from public.parceiros),
  aprovadas as (
    -- uma linha por transação aprovada (a Hotmart pode mandar APPROVED e COMPLETE)
    select distinct on (coalesce(nullif(e.purchase_id, ''), e.id::text))
           e.id, e.recebido_em, e.user_id, nullif(e.subscription_id, '') as sub,
           coalesce(e.user_id::text, lower(nullif(e.buyer_email, '')), nullif(e.buyer_cpf, ''), e.id::text) as pessoa,
           coalesce(e.payload #>> '{data,subscription,plan,name}', '') as plano,
           coalesce(e.valor, 0) as valor,
           coalesce((select sum((c->>'value')::numeric) from jsonb_array_elements(coalesce(e.payload #> '{data,commissions}', '[]'::jsonb)) c
                      where c->>'source' = 'PRODUCER'), e.valor * 0.85, 0) as liquido,
           upper(coalesce(public.ref_limpo(e.payload #>> '{data,purchase,offer,name}'), '')) as cupom,
           upper(coalesce(public.ref_limpo(e.afiliado_codigo), '')) as afil
      from public.hotmart_eventos e
     where upper(coalesce(e.event_type, '')) in ('PURCHASE_APPROVED', 'PURCHASE_COMPLETE', 'SUBSCRIPTION_RENEWAL')
       -- 22/10/2026: compra reembolsada ou com chargeback não é venda e não paga comissão
       and not exists (select 1 from public.hotmart_eventos r
                        where nullif(e.purchase_id, '') is not null and r.purchase_id = e.purchase_id
                          and upper(coalesce(r.event_type, '')) in ('PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK'))
     order by coalesce(nullif(e.purchase_id, ''), e.id::text), e.recebido_em
  ),
  com_tipo as (
    select a.*,
           -- 1ª cobrança desta assinatura
           min(a.recebido_em) over (partition by coalesce(a.sub, a.id::text)) as ini_sub,
           -- 1ª cobrança da pessoa (qualquer assinatura)
           min(a.recebido_em) over (partition by a.pessoa) as ini_pessoa
      from aprovadas a
  ),
  classif as (
    select t.*,
           case when t.recebido_em > t.ini_sub then 'renovacao'
                when t.ini_sub > t.ini_pessoa then 'upgrade'
                else 'primeira' end as tipo,
           (t.ini_sub = t.ini_pessoa) as sub_era_primeira,
           t.plano ilike '%anual%' as anual
      from com_tipo t
  ),
  periodo as (
    select c.*,
           coalesce(o.ref,
                    (select k.ref from codigos k where k.ref = c.cupom),
                    (select k.ref from codigos k where k.ref = c.afil)) as ref
      from classif c
      left join origem o on o.user_id = c.user_id
     where c.recebido_em >= ini and c.recebido_em < fim
  ),
  com_comissao as (
    select p.*, k.recorrente,
           case
             when p.ref is null or k.ref is null then 0
             when p.tipo = 'upgrade' then 0
             when p.tipo = 'renovacao' and not (coalesce(k.recorrente, false) and p.sub_era_primeira) then 0
             when p.anual then round(p.liquido * 0.40, 2)
             else coalesce(k.comissao, 0)
           end as comissao
      from periodo p
      left join codigos k on k.ref = p.ref
  ),
  cadastros_periodo as (
    select p.user_id, p.created_at from public.profiles p where p.created_at >= ini and p.created_at < fim
  ),
  ativas as (
    select coalesce(nullif(plano, ''), 'Outro') as plano, count(*) as n
      from public.orbis_hotmart_assinatura where status_hotmart = 'ACTIVE' group by 1
  ),
  ativas_pessoas as (
    select coalesce(h.user_id::text, lower(h.email), h.cpf, h.assinante_codigo, h.subscription_id) as pessoa,
           coalesce(h.plano, '') ~* 'open\s*finance' as adicional
      from public.orbis_hotmart_assinatura h where h.status_hotmart = 'ACTIVE'
  ),
  por_dia as (
    select d::date as dia,
      (select count(*) from cadastros_periodo c where (c.created_at at time zone 'America/Sao_Paulo')::date = d::date) as cadastros,
      (select count(*) from com_comissao v where v.tipo <> 'renovacao' and (v.recebido_em at time zone 'America/Sao_Paulo')::date = d::date) as assinaturas,
      (select count(*) from com_comissao v where v.tipo = 'renovacao' and (v.recebido_em at time zone 'America/Sao_Paulo')::date = d::date) as renovacoes
    from generate_series(p_inicio, p_fim, interval '1 day') d
  ),
  por_ref as (
    select k.ref, k.nome, k.tipo, k.comissao as comissao_unitaria, k.recorrente,
      (select count(*) from public.leads l where upper(public.ref_limpo(l.ref)) = k.ref and l.created_at >= ini and l.created_at < fim) as leads,
      (select count(*) from cadastros_periodo cp join origem o on o.user_id = cp.user_id where o.ref = k.ref) as cadastros,
      (select count(*) from com_comissao v where v.ref = k.ref and v.tipo = 'primeira') as assinaturas,
      (select count(*) from com_comissao v where v.ref = k.ref and v.tipo = 'upgrade') as upgrades,
      (select count(*) from com_comissao v where v.ref = k.ref and v.tipo = 'renovacao') as renovacoes,
      coalesce((select sum(v.comissao) from com_comissao v where v.ref = k.ref), 0) as comissao
    from codigos k
  )
  select jsonb_build_object(
    'inicio', p_inicio, 'fim', p_fim,
    'cadastros', (select count(*) from cadastros_periodo),
    'cadastros_total', (select count(*) from public.profiles),
    'leads', (select count(*) from public.leads where created_at >= ini and created_at < fim),
    'leads_total', (select count(*) from public.leads),
    'assinaturas_novas', (select count(*) from com_comissao where tipo <> 'renovacao'),
    'primeiras', (select count(*) from com_comissao where tipo = 'primeira'),
    'upgrades', (select count(*) from com_comissao where tipo = 'upgrade'),
    'renovacoes', (select count(*) from com_comissao where tipo = 'renovacao'),
    'cobrancas_hotmart', (select count(*) from com_comissao),
    'receita_hotmart', coalesce((select round(sum(valor)::numeric, 2) from com_comissao), 0),
    'liquido_hotmart', coalesce((select round(sum(liquido)::numeric, 2) from com_comissao), 0),
    'vendas_por_plano', coalesce((select jsonb_object_agg(plano, n) from (
        select coalesce(nullif(plano, ''), 'Outro') as plano, count(*) as n from com_comissao where tipo <> 'renovacao' group by 1) x), '{}'::jsonb),
    'assinaturas_ativas_agora', coalesce((select sum(n) from ativas), 0),
    'ativas_por_plano', coalesce((select jsonb_object_agg(plano, n) from ativas), '{}'::jsonb),
    -- 04/12: subscribers counted by unique customer; the Open Finance add-on apart
    'assinantes_unicos', (select count(distinct a.pessoa) from ativas_pessoas a where not a.adicional),
    'adicionais_contratos', (select count(*) from ativas_pessoas a where a.adicional),
    'adicionais_clientes', (select count(distinct a.pessoa) from ativas_pessoas a where a.adicional),
    'clientes_pagantes_unicos', (select count(distinct a.pessoa) from ativas_pessoas a),
    'sem_origem', (select count(*) from com_comissao where tipo = 'primeira' and ref is null),
    'por_dia', coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'cadastros', cadastros, 'assinaturas', assinaturas, 'renovacoes', renovacoes) order by dia) from por_dia), '[]'::jsonb),
    'por_ref', coalesce((select jsonb_agg(jsonb_build_object(
        'ref', ref, 'nome', nome, 'tipo', tipo, 'recorrente', recorrente, 'comissao_unitaria', comissao_unitaria,
        'leads', leads, 'cadastros', cadastros, 'assinaturas', assinaturas, 'upgrades', upgrades, 'renovacoes', renovacoes,
        'comissao', round(comissao::numeric, 2))
        order by comissao desc, assinaturas desc, leads desc)
      from por_ref where leads > 0 or cadastros > 0 or assinaturas > 0 or upgrades > 0 or renovacoes > 0), '[]'::jsonb),
    'comissao_total', coalesce((select round(sum(comissao)::numeric, 2) from com_comissao), 0)
  ) into resultado;
  return resultado;
end;
$function$;

