-- ============================================================================================
-- VANT Indica (Rick, 30/11/2026 15:52, approved): the self-service door to the EXISTING partner
-- program. Same tables (parceiros, parc_cobrancas, parc_pagamentos, parc_indicacoes, parc_cliques),
-- same /r/ link and click log, same account attribution (profiles.origem_ref), same Hotmart webhook
-- and the same hourly parc_sync. What is new is only what the program did not have:
--   * tipo 'indica' in parceiros, created by the seller himself in the app (accepting the terms);
--   * 30% of the first eligible payment (what the customer paid, before platform fees and without
--     installment interest = purchase.price), released one day after the purchase's own Hotmart
--     guarantee date (product.warranty_date in the webhook payload; 7 days on 30/11);
--   * withdrawals requested in the app (minimum R$ 50, whole available balance), reserved
--     atomically, approved and paid only by the configured payer account; full history;
--   * the "Kit de divulgação" materials, managed in the CRM;
--   * a log of suspected fraud and every decision taken on a purchase.
-- The 46 existing partners keep everything: parc_sync only gains a filter so it never computes an
-- Indica participant by the old rule (and never confirms an Indica commission before its date).
-- Apple purchases stay "em análise" (no value) until Rick approves their rule.
-- ============================================================================================

-- ------------------------------------------------------------------ 0) settings (editable)
insert into public.parc_config (chave, valor, descricao) values
  ('indica_pct', '30', 'VANT Indica: % sobre o primeiro pagamento elegível (valor pago, sem juros, antes das taxas)'),
  ('indica_saque_minimo', '50', 'VANT Indica: saque mínimo em R$'),
  ('indica_validade_dias', '90', 'VANT Indica: dias desde o cadastro do indicado em que a indicação vale'),
  ('indica_garantia_dias', '7', 'VANT Indica: garantia usada só quando a compra não traz product.warranty_date'),
  ('indica_prazo_pagamento_dias_uteis', '3', 'VANT Indica: prazo de pagamento depois de um pedido válido'),
  ('indica_pagadores', '["79312077-3496-44b0-b543-4c9f81425425"]', 'VANT Indica: contas que aprovam e registram pagamentos de saque'),
  ('indica_contas_teste', '["6261573e-d339-466d-b7de-665d2b6c76f4", "79312077-3496-44b0-b543-4c9f81425425"]', 'VANT Indica: contas de homologação que podem participar sem assinatura paga'),
  ('indica_ofertas', '{"8qbxvm9p": "essencial", "5y86n311": "pro_mensal", "ew11enu0": "pro_anual"}', 'VANT Indica: código da oferta Hotmart -> plano'),
  ('indica_precos', '{"essencial": 29.90, "pro_mensal": 49.90, "pro_anual": 337.45}', 'VANT Indica: preços comerciais à vista usados só no simulador'),
  ('indica_termos_versao', '"2026-11-30"', 'VANT Indica: versão dos termos que o participante aceita'),
  ('indica_aberto', 'false', 'VANT Indica: false = só as contas de indica_contas_teste podem entrar (homologação); true = todos os assinantes'),
  ('indica_ativo', 'true', 'VANT Indica: false = programa desligado na hora (sem comissões novas, sem entradas, sem saques novos, painel oculto); os dados ficam'),
  ('indica_disponibilidade_dias', '{"CREDIT_CARD": 30, "PIX": 2, "PIX_AUTOMATIC": 2, "BILLET": 2, "padrao": 30}', 'VANT Indica: dias até o dinheiro da venda ficar disponível na Hotmart, por forma de pagamento (cartão: prazo padrão de 30 dias)'),
  ('indica_libera_real_automatico', 'false', 'VANT Indica: false = comissões de compras REAIS nunca ficam disponíveis sozinhas (só depois de o Rick confirmar o prazo de recebimento configurado na Hotmart e trocar para true)')
on conflict (chave) do nothing;

-- plan names shown in the panels (display only: slugs, price ranges and VP stay the same)
update public.parc_planos set nome = 'Essencial' where slug = 'mensal' and nome = 'Mensal';
update public.parc_planos set nome = 'Pro mensal', preco_ref = 49.90 where slug = 'plus' and nome = 'Plus';
update public.parc_planos set nome = 'Pro anual' where slug = 'pro' and nome = 'Pro';

-- ------------------------------------------------------------------ 1) schema
alter table public.parceiros add column if not exists termos_versao text;
alter table public.parceiros add column if not exists termos_aceitos_em timestamptz;
alter table public.parceiros add column if not exists contrato_especial boolean not null default false;
create unique index if not exists parceiros_um_por_conta on public.parceiros (user_id) where user_id is not null;

alter table public.parc_cobrancas drop constraint if exists parc_cobrancas_tipo_check;
alter table public.parc_cobrancas add constraint parc_cobrancas_tipo_check
  check (tipo in ('nova', 'renovacao', 'upgrade', 'downgrade', 'reembolso', 'estorno', 'indica'));
alter table public.parc_cobrancas drop constraint if exists parc_cobrancas_status_check;
alter table public.parc_cobrancas add constraint parc_cobrancas_status_check
  check (status in ('pendente', 'confirmada', 'paga', 'cancelada', 'em_analise'));
alter table public.parc_cobrancas add column if not exists libera_em timestamptz;
alter table public.parc_cobrancas add column if not exists saque_id bigint;
alter table public.parc_cobrancas add column if not exists origem text;
-- one acquisition pays one partner, whatever the program
create unique index if not exists parc_cobrancas_aquisicao_unica on public.parc_cobrancas (purchase_id)
  where purchase_id is not null and tipo in ('nova', 'indica');

-- every purchase the Indica rule has looked at, with the decision (never evaluated twice)
create table if not exists public.indica_decisoes (
  purchase_id text primary key,
  code text,
  user_id uuid,
  decisao text not null,          -- comissao | em_analise | nao_elegivel
  motivo text,
  em timestamptz not null default now()
);

create table if not exists public.parc_alertas (
  id bigserial primary key,
  tipo text not null,             -- autoindicacao | sck_divergente | conflito_parceiro | estorno_reservado | estorno_apos_saque
  chave text not null,
  code text,
  user_id uuid,
  detalhe jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now(),
  resolvido_em timestamptz,
  unique (tipo, chave)
);

create table if not exists public.parc_saques (
  id bigserial primary key,
  code text not null,
  user_id uuid not null,
  valor numeric not null check (valor > 0),
  pix_tipo text not null,
  pix_chave text not null,
  pix_mascarado text not null,
  status text not null default 'solicitado' check (status in ('solicitado', 'aprovado', 'pago', 'recusado')),
  solicitado_em timestamptz not null default now(),
  aprovado_em timestamptz, aprovado_por uuid,
  pago_em timestamptz, pago_por uuid,
  transacao text, comprovante_url text, motivo text,
  pagamento_id bigint,
  revisar boolean not null default false
);
create unique index if not exists parc_saques_um_aberto on public.parc_saques (code) where status in ('solicitado', 'aprovado');

create table if not exists public.parc_saques_historico (
  id bigserial primary key,
  saque_id bigint not null references public.parc_saques(id),
  de text, para text not null,
  por uuid,
  em timestamptz not null default now(),
  detalhe text
);

create table if not exists public.parc_materiais (
  id bigserial primary key,
  tipo text not null check (tipo in ('story', 'whatsapp', 'mensagem', 'video')),
  titulo text not null,
  texto text,
  arquivo_url text,
  ativo boolean not null default true,
  ordem integer not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  por uuid
);

create table if not exists public.parc_admin_log (
  id bigserial primary key,
  por uuid,
  acao text not null,
  alvo text,
  detalhe jsonb not null default '{}'::jsonb,
  em timestamptz not null default now()
);

-- nothing of this is read or written directly by the app: only through the functions below
alter table public.indica_decisoes enable row level security;
alter table public.parc_alertas enable row level security;
alter table public.parc_saques enable row level security;
alter table public.parc_saques_historico enable row level security;
alter table public.parc_materiais enable row level security;
alter table public.parc_admin_log enable row level security;
revoke all on public.indica_decisoes, public.parc_alertas, public.parc_saques, public.parc_saques_historico,
              public.parc_materiais, public.parc_admin_log from public, anon, authenticated;

