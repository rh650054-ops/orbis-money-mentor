-- ROLLBACK of 20261130170000_vant_indica.sql (PR #421). Not a migration: run by hand only. Contains no personal data.
--
-- 1) IMMEDIATE DEACTIVATION (seconds, reversible, always the first step):
--      update public.parc_config set valor = 'false' where chave = 'indica_ativo';
--    Stops at once: new commissions, new participants, new withdrawals, the app panel and the kit.
--    The partner program keeps running exactly as before (parc_sync steps 1 to 6 do not read this flag)
--    and every row stays. To turn it back on: valor = 'true'.
--
-- 2) FULL ROLLBACK (this file), only if one of the shared objects causes a regression. Restores, as they were in
--    production on 30/11/2026, parc_sync, parc_fixar_minha_origem, crm_afiliados, crm_comissao_pagar and the plan
--    display names, and drops every Indica function and trigger. KEEPS all tables, columns, indexes and rows
--    (parceiros of tipo 'indica', parc_cobrancas, parc_saques and history, alerts, materials, decisions, config).
--    Indica partners are set to 'bloqueado' so the restored old rule never treats them as old partners (rows stay).
--    Preconditions: no Indica withdrawal open (pay or refuse it first) and, while in homologation, run
--    select public.indica_teste_limpar(); first (removes only the fictitious purchases).

begin;

update public.parc_config set valor = 'false' where chave = 'indica_ativo';
update public.parceiros set status = 'bloqueado', atualizado_em = now() where tipo = 'indica' and status = 'ativo';

drop trigger if exists profiles_indica_apagar_pix on public.profiles;
drop function if exists public.indica_apagar_pix();

-- shared objects, back to production (30/11/2026)
create or replace function public.parc_sync() returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_ind int := 0; v_cob int := 0; v_canc int := 0; v_conf int := 0;
  v_dias int := coalesce(public.parc_cfg_num('dias_confirmacao'), 0)::int;
  v_prog boolean := coalesce((public.parc_cfg('progressao_ativa'))::boolean, false);