-- ------------------------------------------------------------------ 2) helpers
create or replace function public.indica_cfg_ids(p_chave text) returns uuid[]
language sql stable security definer set search_path to 'public' as $$
  select coalesce(array(select jsonb_array_elements_text(public.parc_cfg(p_chave))::uuid), '{}'::uuid[])
$$;

create or replace function public.indica_eh_pagador() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select auth.uid() is not null and auth.uid() = any (public.indica_cfg_ids('indica_pagadores'))
$$;

-- homologation first: until indica_aberto = true only the test accounts can join
create or replace function public.indica_pode_entrar(p_user uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((public.parc_cfg('indica_aberto'))::boolean, false) or p_user = any (public.indica_cfg_ids('indica_contas_teste'))
$$;

-- a paying subscriber now (Hotmart or Apple), or a homologation account
create or replace function public.indica_assinante_ativo(p_user uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select p_user = any (public.indica_cfg_ids('indica_contas_teste'))
      or exists (select 1 from public.subscriptions s where s.user_id = p_user and s.status = 'active'
                  and coalesce(s.grace_until, s.current_period_end) >= now())
      or exists (select 1 from public.apple_assinaturas a where a.user_id = p_user and a.direito = 'plano'
                  and a.revogada_em is null and coalesce(a.tolerancia_ate, a.expira_em) > now())
$$;

-- same person: same account, CPF, e-mail or phone
create or replace function public.indica_mesma_pessoa(p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select p_a = p_b or exists (
    select 1 from public.profiles a, public.profiles b
     where a.user_id = p_a and b.user_id = p_b
       and ((nullif(regexp_replace(coalesce(a.cpf, ''), '\D', '', 'g'), '') = nullif(regexp_replace(coalesce(b.cpf, ''), '\D', '', 'g'), ''))
         or (nullif(lower(btrim(a.email)), '') = nullif(lower(btrim(b.email)), ''))
         or (public.orbis_fone_chave(coalesce(nullif(a.phone, ''), a.whatsapp_public)) = public.orbis_fone_chave(coalesce(nullif(b.phone, ''), b.whatsapp_public)))))
$$;

create or replace function public.indica_gerar_codigo() returns text
language plpgsql volatile security definer set search_path to 'public' as $$
declare v text; alfabeto text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; i int;
begin
  loop
    v := '';
    for i in 1..8 loop v := v || substr(alfabeto, 1 + floor(random() * 31)::int, 1); end loop;
    exit when not exists (select 1 from public.parceiros p where upper(p.code) = v or upper(coalesce(p.slug, '')) = v);
  end loop;
  return v;
end $$;

create or replace function public.indica_alerta(p_tipo text, p_chave text, p_code text, p_user uuid, p_detalhe jsonb) returns void
language sql security definer set search_path to 'public' as $$
  insert into public.parc_alertas (tipo, chave, code, user_id, detalhe) values (p_tipo, p_chave, p_code, p_user, coalesce(p_detalhe, '{}'))
  on conflict (tipo, chave) do nothing
$$;

-- balance of one Indica partner, always computed (never stored)
create or replace function public.indica_saldo(p_code text) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'disponivel', coalesce(round(sum(c.comissao) filter (where c.status = 'confirmada' and c.saque_id is null), 2), 0),
    'pendente', coalesce(round(sum(c.comissao) filter (where c.status = 'pendente'), 2), 0),
    'em_analise', count(*) filter (where c.status = 'em_analise'),
    'em_processamento', coalesce(round(sum(c.comissao) filter (where c.status = 'confirmada' and c.saque_id is not null), 2), 0),
    'pago', coalesce(round(sum(c.comissao) filter (where c.status = 'paga'), 2), 0))
  from public.parc_cobrancas c where c.code = p_code and c.tipo in ('indica', 'estorno')
$$;

revoke all on function public.indica_cfg_ids(text), public.indica_pode_entrar(uuid), public.indica_assinante_ativo(uuid), public.indica_mesma_pessoa(uuid, uuid),
  public.indica_gerar_codigo(), public.indica_alerta(text, text, text, uuid, jsonb), public.indica_saldo(text) from public, anon, authenticated;
revoke all on function public.indica_eh_pagador() from public, anon;
grant execute on function public.indica_eh_pagador() to authenticated;

-- ------------------------------------------------------------------ 3) the hourly rule
create or replace function public.indica_ligado() returns boolean
language sql stable security definer set search_path to 'public' as $$
  select coalesce((public.parc_cfg('indica_ativo'))::boolean, true)
$$;
revoke all on function public.indica_ligado() from public, anon, authenticated;

-- homologation purchases: fictitious, created only by the payer account for accounts referred by a test
-- affiliate. They never touch hotmart_eventos (cash, revenue, subscriptions): only the Indica rule reads them.
create table if not exists public.indica_compras_teste (
  purchase_id text primary key,
  user_id uuid not null,
  valor numeric not null check (valor > 0),
  oferta text,
  tipo_pagamento text not null default 'CREDIT_CARD',
  parcelas integer not null default 1,
  estorno text check (estorno in ('PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK')),
  estornado_em timestamptz,
  criado_em timestamptz not null default now(),
  por uuid
);
alter table public.indica_compras_teste enable row level security;
revoke all on public.indica_compras_teste from public, anon, authenticated;

-- what the rule reads: the real Hotmart first charges, plus the homologation purchases
create or replace function public.indica_compras_fonte()
returns table (purchase_id text, user_id uuid, subscription_id text, bruto numeric, liquido numeric, recebido_em timestamptz,
               renovacao boolean, payload jsonb, origem text)
language sql stable security definer set search_path to 'public' as $$
  select c.purchase_id, c.user_id, c.subscription_id, c.bruto, c.liquido, c.recebido_em, c.renovacao,
         (select e.payload from public.hotmart_eventos e where e.purchase_id = c.purchase_id
           and e.event_type in ('PURCHASE_APPROVED', 'PURCHASE_COMPLETE') order by e.recebido_em limit 1), 'hotmart'
    from public._crm_compras_hotmart c
  union all
  select t.purchase_id, t.user_id, null, t.valor, t.valor, t.criado_em, false,
         jsonb_build_object('data', jsonb_build_object(
           'product', jsonb_build_object('warranty_date', to_char((t.criado_em + interval '7 days') at time zone 'UTC', 'YYYY-MM-DD"T"00:00:00"Z"')),
           'purchase', jsonb_build_object('approved_date', (extract(epoch from t.criado_em) * 1000)::bigint, 'offer', jsonb_build_object('code', t.oferta),
             'recurrence_number', 1, 'payment', jsonb_build_object('type', t.tipo_pagamento, 'installments_number', t.parcelas)))), 'homologacao'
    from public.indica_compras_teste t
$$;
create or replace function public.indica_estornos_fonte() returns table (purchase_id text, event_type text)
language sql stable security definer set search_path to 'public' as $$
  select purchase_id, min(event_type) from public.hotmart_eventos
   where upper(event_type) in ('PURCHASE_REFUNDED', 'PURCHASE_CHARGEBACK', 'PURCHASE_CANCELED', 'PURCHASE_PROTEST') and purchase_id is not null
   group by purchase_id
  union all
  select purchase_id, estorno from public.indica_compras_teste where estorno is not null
$$;
revoke all on function public.indica_compras_fonte(), public.indica_estornos_fonte() from public, anon, authenticated;

create or replace function public.indica_sync() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare
  r record; v_pct numeric := coalesce(public.parc_cfg_num('indica_pct'), 30);
  v_validade int := coalesce(public.parc_cfg_num('indica_validade_dias'), 90)::int;
  v_garantia int := coalesce(public.parc_cfg_num('indica_garantia_dias'), 7)::int;
  v_motivo text; v_plano text; v_fim_garantia date; v_forma text; v_parcelas int; v_rec int;
  v_aprovado timestamptz; v_dias_disp int; v_libera timestamptz; v_disp jsonb := coalesce(public.parc_cfg('indica_disponibilidade_dias'), '{}'::jsonb);
  v_novas int := 0; v_analise int := 0; v_recusas int := 0; v_canc int := 0; v_estornos int := 0; v_conf int := 0;
begin
  if not public.indica_ligado() then return jsonb_build_object('desligado', true); end if;
  -- a) first payments of accounts that came through an Indica link (the account decides; sck only checks)
  for r in
    select c.purchase_id, c.user_id, c.subscription_id, c.bruto, c.liquido, c.recebido_em, c.renovacao, c.payload, c.origem,
           p.code, p.user_id as afiliado, p.status as afiliado_status, pr.created_at as conta_em,
           a.code as juiz_code, jp.tipo as juiz_tipo
      from public.indica_compras_fonte() c
      join public.profiles pr on pr.user_id = c.user_id
      join public.parceiros p on upper(p.code) = upper(btrim(pr.origem_ref)) and p.tipo = 'indica'
      left join public.orbis_atribuicao a on a.user_id = c.user_id
      left join public.parceiros jp on upper(jp.code) = a.code
     where c.user_id is not null
       and not exists (select 1 from public.indica_decisoes d where d.purchase_id = c.purchase_id)
       and not exists (select 1 from public.parc_cobrancas x where x.purchase_id = c.purchase_id and x.tipo = 'indica')
     order by c.recebido_em
  loop
    -- an old partner (influencer / affiliate) owns this account by the old rule: it stays his
    if r.juiz_tipo is not null and r.juiz_tipo <> 'indica' then
      perform public.indica_alerta('conflito_parceiro', r.purchase_id, r.code, r.user_id, jsonb_build_object('dono_antigo', r.juiz_code));
      insert into public.indica_decisoes (purchase_id, code, user_id, decisao, motivo) values (r.purchase_id, r.code, r.user_id, 'nao_elegivel', 'conta_de_outro_parceiro');
      v_recusas := v_recusas + 1; continue;
    end if;
    if r.juiz_code is not null and r.juiz_code <> upper(r.code) then
      perform public.indica_alerta('sck_divergente', r.purchase_id, r.code, r.user_id, jsonb_build_object('sck', r.juiz_code));
    end if;

    v_rec := coalesce(nullif(r.payload #>> '{data,purchase,recurrence_number}', '')::int, 1);
    v_forma := r.payload #>> '{data,purchase,payment,type}';
    v_parcelas := coalesce(nullif(r.payload #>> '{data,purchase,payment,installments_number}', '')::int, 1);
    v_motivo := case
      when r.renovacao or v_rec > 1 then 'renovacao'
      when public.indica_mesma_pessoa(r.user_id, r.afiliado) then 'autoindicacao'
      when r.afiliado_status <> 'ativo' then 'afiliado_bloqueado'
      when r.recebido_em > r.conta_em + make_interval(days => v_validade) then 'fora_do_prazo'
      when coalesce(r.bruto, 0) <= 0 then 'sem_valor'
      when exists (select 1 from public.hotmart_eventos e
                    where e.event_type in ('PURCHASE_APPROVED', 'PURCHASE_COMPLETE') and e.purchase_id is distinct from r.purchase_id
                      and e.recebido_em < r.recebido_em
                      and (e.user_id = r.user_id
                           or (nullif(regexp_replace(coalesce(e.buyer_cpf, ''), '\D', '', 'g'), '') = (select nullif(regexp_replace(coalesce(cpf, ''), '\D', '', 'g'), '') from public.profiles where user_id = r.user_id))
                           or (nullif(lower(btrim(e.buyer_email)), '') = (select nullif(lower(btrim(email)), '') from public.profiles where user_id = r.user_id))))
           or exists (select 1 from public.apple_assinaturas aa where aa.user_id = r.user_id and aa.assinado_em < r.recebido_em)
        then 'nao_e_primeiro_pagamento'
      when not public.indica_assinante_ativo(r.afiliado) then 'afiliado_inativo'
    end;
    if v_motivo = 'autoindicacao' then
      perform public.indica_alerta('autoindicacao', r.purchase_id, r.code, r.user_id, '{}'::jsonb);
    end if;
    if v_motivo is not null then
      insert into public.indica_decisoes (purchase_id, code, user_id, decisao, motivo) values (r.purchase_id, r.code, r.user_id, 'nao_elegivel', v_motivo);
      v_recusas := v_recusas + 1; continue;
    end if;

    v_plano := coalesce(public.parc_cfg('indica_ofertas') ->> (r.payload #>> '{data,purchase,offer,code}'), public.parc_plano_por_bruto(r.bruto));
    v_fim_garantia := coalesce(((nullif(r.payload #>> '{data,product,warranty_date}', ''))::timestamptz at time zone 'UTC')::date,
                               (r.recebido_em at time zone 'America/Sao_Paulo')::date + v_garantia);
    -- available only when BOTH hold: the guarantee ended one day ago AND Hotmart released the money of this sale
    -- to VANT (card 30 days by default, Pix/boleto 2): the commission is never paid out of VANT's own cash
    v_aprovado := coalesce(case when (r.payload #>> '{data,purchase,approved_date}') ~ '^\d+$'
                                then to_timestamp(((r.payload #>> '{data,purchase,approved_date}')::bigint / 1000)::double precision) end, r.recebido_em);
    v_dias_disp := coalesce((v_disp ->> coalesce(v_forma, ''))::int, (v_disp ->> 'padrao')::int, 30);
    v_libera := greatest((v_fim_garantia + 1)::timestamp at time zone 'America/Sao_Paulo', v_aprovado + make_interval(days => v_dias_disp));
    begin
      insert into public.parc_cobrancas (purchase_id, code, user_id, subscription_id, plano, tipo, bruto, taxa, liquido, pct_aplicado, pct_bonus,
                                         comissao, vp, ocorreu_em, status, libera_em, origem, motivo)
      values (r.purchase_id, r.code, r.user_id, r.subscription_id, v_plano, 'indica', r.bruto, r.bruto - coalesce(r.liquido, r.bruto), coalesce(r.liquido, r.bruto),
              v_pct, 0, round(r.bruto * v_pct / 100, 2), 0, r.recebido_em,
              -- installments outside the credit card arrive month by month: never paid in advance
              case when v_parcelas > 1 and coalesce(v_forma, '') <> 'CREDIT_CARD' then 'em_analise' else 'pendente' end,
              v_libera, r.origem,
              case when v_parcelas > 1 and coalesce(v_forma, '') <> 'CREDIT_CARD' then 'parcelado_sem_cartao' end);
      insert into public.indica_decisoes (purchase_id, code, user_id, decisao, motivo)
      values (r.purchase_id, r.code, r.user_id, case when v_parcelas > 1 and coalesce(v_forma, '') <> 'CREDIT_CARD' then 'em_analise' else 'comissao' end, null);
      if v_parcelas > 1 and coalesce(v_forma, '') <> 'CREDIT_CARD' then v_analise := v_analise + 1; else v_novas := v_novas + 1; end if;
    exception when unique_violation then
      insert into public.indica_decisoes (purchase_id, code, user_id, decisao, motivo) values (r.purchase_id, r.code, r.user_id, 'nao_elegivel', 'ja_remunerada')
      on conflict (purchase_id) do nothing;
    end;
  end loop;

  -- b) Apple purchases of referred accounts: recorded "em análise", without value, until the Apple rule exists
  insert into public.parc_cobrancas (purchase_id, code, user_id, plano, tipo, bruto, comissao, ocorreu_em, status, origem, motivo)
  select 'apple:' || aa.original_transaction_id, p.code, aa.user_id, case when aa.anual then 'pro_anual' else aa.nivel end, 'indica', 0, 0,
         coalesce(aa.assinado_em, aa.criado_em), 'em_analise', 'apple', 'apple_em_analise'
    from public.apple_assinaturas aa
    join public.profiles pr on pr.user_id = aa.user_id
    join public.parceiros p on upper(p.code) = upper(btrim(pr.origem_ref)) and p.tipo = 'indica'
   where coalesce(aa.ambiente, 'Production') <> 'Sandbox'
     and coalesce(aa.assinado_em, aa.criado_em) <= pr.created_at + make_interval(days => v_validade)
     and not public.indica_mesma_pessoa(aa.user_id, p.user_id)
     and not exists (select 1 from public.parc_cobrancas x where x.user_id = aa.user_id and x.tipo in ('nova', 'indica'))
  on conflict do nothing;

  -- c) refunds, chargebacks, cancelled purchases
  for r in
    select x.id, x.code, x.user_id, x.purchase_id, x.status, x.saque_id, x.comissao, e.event_type
      from public.parc_cobrancas x
      join public.indica_estornos_fonte() e on e.purchase_id = x.purchase_id
     where x.tipo = 'indica' and x.cancelada_em is null
  loop
    if r.status = 'paga' then
      -- already paid: the history stays, a negative entry is compensated by the next commissions
      insert into public.parc_cobrancas (purchase_id, code, user_id, tipo, comissao, ocorreu_em, status, confirmada_em, motivo, origem)
      values (r.purchase_id, r.code, r.user_id, 'estorno', -r.comissao, now(), 'confirmada', now(), 'estorno depois do saque: ' || r.event_type,
              case when r.purchase_id like 'TESTE-%' then 'homologacao' else 'hotmart' end)
      on conflict do nothing;
      update public.parc_cobrancas set cancelada_em = now(), motivo = 'estornada depois do saque: ' || r.event_type where id = r.id;
      perform public.indica_alerta('estorno_apos_saque', r.purchase_id, r.code, r.user_id, jsonb_build_object('valor', r.comissao));
      v_estornos := v_estornos + 1;
    else
      update public.parc_cobrancas set status = 'cancelada', cancelada_em = now(), motivo = r.event_type where id = r.id;
      if r.saque_id is not null then
        -- reserved in an open withdrawal: the payer recomputes it before paying
        update public.parc_saques set revisar = true where id = r.saque_id and status in ('solicitado', 'aprovado');
        insert into public.parc_saques_historico (saque_id, de, para, detalhe)
        select r.saque_id, s.status, s.status, 'comissão estornada antes do pagamento: ' || r.purchase_id from public.parc_saques s where s.id = r.saque_id;
        perform public.indica_alerta('estorno_reservado', r.purchase_id, r.code, r.user_id, jsonb_build_object('saque', r.saque_id));
      end if;
      v_canc := v_canc + 1;
    end if;
  end loop;

  -- d) pending -> available (guarantee + 1 day, and the money released by Hotmart)
  -- real purchases are released only after Rick confirms the Hotmart receiving setting (indica_libera_real_automatico)
  with c as (update public.parc_cobrancas set status = 'confirmada', confirmada_em = now()
              where tipo = 'indica' and status = 'pendente' and libera_em <= now()
                and (origem = 'homologacao' or coalesce((public.parc_cfg('indica_libera_real_automatico'))::boolean, false))
             returning 1)
  select count(*) into v_conf from c;

  return jsonb_build_object('novas', v_novas, 'em_analise', v_analise, 'nao_elegiveis', v_recusas, 'canceladas', v_canc,
                            'estornos', v_estornos, 'liberadas', v_conf);
end $$;
revoke all on function public.indica_sync() from public, anon, authenticated;

-- parc_sync as in production, with the Indica filters (marked "indica") and the Indica step at the end
create or replace function public.parc_sync() returns jsonb
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_ind int := 0; v_cob int := 0; v_canc int := 0; v_conf int := 0; v_indica jsonb;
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
      and p.tipo <> 'indica'                                                  -- indica: own rule (indica_sync)
      and not exists (select 1 from public.parc_cobrancas x where x.purchase_id = c.purchase_id and x.tipo in ('nova','renovacao','indica'))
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
       and tipo <> 'indica'                                                   -- indica: released by its own date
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

  -- ===== 7) VANT INDICA =====
  v_indica := public.indica_sync();

  return jsonb_build_object('indicacoes', v_ind, 'cobrancas_novas', v_cob, 'canceladas', v_canc, 'confirmadas', v_conf,
                            'indica', v_indica, 'em', now());
end $function$;
revoke all on function public.parc_sync() from public, anon, authenticated;

-- the account is stamped as before; an Indica code is refused for its own owner (same person)
create or replace function public.parc_fixar_minha_origem(p_code text default null) returns text
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_atual text; v_criado timestamptz; v_ok text; v_tipo text; v_dono uuid;
begin
  if v_uid is null then return null; end if;
  select origem_ref, created_at into v_atual, v_criado from public.profiles where user_id = v_uid;
  if not found then return null; end if;
  if v_atual is not null then return upper(btrim(v_atual)); end if;
  if length(v_code) < 3 then return null; end if;
  if v_criado < now() - interval '7 days' then return null; end if;
  select code, tipo, user_id into v_ok, v_tipo, v_dono from public.parceiros where upper(code) = v_code and status = 'ativo';
  if v_ok is null then return null; end if;
  if v_tipo = 'indica' and v_dono is not null and public.indica_mesma_pessoa(v_uid, v_dono) then   -- indica: no self-referral
    perform public.indica_alerta('autoindicacao', 'conta:' || v_uid::text, v_ok, v_uid, '{"no_cadastro": true}'::jsonb);
    return null;
  end if;

  perform set_config('vant.fixar_origem', '1', true);
  update public.profiles set origem_ref = v_ok, origem_fixada_em = now()
   where user_id = v_uid and origem_ref is null;
  perform set_config('vant.fixar_origem', '', true);
  return v_ok;
end $function$;

-- ------------------------------------------------------------------ 4) the seller (app)
create or replace function public.indica_participar(p_termos_versao text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); v_code text; pr record;
begin
  if u is null then raise exception 'sem_login'; end if;
  if exists (select 1 from public.parceiros where user_id = u) then return public.indica_painel(); end if;
  if not public.indica_ligado() then raise exception 'programa_desligado'; end if;
  if p_termos_versao is distinct from (public.parc_cfg('indica_termos_versao') #>> '{}') then raise exception 'termos_desatualizados'; end if;
  if not public.indica_pode_entrar(u) then raise exception 'em_homologacao'; end if;
  if not public.indica_assinante_ativo(u) then raise exception 'precisa_assinatura_ativa'; end if;
  select * into pr from public.profiles where user_id = u;
  if not found then raise exception 'sem_perfil'; end if;
  -- someone who already has a partner contract (influencer / affiliate) keeps it
  if exists (select 1 from public.parceiros p where p.tipo <> 'indica'
              and public.orbis_fone_chave(p.whatsapp) = public.orbis_fone_chave(coalesce(nullif(pr.phone, ''), pr.whatsapp_public))) then
    raise exception 'ja_e_parceiro';
  end if;
  perform pg_advisory_xact_lock(hashtext('indica_participar:' || u::text));
  if exists (select 1 from public.parceiros where user_id = u) then return public.indica_painel(); end if;
  v_code := public.indica_gerar_codigo();
  insert into public.parceiros (code, slug, nome, tipo, user_id, status, comissao, recorrente, pct_recorrente, pct_bonus_primeira,
                                entrou_em, whatsapp, termos_versao, termos_aceitos_em)
  values (v_code, v_code, coalesce(nullif(btrim(pr.nickname), ''), 'Afiliado VANT'), 'indica', u, 'ativo',
          coalesce(public.parc_cfg_num('indica_pct'), 30), false, 0, 0, now(), coalesce(nullif(pr.phone, ''), pr.whatsapp_public),
          p_termos_versao, now());
  return public.indica_painel();
end $$;

create or replace function public.indica_painel() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); p public.parceiros%rowtype; s jsonb; v_min numeric; v_dom text; v_pago boolean;
begin
  if u is null or not public.indica_ligado() then return null; end if;
  v_min := coalesce(public.parc_cfg_num('indica_saque_minimo'), 50);
  select * into p from public.parceiros where user_id = u;
  if not found then
    if not public.indica_pode_entrar(u) then return null; end if;           -- not open yet: the app hides it
    return jsonb_build_object('participa', false, 'pode_participar', public.indica_assinante_ativo(u),
      'termos_versao', public.parc_cfg('indica_termos_versao') #>> '{}',
      'regras', jsonb_build_object('pct', coalesce(public.parc_cfg_num('indica_pct'), 30), 'saque_minimo', v_min,
                                   'precos', public.parc_cfg('indica_precos')));
  end if;
  if p.tipo <> 'indica' then return jsonb_build_object('participa', false, 'outro_contrato', true); end if;
  s := public.indica_saldo(p.code);
  v_dom := coalesce(public.parc_cfg('dominio') #>> '{}', 'https://app.vantapp.com.br');
  v_pago := exists (select 1 from public.parc_saques x where x.code = p.code and x.status = 'pago');
  return jsonb_build_object(
    'participa', true,
    'bloqueado', p.status <> 'ativo',
    'ativo', public.indica_assinante_ativo(u),
    'vant_id', 'VANT-' || p.code,
    'codigo', p.code,
    'link', v_dom || '/i/' || p.code,
    'saldo', s,
    'saque_minimo', v_min,
    'falta_para_saque', greatest(v_min - (s ->> 'disponivel')::numeric, 0),
    'primeiro_saque', not v_pago,
    'pode_sacar', p.status = 'ativo' and (s ->> 'disponivel')::numeric >= v_min
                  and not exists (select 1 from public.parc_saques x where x.code = p.code and x.status in ('solicitado', 'aprovado')),
    'pix', case when p.pix_chave is not null then jsonb_build_object('tipo', p.pix_tipo, 'mascarado', public.parc_pix_mascarado(p.pix_chave)) end,
    'funil', jsonb_build_object(
      'cliques', (select count(*) from public.parc_cliques c where c.code = upper(p.code)),
      'cadastros', (select count(*) from public.parc_indicacoes i where i.code = upper(p.code) and i.user_id is not null),
      'testes', (select count(*) from public.parc_indicacoes i where i.code = upper(p.code) and i.teste_em is not null),
      'assinantes', (select count(*) from public.parc_cobrancas c where c.code = p.code and c.tipo = 'indica' and c.cancelada_em is null)),
    'comissoes', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', c.id,
        'cliente', public.parc_nome_curto((select coalesce(i.nome, pr.nickname) from public.profiles pr
                                             left join public.parc_indicacoes i on i.code = upper(p.code) and i.user_id = pr.user_id
                                            where pr.user_id = c.user_id limit 1)),
        'plano', coalesce((select pl.nome from public.parc_planos pl where pl.slug = c.plano),
                          case c.plano when 'essencial' then 'Essencial' when 'pro_mensal' then 'Pro mensal' when 'pro_anual' then 'Pro anual' else c.plano end),
        'pago_pelo_cliente', c.bruto, 'valor', c.comissao, 'origem', c.origem,
        'data', to_char(c.ocorreu_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'),
        'libera_em', to_char(c.libera_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'),
        'estado', case when c.tipo = 'estorno' then 'estorno'
                       when c.status = 'em_analise' then 'em_analise'
                       when c.status = 'pendente' then 'pendente'
                       when c.status = 'cancelada' then 'estornada'
                       when c.status = 'paga' and c.cancelada_em is not null then 'estornada_depois_do_saque'
                       when c.status = 'paga' then 'paga'
                       when c.saque_id is not null then 'em_processamento'
                       else 'disponivel' end)
        order by c.ocorreu_em desc, c.id desc), '[]'::jsonb)
      from public.parc_cobrancas c where c.code = p.code and c.tipo in ('indica', 'estorno')),
    'indicados', (select coalesce(jsonb_agg(jsonb_build_object(
        'cliente', public.parc_nome_curto(i.nome),
        'estado', case when i.status = 'teste' then 'em_teste' else 'cadastro' end,
        'desde', to_char(coalesce(i.conta_em, i.cadastro_em) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'))
        order by coalesce(i.conta_em, i.cadastro_em) desc nulls last), '[]'::jsonb)
      from (select * from public.parc_indicacoes i where i.code = upper(p.code) and i.user_id is not null
              and not exists (select 1 from public.parc_cobrancas c where c.code = p.code and c.user_id = i.user_id)
            order by coalesce(i.conta_em, i.cadastro_em) desc nulls last limit 50) i),
    'saques', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', x.id, 'valor', x.valor, 'estado', x.status, 'pix', x.pix_mascarado,
        'pedido_em', to_char(x.solicitado_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'),
        'pago_em', to_char(x.pago_em at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'),
        'comprovante', x.comprovante_url, 'motivo', x.motivo) order by x.solicitado_em desc), '[]'::jsonb)
      from public.parc_saques x where x.code = p.code),
    'regras', jsonb_build_object('pct', coalesce(public.parc_cfg_num('indica_pct'), 30), 'saque_minimo', v_min,
                                 'prazo_dias_uteis', coalesce(public.parc_cfg_num('indica_prazo_pagamento_dias_uteis'), 3),
                                 'validade_dias', coalesce(public.parc_cfg_num('indica_validade_dias'), 90),
                                 'precos', public.parc_cfg('indica_precos')));
end $$;

create or replace function public.indica_pedir_saque(p_pix_tipo text, p_pix_chave text) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); p public.parceiros%rowtype; v_min numeric; v_chave text; v_tipo text := lower(btrim(coalesce(p_pix_tipo, '')));
        v_id bigint; v_total numeric;
begin
  if u is null then raise exception 'sem_login'; end if;
  if not public.indica_ligado() then raise exception 'programa_desligado'; end if;
  -- the partner row is the lock: two taps or two phones at once wait here, one after the other
  select * into p from public.parceiros where user_id = u and tipo = 'indica' for update;
  if not found then raise exception 'nao_participa'; end if;
  if p.status <> 'ativo' then raise exception 'afiliado_bloqueado'; end if;
  if exists (select 1 from public.parc_saques where code = p.code and status in ('solicitado', 'aprovado')) then raise exception 'saque_aberto'; end if;

  v_chave := btrim(coalesce(p_pix_chave, ''));
  if v_chave = '' and p.pix_chave is not null then v_chave := p.pix_chave; v_tipo := coalesce(nullif(v_tipo, ''), p.pix_tipo); end if;
  v_chave := case v_tipo
    when 'cpf' then regexp_replace(v_chave, '\D', '', 'g')
    when 'cnpj' then regexp_replace(v_chave, '\D', '', 'g')
    when 'celular' then regexp_replace(v_chave, '\D', '', 'g')
    when 'email' then lower(v_chave)
    when 'aleatoria' then lower(v_chave)
    else null end;
  if v_chave is null
     or (v_tipo = 'cpf' and length(v_chave) <> 11)
     or (v_tipo = 'cnpj' and length(v_chave) <> 14)
     or (v_tipo = 'celular' and length(v_chave) not between 10 and 13)
     or (v_tipo = 'email' and v_chave !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')
     or (v_tipo = 'aleatoria' and v_chave !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$') then
    raise exception 'pix_invalido';
  end if;

  v_min := coalesce(public.parc_cfg_num('indica_saque_minimo'), 50);
  select coalesce(sum(comissao), 0) into v_total from public.parc_cobrancas
   where code = p.code and tipo in ('indica', 'estorno') and status = 'confirmada' and saque_id is null;
  if v_total < v_min then raise exception 'abaixo_do_minimo'; end if;

  insert into public.parc_saques (code, user_id, valor, pix_tipo, pix_chave, pix_mascarado)
  values (p.code, u, v_total, v_tipo, v_chave, public.parc_pix_mascarado(v_chave)) returning id into v_id;
  with r as (update public.parc_cobrancas set saque_id = v_id
              where code = p.code and tipo in ('indica', 'estorno') and status = 'confirmada' and saque_id is null returning comissao)
  select coalesce(sum(comissao), 0) into v_total from r;
  if v_total < v_min then raise exception 'abaixo_do_minimo'; end if;
  update public.parc_saques set valor = v_total where id = v_id;
  update public.parceiros set pix_chave = v_chave, pix_tipo = v_tipo, atualizado_em = now() where id = p.id;
  insert into public.parc_saques_historico (saque_id, de, para, por, detalhe) values (v_id, null, 'solicitado', u, 'pedido pelo app');
  return public.indica_painel();
end $$;

create or replace function public.indica_kit() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is null or not public.indica_ligado() or not exists (select 1 from public.parceiros where user_id = auth.uid() and tipo = 'indica') then null
    else coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'tipo', m.tipo, 'titulo', m.titulo, 'texto', m.texto, 'arquivo', m.arquivo_url)
                    order by m.tipo, m.ordem, m.id) from public.parc_materiais m where m.ativo), '[]'::jsonb) end
$$;

revoke all on function public.indica_participar(text), public.indica_painel(), public.indica_pedir_saque(text, text), public.indica_kit() from public, anon;
grant execute on function public.indica_participar(text), public.indica_painel(), public.indica_pedir_saque(text, text), public.indica_kit() to authenticated;

-- ------------------------------------------------------------------ 5) the CRM
-- withdrawals: approve, refuse or pay. Only the payer account(s) in indica_pagadores.
create or replace function public.indica_saque_admin(p_saque bigint, p_acao text, p_transacao text default null,
  p_comprovante text default null, p_motivo text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); s public.parc_saques%rowtype; v_valor numeric; v_pag bigint; v_teste boolean;
begin
  if not public.indica_eh_pagador() then raise exception 'sem_permissao'; end if;
  select * into s from public.parc_saques where id = p_saque for update;
  if not found then raise exception 'saque_inexistente'; end if;
  -- a withdrawal made only of fictitious (TESTE-) commissions is a homologation record, never a real payment
  v_teste := not exists (select 1 from public.parc_cobrancas c where c.saque_id = s.id and c.purchase_id not like 'TESTE-%');
  if p_acao = 'aprovar' then
    if s.status <> 'solicitado' then raise exception 'estado_invalido'; end if;
    update public.parc_saques set status = 'aprovado', aprovado_em = now(), aprovado_por = u where id = s.id;
  elsif p_acao = 'recusar' then
    if s.status not in ('solicitado', 'aprovado') then raise exception 'estado_invalido'; end if;
    if coalesce(btrim(p_motivo), '') = '' then raise exception 'motivo_obrigatorio'; end if;
    update public.parc_cobrancas set saque_id = null where saque_id = s.id and status = 'confirmada';
    update public.parc_saques set status = 'recusado', motivo = p_motivo where id = s.id;
  elsif p_acao = 'pagar' then
    if s.status not in ('solicitado', 'aprovado') then raise exception 'estado_invalido'; end if;
    if coalesce(btrim(p_transacao), '') = '' then raise exception 'transacao_obrigatoria'; end if;
    -- only what is still valid is paid (a refund before the payment leaves the withdrawal)
    select coalesce(sum(comissao), 0) into v_valor from public.parc_cobrancas where saque_id = s.id and status = 'confirmada';
    if v_valor <= 0 then raise exception 'nada_a_pagar'; end if;
    insert into public.parc_pagamentos (code, valor, pago_em, status, pix_mascarado, referencia, transacao, obs, por)
    values (s.code, v_valor, now(), 'pago', s.pix_mascarado,
            case when v_teste then 'HOMOLOGAÇÃO (fictício, sem Pix real) · VANT Indica · saque #' else 'VANT Indica · saque #' end || s.id,
            btrim(p_transacao), case when v_teste then 'HOMOLOGAÇÃO: ' || coalesce(p_comprovante, '') else p_comprovante end, u)
    returning id into v_pag;
    update public.parc_cobrancas set status = 'paga', pagamento_id = v_pag where saque_id = s.id and status = 'confirmada';
    update public.parc_saques set status = 'pago', pago_em = now(), pago_por = u, transacao = btrim(p_transacao),
           comprovante_url = p_comprovante, pagamento_id = v_pag, valor = v_valor, revisar = false where id = s.id;
  else
    raise exception 'acao_invalida';
  end if;
  insert into public.parc_saques_historico (saque_id, de, para, por, detalhe)
  values (s.id, s.status, case p_acao when 'aprovar' then 'aprovado' when 'recusar' then 'recusado' else 'pago' end, u,
          coalesce(p_motivo, case when p_acao = 'pagar' then 'Pix ' || btrim(p_transacao) end));
  insert into public.parc_admin_log (por, acao, alvo, detalhe)
  values (u, 'saque_' || p_acao, 'saque:' || s.id, jsonb_build_object('code', s.code, 'valor', coalesce(v_valor, s.valor), 'transacao', p_transacao));
  return jsonb_build_object('ok', true, 'id', s.id);
end $$;

create or replace function public.crm_indica_saques() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_pagador boolean := public.indica_eh_pagador();
begin
  if not (public.is_orbis_crm() or v_pagador) then raise exception 'sem acesso'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
      'id', s.id, 'code', s.code, 'vant_id', 'VANT-' || s.code, 'nome', p.nome, 'valor', s.valor, 'status', s.status,
      'pix_tipo', s.pix_tipo, 'pix', case when v_pagador then s.pix_chave else s.pix_mascarado end,
      'pedido_em', s.solicitado_em, 'pago_em', s.pago_em, 'transacao', s.transacao, 'comprovante', s.comprovante_url,
      'motivo', s.motivo, 'revisar', s.revisar,
      'homologacao', not exists (select 1 from public.parc_cobrancas c where c.saque_id = s.id and c.purchase_id not like 'TESTE-%'),
      'valido', (select coalesce(sum(c.comissao), 0) from public.parc_cobrancas c where c.saque_id = s.id and c.status in ('confirmada', 'paga')),
      'atrasado', s.status in ('solicitado', 'aprovado')
                  and (select count(*) from generate_series((s.solicitado_em at time zone 'America/Sao_Paulo')::date + 1,
                                                            (now() at time zone 'America/Sao_Paulo')::date, interval '1 day') d
                        where extract(isodow from d) < 6) > coalesce(public.parc_cfg_num('indica_prazo_pagamento_dias_uteis'), 3),
      'historico', (select coalesce(jsonb_agg(jsonb_build_object('de', h.de, 'para', h.para, 'em', h.em, 'detalhe', h.detalhe) order by h.em), '[]'::jsonb)
                      from public.parc_saques_historico h where h.saque_id = s.id))
      order by (s.status in ('solicitado', 'aprovado')) desc, s.solicitado_em desc)
    from public.parc_saques s join public.parceiros p on p.code = s.code), '[]'::jsonb);
end $$;

-- the program dashboard: one period, one partner type (todos | indica | influenciador | afiliado | especial)
create or replace function public.crm_indica_resumo(p_de date, p_ate date, p_tipo text default 'todos') returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_ini timestamptz; v_fim timestamptz; t text := coalesce(nullif(p_tipo, ''), 'todos');
begin
  if not (public.is_orbis_crm() or public.indica_eh_pagador()) then raise exception 'sem acesso'; end if;
  v_ini := p_de::timestamp at time zone 'America/Sao_Paulo';
  v_fim := (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo';
  return (
    with pp as (select * from public.parceiros p
                 where t = 'todos' or (t = 'especial' and p.contrato_especial) or (t <> 'especial' and p.tipo = t)),
    cob as (select c.* from public.parc_cobrancas c join pp on pp.code = c.code
             where c.tipo in ('nova', 'indica') and c.ocorreu_em >= v_ini and c.ocorreu_em < v_fim and coalesce(c.origem, '') <> 'homologacao'),
    por as (
      select pp.code, pp.nome, pp.tipo, pp.contrato_especial,
             (select count(*) from public.parc_cliques k where k.code = upper(pp.code) and k.criado_em >= v_ini and k.criado_em < v_fim) as cliques,
             (select count(*) from public.parc_indicacoes i where i.code = upper(pp.code) and i.user_id is not null and i.conta_em >= v_ini and i.conta_em < v_fim) as cadastros,
             (select count(*) from public.parc_indicacoes i where i.code = upper(pp.code) and i.teste_em >= v_ini and i.teste_em < v_fim) as testes,
             (select count(*) from cob where cob.code = pp.code and cob.cancelada_em is null and cob.status <> 'em_analise') as assinaturas,
             (select coalesce(sum(cob.bruto), 0) from cob where cob.code = pp.code and cob.cancelada_em is null) as receita,
             (select coalesce(sum(cob.comissao), 0) from cob where cob.code = pp.code and cob.cancelada_em is null) as comissao
        from pp)
    select jsonb_build_object(
      'de', p_de, 'ate', p_ate, 'tipo', t,
      'aberto', coalesce((public.parc_cfg('indica_aberto'))::boolean, false), 'ligado', public.indica_ligado(),
      'novos_afiliados', (select count(*) from pp where pp.tipo = 'indica' and pp.entrou_em >= v_ini and pp.entrou_em < v_fim),
      'afiliados_com_venda', (select count(*) from por where por.assinaturas > 0),
      'cadastros', (select coalesce(sum(cadastros), 0) from por),
      'testes', (select coalesce(sum(testes), 0) from por),
      'assinaturas', (select coalesce(sum(assinaturas), 0) from por),
      'conversao', (select case when sum(cadastros) > 0 then round(100.0 * sum(assinaturas) / sum(cadastros), 1) end from por),
      'receita', (select coalesce(round(sum(receita), 2), 0) from por),
      'comissoes', (select jsonb_build_object(
          'pendentes', coalesce(round(sum(c.comissao) filter (where c.status = 'pendente'), 2), 0),
          'disponiveis', coalesce(round(sum(c.comissao) filter (where c.status = 'confirmada' and c.saque_id is null), 2), 0),
          'em_processamento', coalesce(round(sum(c.comissao) filter (where c.status = 'confirmada' and c.saque_id is not null), 2), 0),
          'pagas', coalesce(round(sum(c.comissao) filter (where c.status = 'paga'), 2), 0),
          'em_analise', count(*) filter (where c.status = 'em_analise'))
        from public.parc_cobrancas c join pp on pp.code = c.code where c.tipo in ('indica', 'estorno') and coalesce(c.origem, '') <> 'homologacao'),
      -- fictitious data kept apart from the real indicators
      'homologacao', (select jsonb_build_object('comissoes', count(*), 'valor', coalesce(round(sum(c.comissao), 2), 0))
        from public.parc_cobrancas c where c.origem = 'homologacao'),
      'custo_por_assinante', (select case when sum(assinaturas) > 0 then round(sum(comissao) / sum(assinaturas), 2) end from por),
      'saques', (select jsonb_build_object(
          'abertos', count(*) filter (where s.status in ('solicitado', 'aprovado')),
          'homologacao', count(*) filter (where not exists (select 1 from public.parc_cobrancas c where c.saque_id = s.id and c.purchase_id not like 'TESTE-%')),
          'valor_aberto', coalesce(round(sum(s.valor) filter (where s.status in ('solicitado', 'aprovado')), 2), 0),
          'pagos_no_periodo', count(*) filter (where s.status = 'pago' and s.pago_em >= v_ini and s.pago_em < v_fim),
          'prazo_medio_horas', round(avg(extract(epoch from s.pago_em - s.solicitado_em) / 3600) filter (where s.status = 'pago' and s.pago_em >= v_ini and s.pago_em < v_fim)::numeric, 1))
        from public.parc_saques s join pp on pp.code = s.code),
      'alertas_abertos', (select count(*) from public.parc_alertas a where a.resolvido_em is null),
      'por_parceiro', (select coalesce(jsonb_agg(jsonb_build_object(
          'code', code, 'nome', nome, 'tipo', tipo, 'contrato_especial', contrato_especial, 'cliques', cliques, 'cadastros', cadastros,
          'testes', testes, 'assinaturas', assinaturas, 'receita', round(receita, 2), 'comissao', round(comissao, 2),
          'custo_por_assinante', case when assinaturas > 0 then round(comissao / assinaturas, 2) end)
          order by assinaturas desc, cadastros desc, nome), '[]'::jsonb)
        from por where cliques + cadastros + testes + assinaturas > 0 or tipo = 'indica')));
end $$;

create or replace function public.crm_indica_alertas() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.is_orbis_crm() or public.indica_eh_pagador()) then raise exception 'sem acesso'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'code', a.code, 'nome', p.nome,
      'cliente', public.parc_nome_curto((select nickname from public.profiles where user_id = a.user_id)),
      'detalhe', a.detalhe, 'em', a.criado_em) order by a.criado_em desc)
    from public.parc_alertas a left join public.parceiros p on p.code = a.code where a.resolvido_em is null), '[]'::jsonb);