begin
  -- ===== 1) INDICAÇÕES: usuários atribuídos (juiz = orbis_atribuicao) =====
  with base as (
    select upper(trim(a.code)) as code, a.user_id, a.prova,
           coalesce(pr.nickname, pr.email) as nome,
           pr.created_at as conta_em, pr.trial_start,
           least(
             (select min(l.created_at) from leads l
               where pr.email is not null and lower(trim(l.email)) = lower(trim(pr.email))),
             (select min(l.created_at) from leads l
               where public.orbis_fone_chave(l.whatsapp) = public.orbis_fone_chave(coalesce(nullif(pr.phone,''), pr.whatsapp_public)))
           ) as cadastro_em,
           (select min(c.recebido_em) from public._crm_compras_hotmart c where c.user_id = a.user_id) as assinou_em,
           (select public.parc_plano_por_bruto(c.bruto) from public._crm_compras_hotmart c where c.user_id = a.user_id order by c.recebido_em desc limit 1) as plano,
           s.status as sub_status, s.current_period_end
    from public.orbis_atribuicao a
    join public.profiles pr on pr.user_id = a.user_id
    left join lateral (select status, current_period_end from public.subscriptions s where s.user_id = a.user_id order by updated_at desc nulls last limit 1) s on true
    where exists (select 1 from public.parceiros p where upper(trim(p.code)) = upper(trim(a.code)))
      and coalesce(pr.is_demo,false) = false and coalesce(pr.billing_exempt,false) = false
  ),
  up as (
    insert into public.parc_indicacoes (code, chave, user_id, nome, prova, cadastro_em, conta_em, teste_em, assinou_em, plano, status)
    select code, user_id::text, user_id, nome, prova, cadastro_em, conta_em,
           case when trial_start is not null then trial_start::timestamptz end, assinou_em, plano,
           case
             when sub_status = 'active' and current_period_end > now() then 'ativo'
             when sub_status = 'past_due' then 'inadimplente'
             when sub_status = 'canceled' then 'cancelado'
             when sub_status = 'expired' or (sub_status = 'active' and current_period_end <= now()) then 'expirado'
             when trial_start is not null then 'teste'
             else 'conta' end
    from base
    on conflict (code, chave) do update set
      user_id = excluded.user_id, nome = excluded.nome, prova = excluded.prova,
      cadastro_em = coalesce(parc_indicacoes.cadastro_em, excluded.cadastro_em),
      conta_em = coalesce(parc_indicacoes.conta_em, excluded.conta_em),
      teste_em = coalesce(parc_indicacoes.teste_em, excluded.teste_em),
      assinou_em = coalesce(parc_indicacoes.assinou_em, excluded.assinou_em),
      plano = coalesce(excluded.plano, parc_indicacoes.plano),
      status = excluded.status, atualizado_em = now()
    where (parc_indicacoes.user_id, parc_indicacoes.nome, parc_indicacoes.prova, parc_indicacoes.cadastro_em,
           parc_indicacoes.conta_em, parc_indicacoes.teste_em, parc_indicacoes.assinou_em, parc_indicacoes.plano, parc_indicacoes.status)
      is distinct from
          (excluded.user_id, excluded.nome, excluded.prova, coalesce(parc_indicacoes.cadastro_em, excluded.cadastro_em),
           coalesce(parc_indicacoes.conta_em, excluded.conta_em), coalesce(parc_indicacoes.teste_em, excluded.teste_em),
           coalesce(parc_indicacoes.assinou_em, excluded.assinou_em), coalesce(excluded.plano, parc_indicacoes.plano), excluded.status)
    returning 1
  ) select count(*) into v_ind from up;

  -- leads da LP que ainda não viraram conta (chave = tel8 ou e-mail)
  insert into public.parc_indicacoes (code, chave, lead_id, nome, prova, cadastro_em, status)
  select upper(trim(g.ref)), g.chave, g.lead_id_recente, (select l.nome from leads l where l.id = g.lead_id_recente), 'lp', g.primeiro_contato, 'lead'
  from public.crm_lead_pessoa g
  where g.user_id is null and coalesce(g.ref,'') <> ''
    and exists (select 1 from public.parceiros p where upper(trim(p.code)) = upper(trim(g.ref)))
  on conflict (code, chave) do nothing;

  -- ===== 2) COBRANÇAS NOVAS com snapshot da regra de HOJE =====
  with novas as (
    insert into public.parc_cobrancas (purchase_id, code, user_id, subscription_id, plano, tipo, bruto, taxa, liquido,
                                       pct_aplicado, pct_bonus, comissao, nivel_no_momento, vp, ocorreu_em, status, confirmada_em)
    select c.purchase_id, p.code, c.user_id, c.subscription_id, public.parc_plano_por_bruto(c.bruto),
           case when c.renovacao then 'renovacao' else 'nova' end,
           c.bruto, c.bruto - c.liquido, c.liquido,
           pct.rec, case when c.renovacao then 0 else p.pct_bonus_primeira end,
           round(c.liquido * (pct.rec + case when c.renovacao then 0 else p.pct_bonus_primeira end) / 100, 2),
           p.nivel,
           coalesce((select pl.vp from public.parc_planos pl where pl.slug = public.parc_plano_por_bruto(c.bruto)), 1),
           c.recebido_em,
           case when v_dias <= 0 then 'confirmada' else 'pendente' end,
           case when v_dias <= 0 then now() end
    from public._crm_compras_hotmart c
    join public.orbis_atribuicao a on a.user_id = c.user_id
    join public.parceiros p on upper(trim(p.code)) = upper(trim(a.code))
    cross join lateral (select case when v_prog then coalesce((select n.pct_recorrente from public.parc_niveis n where n.slug = p.nivel), p.pct_recorrente) else p.pct_recorrente end as rec) pct
    where p.status = 'ativo'
      and not exists (select 1 from public.parc_cobrancas x where x.purchase_id = c.purchase_id and x.tipo in ('nova','renovacao'))
    returning 1
  ) select count(*) into v_cob from novas;

  -- ===== 3) CANCELAMENTOS: reembolso / chargeback / cancelamento da compra =====
  with canc as (
    update public.parc_cobrancas x
       set status = 'cancelada', cancelada_em = now(), motivo = e.event_type
      from (select distinct purchase_id, min(event_type) as event_type from public.hotmart_eventos
             where upper(event_type) in ('PURCHASE_REFUNDED','PURCHASE_CHARGEBACK','PURCHASE_CANCELED','PURCHASE_PROTEST')
               and purchase_id is not null group by purchase_id) e
     where x.purchase_id = e.purchase_id and x.tipo in ('nova','renovacao') and x.status in ('pendente','confirmada')
    returning 1
  ) select count(*) into v_canc from canc;
  -- se já tinha sido PAGA, entra um estorno negativo (não apaga história)
  insert into public.parc_cobrancas (purchase_id, code, user_id, subscription_id, plano, tipo, bruto, taxa, liquido,
                                     pct_aplicado, pct_bonus, comissao, nivel_no_momento, vp, ocorreu_em, status, confirmada_em, motivo)
  select x.purchase_id, x.code, x.user_id, x.subscription_id, x.plano, 'estorno', x.bruto, x.taxa, x.liquido,
         x.pct_aplicado, x.pct_bonus, -x.comissao, x.nivel_no_momento, 0, now(), 'confirmada', now(), 'estorno de cobrança já paga'
  from public.parc_cobrancas x
  join (select distinct purchase_id from public.hotmart_eventos
         where upper(event_type) in ('PURCHASE_REFUNDED','PURCHASE_CHARGEBACK','PURCHASE_CANCELED','PURCHASE_PROTEST')) e on e.purchase_id = x.purchase_id
  where x.tipo in ('nova','renovacao') and x.status = 'paga'
    and not exists (select 1 from public.parc_cobrancas y where y.purchase_id = x.purchase_id and y.tipo = 'estorno');
  update public.parc_cobrancas x set status = 'cancelada', cancelada_em = now(), motivo = 'estornada após pagamento'
   where x.tipo in ('nova','renovacao') and x.status = 'paga'
     and exists (select 1 from public.parc_cobrancas y where y.purchase_id = x.purchase_id and y.tipo = 'estorno');

  -- ===== 4) PENDENTE → CONFIRMADA depois do prazo =====
  with conf as (
    update public.parc_cobrancas set status = 'confirmada', confirmada_em = now()
     where status = 'pendente' and ocorreu_em <= now() - make_interval(days => v_dias)
    returning 1
  ) select count(*) into v_conf from conf;

  -- ===== 5) VP ATIVOS e NÍVEL (assinaturas ativas agora, não vendas históricas) =====
  update public.parceiros p set
    vp_ativos = coalesce((
      select sum(coalesce(pl.vp, 1))
      from public.parc_indicacoes i
      join public.subscriptions s on s.user_id = i.user_id and s.status = 'active' and s.current_period_end > now()
      left join public.parc_planos pl on pl.slug = i.plano
      where i.code = upper(trim(p.code))), 0),
    atualizado_em = now();
  update public.parceiros p set nivel = n.slug
  from (select p2.code, (select n.slug from public.parc_niveis n where n.ativo and n.vp_min <= p2.vp_ativos order by n.ordem desc limit 1) as slug
        from public.parceiros p2) n
  where n.code = p.code and n.slug is not null and n.slug <> p.nivel;

  -- ===== 6) CONQUISTAS =====
  insert into public.parc_conquistas (code, tipo, nome)
  select p.code, c.tipo, c.nome
  from public.parceiros p
  cross join lateral (values
    ('primeira_assinatura', 'Primeira assinatura', (select count(*) from public.parc_cobrancas x where x.code = p.code and x.tipo = 'nova' and x.status <> 'cancelada') >= 1),
    ('ativos_5',   '5 clientes ativos',   (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo') >= 5),
    ('ativos_10',  '10 clientes ativos',  (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo') >= 10),
    ('ativos_25',  '25 clientes ativos',  (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo') >= 25),
    ('ativos_50',  '50 clientes ativos',  (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo') >= 50),
    ('ativos_100', '100 clientes ativos', (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo') >= 100),
    ('nivel_embaixador', 'Embaixador', p.vp_ativos >= (select vp_min from public.parc_niveis where slug = 'embaixador')),
    ('nivel_pro',        'Pro',        p.vp_ativos >= (select vp_min from public.parc_niveis where slug = 'pro')),
    ('nivel_elite',      'Elite',      p.vp_ativos >= (select vp_min from public.parc_niveis where slug = 'elite'))
  ) as c(tipo, nome, ok)
  where c.ok
  on conflict (code, tipo) do nothing;

  return jsonb_build_object('indicacoes', v_ind, 'cobrancas_novas', v_cob, 'canceladas', v_canc, 'confirmadas', v_conf, 'em', now());
end $function$;
revoke all on function public.parc_sync() from public, anon, authenticated;

create or replace function public.parc_fixar_minha_origem(p_code text default null) returns text language plpgsql security definer set search_path to 'public' as $function$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_atual text; v_criado timestamptz; v_ok text;
begin
  if v_uid is null then return null; end if;
  select origem_ref, created_at into v_atual, v_criado from public.profiles where user_id = v_uid;
  if not found then return null; end if;
  if v_atual is not null then return upper(btrim(v_atual)); end if;
  if length(v_code) < 3 then return null; end if;
  if v_criado < now() - interval '7 days' then return null; end if;
  select code into v_ok from public.parceiros where upper(code) = v_code and status = 'ativo';
  if v_ok is null then return null; end if;

  perform set_config('vant.fixar_origem', '1', true);
  update public.profiles set origem_ref = v_ok, origem_fixada_em = now()
   where user_id = v_uid and origem_ref is null;
  perform set_config('vant.fixar_origem', '', true);
  return v_ok;
end $function$;

CREATE OR REPLACE FUNCTION public.crm_afiliados(p_mes text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare ini timestamptz; fim timestamptz; v_dom text; dono boolean;
begin
  if not public.is_orbis_crm() then raise exception 'apenas admin ou comercial'; end if;
  dono := public.is_orbis_admin();
  ini := coalesce(to_timestamp(p_mes || '-01', 'YYYY-MM-DD') at time zone 'America/Sao_Paulo',
                  date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo');
  fim := (ini at time zone 'America/Sao_Paulo' + interval '1 month') at time zone 'America/Sao_Paulo';
  v_dom := coalesce(public.parc_cfg('dominio')#>>'{}', 'https://app.orbis.inf.br');
  return coalesce((
    select jsonb_agg(x order by (x->>'ativos')::int desc, (x->>'cadastros_mes')::int desc) from (
    select jsonb_build_object(
      'code', p.code, 'nome', p.nome, 'tipo', p.tipo, 'status', p.status, 'nivel', p.nivel,
      'nivel_nome', (select nome from public.parc_niveis where slug = p.nivel), 'vp', p.vp_ativos,
      'pct_recorrente', p.pct_recorrente, 'pct_bonus', p.pct_bonus_primeira,
      'pix', case when dono then public.parc_pix_mascarado(p.pix_chave) end,
      'link', v_dom || '/r/' || p.slug, 'link_cupom', v_dom || '/?cupom=' || p.code,
      'painel', case when dono then v_dom || '/parceiro/?t=' || p.token end,
      'entrou_em', to_char(p.entrou_em at time zone 'America/Sao_Paulo','DD/MM/YYYY'),
      'leads_mes',       (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and coalesce(i.conta_em, i.cadastro_em) >= ini and coalesce(i.conta_em, i.cadastro_em) < fim),
      'cadastros_mes',   (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.user_id is not null and i.conta_em >= ini and i.conta_em < fim),
      'cadastros_total', (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.user_id is not null),
      'cliques_mes',     (select count(*) from public.parc_cliques c where c.code = upper(trim(p.code)) and c.criado_em >= ini and c.criado_em < fim),
      'assinaturas_mes', (select count(distinct i.user_id) from public.parc_indicacoes i where i.code = upper(trim(p.code))
                            and ((i.assinou_em >= ini and i.assinou_em < fim)
                              or exists (select 1 from public.parc_cobrancas x where x.code = p.code and x.user_id = i.user_id and x.tipo = 'nova' and x.status <> 'cancelada' and x.ocorreu_em >= ini and x.ocorreu_em < fim))),
      'assinaturas_total', (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and (i.assinou_em is not null or i.status in ('ativo','inadimplente','cancelado','expirado'))),
      'ativos',          (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo'),
      'ativos_do_mes',   (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo' and i.assinou_em >= ini and i.assinou_em < fim),
      'novos_mes',     (select count(*) from public.parc_cobrancas x where x.code = p.code and x.tipo = 'nova' and x.status <> 'cancelada' and x.ocorreu_em >= ini and x.ocorreu_em < fim),
      'renov_mes',     (select count(*) from public.parc_cobrancas x where x.code = p.code and x.tipo = 'renovacao' and x.status <> 'cancelada' and x.ocorreu_em >= ini and x.ocorreu_em < fim),
      'receita_mes',   case when dono then (select coalesce(sum(liquido),0) from public.parc_cobrancas x where x.code = p.code and x.tipo in ('nova','renovacao') and x.status <> 'cancelada' and x.ocorreu_em >= ini and x.ocorreu_em < fim) end,
      'receita_total', case when dono then (select coalesce(sum(liquido),0) from public.parc_cobrancas x where x.code = p.code and x.tipo in ('nova','renovacao') and x.status <> 'cancelada') end,
      'com_novos_mes', case when dono then (select coalesce(sum(comissao),0) from public.parc_cobrancas x where x.code = p.code and x.tipo = 'nova' and x.status <> 'cancelada' and x.ocorreu_em >= ini and x.ocorreu_em < fim) end,
      'com_renov_mes', case when dono then (select coalesce(sum(comissao),0) from public.parc_cobrancas x where x.code = p.code and x.tipo = 'renovacao' and x.status <> 'cancelada' and x.ocorreu_em >= ini and x.ocorreu_em < fim) end,
      'com_mes',       case when dono then (select coalesce(sum(comissao),0) from public.parc_cobrancas x where x.code = p.code and x.status in ('confirmada','paga') and x.ocorreu_em >= ini and x.ocorreu_em < fim) end,
      'com_pendente_mes', case when dono then (select coalesce(sum(comissao),0) from public.parc_cobrancas x where x.code = p.code and x.status = 'pendente' and x.ocorreu_em >= ini and x.ocorreu_em < fim) end,
      'com_cancelada_mes',case when dono then (select coalesce(sum(comissao),0) from public.parc_cobrancas x where x.code = p.code and x.status = 'cancelada' and x.ocorreu_em >= ini and x.ocorreu_em < fim) end,
      'com_paga_mes',  case when dono then (select coalesce(sum(valor),0) from public.parc_pagamentos g where g.code = p.code and g.status = 'pago' and g.pago_em >= ini and g.pago_em < fim) end,
      'com_acumulada', case when dono then (select coalesce(sum(comissao),0) from public.parc_cobrancas x where x.code = p.code and x.status in ('confirmada','paga')) end,
      'com_confirmada',case when dono then (select coalesce(sum(comissao),0) from public.parc_cobrancas x where x.code = p.code and x.status = 'confirmada') end,
      'com_paga',      case when dono then (select coalesce(sum(valor),0) from public.parc_pagamentos g where g.code = p.code and g.status = 'pago') end,
      'pagamentos',    case when dono then (select coalesce(jsonb_agg(jsonb_build_object('valor', g.valor, 'ref', g.referencia, 'em', to_char(g.pago_em at time zone 'America/Sao_Paulo','DD/MM/YYYY'), 'obs', g.obs, 'transacao', g.transacao) order by g.pago_em desc), '[]'::jsonb)
                        from public.parc_pagamentos g where g.code = p.code) else '[]'::jsonb end
    ) as x from public.parceiros p) z
  ), '[]'::jsonb);
end $function$;

create or replace function public.crm_comissao_pagar(p_code text, p_valor numeric, p_referencia text default null, p_obs text default null, p_transacao text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r public.parc_pagamentos; v_resta numeric; v_row record; v_pix text;
begin
  if not public.is_orbis_admin() then raise exception 'apenas admin'; end if;
  if p_valor is null or p_valor <= 0 then raise exception 'valor precisa ser maior que zero'; end if;
  select public.parc_pix_mascarado(pix_chave) into v_pix from public.parceiros where code = p_code;
  insert into public.parc_pagamentos (code, valor, referencia, obs, transacao, pix_mascarado, por)
  values (p_code, round(p_valor,2), nullif(p_referencia,''), nullif(p_obs,''), nullif(p_transacao,''), v_pix, auth.uid()) returning * into r;
  v_resta := r.valor;
  for v_row in select id, comissao from public.parc_cobrancas where code = p_code and status = 'confirmada' order by ocorreu_em, id loop
    exit when v_resta < v_row.comissao - 0.005;
    update public.parc_cobrancas set status = 'paga', pagamento_id = r.id where id = v_row.id;
    v_resta := v_resta - v_row.comissao;
  end loop;
  return jsonb_build_object('id', r.id, 'code', r.code, 'valor', r.valor, 'nao_alocado', round(v_resta,2));
end $function$;

update public.parc_planos set nome = 'Mensal' where slug = 'mensal' and nome = 'Essencial';
update public.parc_planos set nome = 'Plus', preco_ref = 59.90 where slug = 'plus' and nome = 'Pro mensal';
update public.parc_planos set nome = 'Pro' where slug = 'pro' and nome = 'Pro anual';

-- Indica functions (after the restore above no shared object calls them)
drop function if exists public.indica_cfg_ids(text);
drop function if exists public.indica_eh_pagador();
drop function if exists public.indica_pode_entrar(uuid);
drop function if exists public.indica_assinante_ativo(uuid);
drop function if exists public.indica_mesma_pessoa(uuid, uuid);
drop function if exists public.indica_gerar_codigo();
drop function if exists public.indica_alerta(text, text, text, uuid, jsonb);
drop function if exists public.indica_saldo(text);
drop function if exists public.indica_ligado();
drop function if exists public.indica_compras_fonte();
drop function if exists public.indica_estornos_fonte();
drop function if exists public.indica_sync();
drop function if exists public.indica_participar(text);
drop function if exists public.indica_painel();
drop function if exists public.indica_pedir_saque(text, text);
drop function if exists public.indica_kit();
drop function if exists public.indica_saque_admin(bigint, text, text, text, text);
drop function if exists public.crm_indica_saques();
drop function if exists public.crm_indica_resumo(date, date, text);
drop function if exists public.crm_indica_alertas();
drop function if exists public.crm_indica_alerta_resolver(bigint);
drop function if exists public.crm_indica_materiais();
drop function if exists public.crm_indica_material_salvar(bigint, text, text, text, text, boolean, integer);
drop function if exists public.crm_parceiro_especial(text, boolean);
drop function if exists public.indica_apagar_pix();
drop function if exists public.indica_teste_conta_ok(uuid);
drop function if exists public.indica_teste_contas();
drop function if exists public.indica_teste_acao(text, uuid, text, text, integer, text);
drop function if exists public.indica_teste_limpar();

commit;