end $$;

create or replace function public.crm_indica_alerta_resolver(p_id bigint) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.indica_eh_pagador() then raise exception 'sem_permissao'; end if;
  update public.parc_alertas set resolvido_em = now() where id = p_id and resolvido_em is null;
  insert into public.parc_admin_log (por, acao, alvo) values (auth.uid(), 'alerta_resolvido', 'alerta:' || p_id);
end $$;

-- kit materials: everyone in the CRM reads; the payer account edits
create or replace function public.crm_indica_materiais() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not (public.is_orbis_crm() or public.indica_eh_pagador()) then raise exception 'sem acesso'; end if;
  return coalesce((select jsonb_agg(to_jsonb(m) order by m.tipo, m.ordem, m.id) from public.parc_materiais m), '[]'::jsonb);
end $$;

create or replace function public.crm_indica_material_salvar(p_id bigint, p_tipo text, p_titulo text, p_texto text,
  p_arquivo_url text, p_ativo boolean default true, p_ordem integer default 0) returns bigint
language plpgsql security definer set search_path to 'public' as $$
declare v_id bigint := p_id;
begin
  if not public.indica_eh_pagador() then raise exception 'sem_permissao'; end if;
  if coalesce(btrim(p_titulo), '') = '' then raise exception 'titulo_obrigatorio'; end if;
  if p_tipo = 'mensagem' and coalesce(btrim(p_texto), '') = '' then raise exception 'texto_obrigatorio'; end if;
  if p_tipo in ('story', 'whatsapp', 'video') and coalesce(p_arquivo_url, '') !~ '^https://' then raise exception 'arquivo_obrigatorio'; end if;
  if v_id is null then
    insert into public.parc_materiais (tipo, titulo, texto, arquivo_url, ativo, ordem, por)
    values (p_tipo, btrim(p_titulo), p_texto, p_arquivo_url, coalesce(p_ativo, true), coalesce(p_ordem, 0), auth.uid()) returning id into v_id;
  else
    update public.parc_materiais set tipo = p_tipo, titulo = btrim(p_titulo), texto = p_texto, arquivo_url = p_arquivo_url,
           ativo = coalesce(p_ativo, true), ordem = coalesce(p_ordem, 0), atualizado_em = now(), por = auth.uid() where id = v_id;
  end if;
  insert into public.parc_admin_log (por, acao, alvo, detalhe)
  values (auth.uid(), 'material_salvo', 'material:' || v_id, jsonb_build_object('tipo', p_tipo, 'titulo', p_titulo, 'ativo', p_ativo));
  return v_id;
end $$;

-- partner with a special contract (CRM filter only; changes no rule)
create or replace function public.crm_parceiro_especial(p_code text, p_especial boolean) returns void
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.indica_eh_pagador() then raise exception 'sem_permissao'; end if;
  update public.parceiros set contrato_especial = coalesce(p_especial, false), atualizado_em = now() where code = p_code;
  insert into public.parc_admin_log (por, acao, alvo, detalhe) values (auth.uid(), 'contrato_especial', 'parceiro:' || p_code, jsonb_build_object('especial', p_especial));
end $$;

revoke all on function public.indica_saque_admin(bigint, text, text, text, text), public.crm_indica_saques(), public.crm_indica_resumo(date, date, text),
  public.crm_indica_alertas(), public.crm_indica_alerta_resolver(bigint), public.crm_indica_materiais(),
  public.crm_indica_material_salvar(bigint, text, text, text, text, boolean, integer), public.crm_parceiro_especial(text, boolean) from public, anon;
grant execute on function public.indica_saque_admin(bigint, text, text, text, text), public.crm_indica_saques(), public.crm_indica_resumo(date, date, text),
  public.crm_indica_alertas(), public.crm_indica_alerta_resolver(bigint), public.crm_indica_materiais(),
  public.crm_indica_material_salvar(bigint, text, text, text, text, boolean, integer), public.crm_parceiro_especial(text, boolean) to authenticated;

-- ------------------------------------------------------------------ 6) privacy
-- a deleted account takes its Pix key with it (the masked copy stays in the payment history)
create or replace function public.indica_apagar_pix() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.parceiros set pix_chave = null, pix_tipo = null, status = 'bloqueado' where user_id = old.user_id;
  update public.parc_saques set pix_chave = pix_mascarado where user_id = old.user_id;
  return old;
end $$;
revoke all on function public.indica_apagar_pix() from public, anon, authenticated;
drop trigger if exists profiles_indica_apagar_pix on public.profiles;
create trigger profiles_indica_apagar_pix after delete on public.profiles for each row execute function public.indica_apagar_pix();

-- ------------------------------------------------------------------ 7) the old Afiliados tab stays the old program
-- Indica participants have their own view (crm_indica_resumo) and are paid only through the withdrawal
-- queue; the old tab lists the 46 contracts as before and never pays an Indica code by hand.
create or replace function public.crm_comissao_pagar(p_code text, p_valor numeric, p_referencia text default null, p_obs text default null, p_transacao text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r public.parc_pagamentos; v_resta numeric; v_row record; v_pix text;
begin
  if not public.is_orbis_admin() then raise exception 'apenas admin'; end if;
  if exists (select 1 from public.parceiros where code = p_code and tipo = 'indica') then          -- indica: withdrawal queue only
    raise exception 'VANT Indica é pago pela fila de saques';
  end if;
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

-- crm_afiliados exactly as in production, listing only the old program (filter marked "indica")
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
    ) as x from public.parceiros p
     where p.tipo <> 'indica') z                                                -- indica: own view
  ), '[]'::jsonb);
end $function$;

-- ------------------------------------------------------------------ 8) homologation (fictitious purchases)
-- Only the payer account, only for accounts referred by a TEST affiliate (indica_contas_teste). Nothing here writes
-- hotmart_eventos, subscriptions, the cash or any real customer: indica_compras_teste is read only by indica_sync.
create or replace function public.indica_teste_conta_ok(p_user uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles pr join public.parceiros p on upper(p.code) = upper(btrim(pr.origem_ref)) and p.tipo = 'indica'
                  where pr.user_id = p_user and p.user_id = any (public.indica_cfg_ids('indica_contas_teste')))
$$;
revoke all on function public.indica_teste_conta_ok(uuid) from public, anon, authenticated;

create or replace function public.indica_teste_contas() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if not public.indica_eh_pagador() then raise exception 'sem_permissao'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('user_id', pr.user_id, 'nome', public.parc_nome_curto(pr.nickname), 'afiliado', p.nome,
      'code', p.code, 'desde', pr.created_at, 'trial', pr.trial_start is not null,
      'compras', (select coalesce(jsonb_agg(jsonb_build_object('purchase_id', t.purchase_id, 'valor', t.valor, 'estorno', t.estorno,
                    'comissao', (select jsonb_build_object('valor', c.comissao, 'status', c.status, 'libera_em', c.libera_em, 'saque', c.saque_id)
                                   from public.parc_cobrancas c where c.purchase_id = t.purchase_id and c.tipo = 'indica'),
                    'decisao', (select d.motivo from public.indica_decisoes d where d.purchase_id = t.purchase_id)) order by t.criado_em), '[]'::jsonb)
                  from public.indica_compras_teste t where t.user_id = pr.user_id))
      order by pr.created_at desc)
    from public.profiles pr join public.parceiros p on upper(p.code) = upper(btrim(pr.origem_ref)) and p.tipo = 'indica'
   where p.user_id = any (public.indica_cfg_ids('indica_contas_teste'))), '[]'::jsonb);
end $$;

create or replace function public.indica_teste_acao(p_acao text, p_user uuid default null, p_plano text default 'essencial',
  p_tipo text default 'CREDIT_CARD', p_parcelas integer default 1, p_purchase text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_id text; v_valor numeric; v_oferta text;
begin
  if not public.indica_eh_pagador() then raise exception 'sem_permissao'; end if;
  if p_acao = 'compra' then
    if not public.indica_teste_conta_ok(p_user) then raise exception 'conta_fora_da_homologacao'; end if;
    v_valor := coalesce((public.parc_cfg('indica_precos') ->> p_plano)::numeric, 0);
    if v_valor <= 0 then raise exception 'plano_invalido'; end if;
    select k into v_oferta from jsonb_each_text(public.parc_cfg('indica_ofertas')) x(k, v) where v = p_plano limit 1;
    v_id := 'TESTE-' || upper(substr(md5(random()::text), 1, 10));
    insert into public.indica_compras_teste (purchase_id, user_id, valor, oferta, tipo_pagamento, parcelas, por)
    values (v_id, p_user, v_valor, v_oferta, coalesce(p_tipo, 'CREDIT_CARD'), greatest(coalesce(p_parcelas, 1), 1), auth.uid());
  elsif p_acao in ('reembolso', 'chargeback') then
    update public.indica_compras_teste set estorno = case p_acao when 'reembolso' then 'PURCHASE_REFUNDED' else 'PURCHASE_CHARGEBACK' end,
           estornado_em = now() where purchase_id = p_purchase and estorno is null;
    if not found then raise exception 'compra_de_teste_inexistente'; end if;
  elsif p_acao = 'liberar' then
    -- skips the waiting time of ONE fictitious purchase (the real rule never changes)
    update public.parc_cobrancas set libera_em = now() - interval '1 second'
     where purchase_id = p_purchase and purchase_id like 'TESTE-%' and tipo = 'indica' and status = 'pendente';
    if not found then raise exception 'nada_a_liberar'; end if;
  elsif p_acao <> 'sincronizar' then
    raise exception 'acao_invalida';
  end if;
  insert into public.parc_admin_log (por, acao, alvo, detalhe)
  values (auth.uid(), 'homologacao_' || p_acao, coalesce(v_id, p_purchase, p_user::text), jsonb_build_object('plano', p_plano, 'tipo', p_tipo));
  -- the same hourly job, run now (idempotent): attribution, commissions, refunds, release
  return jsonb_build_object('purchase_id', coalesce(v_id, p_purchase), 'sync', public.parc_sync());
end $$;

-- after the homologation: removes everything fictitious (purchases, commissions, withdrawals and payments of TEST
-- affiliates that only carry TESTE- commissions). Real data is never touched.
create or replace function public.indica_teste_limpar() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_saques bigint[]; v_pag bigint[]; n_c int; n_s int;
begin
  if not public.indica_eh_pagador() then raise exception 'sem_permissao'; end if;
  select coalesce(array_agg(distinct s.id), '{}'), coalesce(array_agg(distinct s.pagamento_id) filter (where s.pagamento_id is not null), '{}')
    into v_saques, v_pag
    from public.parc_saques s join public.parceiros p on p.code = s.code
   where p.user_id = any (public.indica_cfg_ids('indica_contas_teste'))
     and not exists (select 1 from public.parc_cobrancas c where c.saque_id = s.id and c.purchase_id not like 'TESTE-%');
  update public.parc_cobrancas set saque_id = null where saque_id = any (v_saques);
  delete from public.parc_cobrancas where purchase_id like 'TESTE-%';
  get diagnostics n_c = row_count;
  delete from public.parc_saques_historico where saque_id = any (v_saques);
  delete from public.parc_saques where id = any (v_saques);
  get diagnostics n_s = row_count;
  delete from public.parc_pagamentos where id = any (v_pag);
  delete from public.indica_decisoes where purchase_id like 'TESTE-%';
  delete from public.parc_alertas where chave like 'TESTE-%';
  delete from public.indica_compras_teste;
  insert into public.parc_admin_log (por, acao, detalhe) values (auth.uid(), 'homologacao_limpar', jsonb_build_object('comissoes', n_c, 'saques', n_s));
  return jsonb_build_object('comissoes', n_c, 'saques', n_s, 'pagamentos', cardinality(v_pag));
end $$;

revoke all on function public.indica_teste_contas(), public.indica_teste_acao(text, uuid, text, text, integer, text), public.indica_teste_limpar() from public, anon;
grant execute on function public.indica_teste_contas(), public.indica_teste_acao(text, uuid, text, text, integer, text), public.indica_teste_limpar() to authenticated;
