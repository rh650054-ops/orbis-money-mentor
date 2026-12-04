-- 30/11/2026: the partner program (parceiros / parc_*) as it is in production, copied from the
-- catalog (tables, views and function bodies) for the VANT Indica tests. These objects were created
-- by hand in production and are not in the migrations.

alter table public.profiles add column if not exists email text;
alter table public.profiles add column if not exists phone text;
alter table public.profiles add column if not exists whatsapp_public text;
alter table public.profiles add column if not exists created_at timestamptz not null default now();
alter table public.profiles add column if not exists trial_start date;
alter table public.profiles add column if not exists trial_end date;
alter table public.profiles add column if not exists is_trial_active boolean;
alter table public.profiles add column if not exists plan_status text;
alter table public.profiles add column if not exists is_demo boolean;
alter table public.profiles add column if not exists billing_exempt boolean;
alter table public.profiles add column if not exists origem_ref text;
alter table public.profiles add column if not exists origem_fixada_em timestamptz;
alter table public.profiles add column if not exists last_check_in_date date;

alter table public.hotmart_eventos add column if not exists afiliado_nome text;
alter table public.hotmart_eventos add column if not exists afiliado_codigo text;
alter table public.hotmart_eventos add column if not exists origem_src text;
alter table public.hotmart_eventos add column if not exists eh_renovacao boolean;

create table if not exists public.leads (id bigserial primary key, nome text, whatsapp text, email text, ref text, created_at timestamptz default now());
create table if not exists public.admin_access (id uuid default gen_random_uuid() primary key, cpf text, role text, enabled boolean default true, notes text,
  created_at timestamptz default now(), is_super_admin boolean default false, user_id uuid, papel text);
create table if not exists public.apple_assinaturas (original_transaction_id text primary key, user_id uuid, produto text, direito text, nivel text, anual boolean,
  ambiente text, status text, expira_em timestamptz, tolerancia_ate timestamptz, renova boolean, revogada_em timestamptz, assinado_em timestamptz,
  transaction_id text, conferida_em timestamptz, criado_em timestamptz default now(), atualizado_em timestamptz default now(),
  origem_ref text, parceiro_code text, parceiro_prova text, origem_fixada_em timestamptz);

create table public.parceiros (id uuid not null default gen_random_uuid() primary key, code text not null, nome text not null, tipo text not null default 'influenciador',
  token text not null default replace(gen_random_uuid()::text, '-', ''), created_at timestamptz default now(), comissao numeric not null default 5,
  recorrente boolean not null default false, slug text, status text not null default 'ativo' check (status in ('ativo', 'bloqueado')),
  nivel text not null default 'parceiro', pct_recorrente numeric not null default 10, pct_bonus_primeira numeric not null default 5,
  vp_ativos integer not null default 0, pix_chave text, pix_tipo text, user_id uuid, avatar_url text, entrou_em timestamptz,
  atualizado_em timestamptz not null default now(), whatsapp text, instagram text, cupom_hotmart_ok boolean not null default false, criado_por uuid);
create unique index parceiros_code_uidx on public.parceiros (upper(code));
create unique index parceiros_code_unico on public.parceiros (code);
create unique index parceiros_slug_unico on public.parceiros (slug);
create unique index parceiros_token_unico on public.parceiros (token);

create table public.parc_config (chave text primary key, valor jsonb not null, descricao text, atualizado_em timestamptz not null default now(), por uuid);
insert into public.parc_config (chave, valor) values ('pct_recorrente_padrao', '10'), ('pct_bonus_primeira', '5'), ('progressao_ativa', 'false'),
  ('dias_confirmacao', '0'), ('dia_pagamento', '10'), ('saldo_minimo', '20'), ('dominio', '"https://app.vantapp.com.br"'), ('lp_url', '"https://beta.vantapp.com.br/?ref="');

create table public.parc_planos (slug text primary key, nome text not null, preco_ref numeric not null, bruto_min numeric not null, bruto_max numeric not null,
  vp integer not null default 1, ativo boolean not null default true);
insert into public.parc_planos values ('mensal', 'Mensal', 29.90, 0.01, 45.00, 1, true), ('plus', 'Plus', 59.90, 45.01, 90.00, 2, true), ('pro', 'Pro', 119.90, 90.01, 999.00, 4, true);
create table public.parc_niveis (slug text primary key, nome text not null, ordem integer not null, vp_min integer not null default 0, pct_recorrente numeric not null, ativo boolean not null default true);
insert into public.parc_niveis values ('parceiro', 'Parceiro', 1, 0, 10, true), ('embaixador', 'Embaixador', 2, 10, 11, true), ('pro', 'Pro', 3, 30, 12, true), ('elite', 'Elite', 4, 100, 13, true);
create table public.parc_cliques (id bigserial primary key, code text not null, criado_em timestamptz not null default now(), ua_hash text, destino text);
create table public.parc_campanhas (id bigserial primary key, nome text not null, descricao text, inicio date not null, fim date not null, criterio text not null default 'vp_ativos',
  meta numeric not null, premio text, status text not null default 'ativa', criado_em timestamptz not null default now());
create table public.parc_conquistas (id bigserial primary key, code text not null, tipo text not null, nome text not null, desbloqueada_em timestamptz not null default now(), unique (code, tipo));
create table public.parc_indicacoes (id bigserial primary key, code text not null, chave text not null, user_id uuid, lead_id bigint, nome text, prova text,
  cadastro_em timestamptz, conta_em timestamptz, teste_em timestamptz, assinou_em timestamptz, plano text, status text not null default 'lead',
  atualizado_em timestamptz not null default now(), unique (code, chave));
create table public.parc_pagamentos (id bigserial primary key, code text not null, valor numeric not null check (valor > 0), pago_em timestamptz not null default now(),
  status text not null default 'pago' check (status in ('agendado', 'pago', 'cancelado')), pix_mascarado text, referencia text, transacao text, obs text, por uuid);
create table public.parc_cobrancas (id bigserial primary key, purchase_id text, code text not null, user_id uuid, subscription_id text, plano text,
  tipo text not null check (tipo in ('nova', 'renovacao', 'upgrade', 'downgrade', 'reembolso', 'estorno')),
  bruto numeric not null default 0, taxa numeric not null default 0, liquido numeric not null default 0, pct_aplicado numeric not null default 0,
  pct_bonus numeric not null default 0, comissao numeric not null default 0, nivel_no_momento text, vp integer not null default 0, ocorreu_em timestamptz not null,
  status text not null default 'pendente' check (status in ('pendente', 'confirmada', 'paga', 'cancelada')), confirmada_em timestamptz,
  pagamento_id bigint, cancelada_em timestamptz, motivo text, criado_em timestamptz not null default now());
create unique index parc_cobrancas_purchase_tipo on public.parc_cobrancas (purchase_id, tipo) where purchase_id is not null;
alter table public.parceiros enable row level security;
create policy parceiros_admin_all on public.parceiros for all using (public.is_orbis_admin());
alter table public.parc_cobrancas enable row level security;
alter table public.parc_pagamentos enable row level security;
alter table public.parc_indicacoes enable row level security;

create or replace function public.orbis_fone_chave(p text) returns text language sql immutable set search_path to 'pg_catalog' as $function$
  select case when length(d2) between 10 and 11 then substr(d2,1,2) || right(d2,8) end
  from (select case when length(d) >= 12 and left(d,2) = '55' then substr(d,3) else d end as d2
          from (select regexp_replace(coalesce(p,''), '\D', '', 'g') as d) a) b;
$function$;
create or replace function public.parc_cfg(p_chave text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select valor from public.parc_config where chave = p_chave $$;
create or replace function public.parc_cfg_num(p_chave text) returns numeric language sql stable security definer set search_path to 'public' as $$
  select (valor#>>'{}')::numeric from public.parc_config where chave = p_chave $$;
create or replace function public.parc_nome_curto(p_nome text) returns text language sql immutable set search_path to 'public' as $function$
  select case when p_nome is null or btrim(p_nome) = '' then 'Cliente'
    else initcap(split_part(btrim(p_nome),' ',1)) ||
         case when split_part(btrim(p_nome),' ',2) <> '' then ' ' || upper(left(split_part(btrim(p_nome),' ',2),1)) || '.' else '' end end
$function$;
create or replace function public.parc_pix_mascarado(p text) returns text language sql immutable set search_path to 'public' as $function$
  select case when p is null or length(p) < 6 then null else left(p, 3) || repeat('•', greatest(3, length(p) - 6)) || right(p, 3) end
$function$;
create or replace function public.parc_plano_por_bruto(p_bruto numeric) returns text language sql stable security definer set search_path to 'public' as $function$
  select slug from public.parc_planos where ativo and p_bruto between bruto_min and bruto_max order by bruto_min limit 1
$function$;
create or replace function public._crm_abriu_o_app(p_user uuid) returns boolean language sql stable security definer set search_path to 'public' as $function$
  select exists (select 1 from profiles p where p.user_id=p_user and p.last_check_in_date is not null)
      or exists (select 1 from daily_sales d where d.user_id=p_user)
      or exists (select 1 from challenge_sessions s where s.user_id=p_user)
$function$;
create view public._crm_compras_hotmart as
 SELECT DISTINCT ON (purchase_id) purchase_id, user_id, subscription_id, recebido_em, COALESCE(eh_renovacao, false) AS renovacao, valor AS bruto,
    COALESCE(( SELECT ((c.value ->> 'value'::text))::numeric AS "numeric"
           FROM jsonb_array_elements(((e.payload -> 'data'::text) -> 'commissions'::text)) c(value)
          WHERE ((c.value ->> 'source'::text) = 'PRODUCER'::text) LIMIT 1), valor) AS liquido
   FROM hotmart_eventos e
  WHERE ((event_type = ANY (ARRAY['PURCHASE_APPROVED'::text, 'PURCHASE_COMPLETE'::text])) AND (purchase_id IS NOT NULL))
  ORDER BY purchase_id, recebido_em;

create view public.orbis_atribuicao as
 WITH codes AS (SELECT upper(TRIM(BOTH FROM parceiros.code)) AS code FROM parceiros),
 cupom AS (
   SELECT DISTINCT ON (he.user_id) he.user_id,
          upper(TRIM(BOTH FROM COALESCE(NULLIF(he.payload -> 'data' -> 'purchase' -> 'offer' ->> 'name', ''), NULLIF(he.afiliado_codigo, ''), NULLIF(he.origem_src, '')))) AS code
     FROM hotmart_eventos he
    WHERE he.user_id IS NOT NULL AND upper(TRIM(BOTH FROM COALESCE(NULLIF(he.payload -> 'data' -> 'purchase' -> 'offer' ->> 'name', ''), NULLIF(he.afiliado_codigo, ''), NULLIF(he.origem_src, '')))) IN (SELECT codes.code FROM codes)
    ORDER BY he.user_id, he.recebido_em),
 perfil AS (SELECT p.user_id, upper(TRIM(BOTH FROM p.origem_ref)) AS code FROM profiles p WHERE upper(TRIM(BOTH FROM COALESCE(p.origem_ref, ''))) IN (SELECT codes.code FROM codes)),
 por_email AS (
   SELECT DISTINCT ON (p.user_id) p.user_id, upper(TRIM(BOTH FROM l.ref)) AS code
     FROM profiles p JOIN leads l ON lower(TRIM(BOTH FROM l.email)) = lower(TRIM(BOTH FROM p.email))
    WHERE COALESCE(p.email, '') <> '' AND upper(TRIM(BOTH FROM COALESCE(l.ref, ''))) IN (SELECT codes.code FROM codes)
    ORDER BY p.user_id, l.created_at),
 fone_lead AS (
   SELECT orbis_fone_chave(l.whatsapp) AS chave, upper(TRIM(BOTH FROM l.ref)) AS code FROM leads l
    WHERE upper(TRIM(BOTH FROM COALESCE(l.ref, ''))) IN (SELECT codes.code FROM codes) AND orbis_fone_chave(l.whatsapp) IS NOT NULL
    GROUP BY orbis_fone_chave(l.whatsapp), upper(TRIM(BOTH FROM l.ref))),
 fone_unico AS (SELECT fone_lead.chave, min(fone_lead.code) AS code FROM fone_lead GROUP BY fone_lead.chave HAVING count(DISTINCT fone_lead.code) = 1),
 por_fone AS (SELECT p.user_id, f.code FROM profiles p JOIN fone_unico f ON f.chave = orbis_fone_chave(COALESCE(NULLIF(p.phone, ''), p.whatsapp_public))),
 equipe AS (
   SELECT p.user_id FROM profiles p JOIN admin_access a ON regexp_replace(COALESCE(a.cpf, ''), '\D', '', 'g') = regexp_replace(COALESCE(p.cpf, ''), '\D', '', 'g')
    WHERE a.enabled AND regexp_replace(COALESCE(p.cpf, ''), '\D', '', 'g') <> ''),
 tudo AS (
   SELECT cupom.user_id, cupom.code, 'cupom'::text AS prova, 1 AS pri FROM cupom
   UNION ALL SELECT perfil.user_id, perfil.code, 'link', 2 FROM perfil
   UNION ALL SELECT por_email.user_id, por_email.code, 'e-mail', 3 FROM por_email
   UNION ALL SELECT por_fone.user_id, por_fone.code, 'whatsapp', 4 FROM por_fone)
 SELECT DISTINCT ON (user_id) user_id, code, prova FROM tudo
  WHERE COALESCE(code, '') <> '' AND NOT (user_id IN (SELECT equipe.user_id FROM equipe))
  ORDER BY user_id, pri;

create view public.crm_lead_pessoa as
 WITH ln AS (SELECT l.id, l.nome, l.whatsapp, l.email, l.ref, l.created_at, right(regexp_replace(COALESCE(l.whatsapp, ''), '\D', '', 'g'), 8) AS tel8 FROM leads l),
 pn AS (SELECT p.user_id, lower(p.email) AS email, right(regexp_replace(COALESCE(p.phone, ''), '\D', '', 'g'), 8) AS tel8 FROM profiles p WHERE COALESCE(p.is_demo, false) = false),
 grp AS (
   SELECT COALESCE(NULLIF(l.tel8, ''), lower(l.email)) AS chave, min(l.created_at) AS primeiro_contato, max(l.created_at) AS ultimo_contato,
          (array_agg(l.id ORDER BY l.created_at DESC))[1] AS lead_id_recente, (array_agg(NULLIF(l.ref, '') ORDER BY l.created_at))[1] AS ref,
          count(*) AS envios, max(l.tel8) AS tel8, array_agg(DISTINCT lower(l.email)) AS emails
     FROM ln l GROUP BY COALESCE(NULLIF(l.tel8, ''), lower(l.email))),
 por_tel AS (SELECT DISTINCT ON (g_1.chave) g_1.chave, p.user_id FROM grp g_1 JOIN pn p ON length(g_1.tel8) = 8 AND p.tel8 = g_1.tel8 ORDER BY g_1.chave),
 por_email AS (SELECT DISTINCT ON (g_1.chave) g_1.chave, p.user_id FROM grp g_1 JOIN pn p ON p.email = ANY (g_1.emails) ORDER BY g_1.chave)
 SELECT g.chave, g.primeiro_contato, g.ultimo_contato, g.lead_id_recente, g.ref, g.envios, g.tel8, g.emails, COALESCE(t.user_id, e.user_id) AS user_id
   FROM grp g LEFT JOIN por_tel t ON t.chave = g.chave LEFT JOIN por_email e ON e.chave = g.chave;

create or replace function public.parc_clique(p_code text, p_ua text default null) returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare v_code text := upper(trim(coalesce(p_code,''))); v_dom text;
begin
  if v_code = '' or not exists (select 1 from public.parceiros p where upper(trim(p.code)) = v_code and p.status = 'ativo') then
    return jsonb_build_object('ok', false);
  end if;
  insert into public.parc_cliques (code, ua_hash, destino) values (v_code, left(md5(coalesce(p_ua,'')), 16), '/?cupom=' || v_code);
  v_dom := coalesce(public.parc_cfg('dominio')#>>'{}', 'https://app.orbis.inf.br');
  return jsonb_build_object('ok', true, 'destino', v_dom || '/?cupom=' || v_code);
end $function$;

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

-- parc_sync exactly as in production on 30/11/2026 (the migration only adds filters to it)
create or replace function public.parc_sync() returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_ind int := 0; v_cob int := 0; v_canc int := 0; v_conf int := 0;
  v_dias int := coalesce(public.parc_cfg_num('dias_confirmacao'), 0)::int;
  v_prog boolean := coalesce((public.parc_cfg('progressao_ativa'))::boolean, false);
begin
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

  insert into public.parc_indicacoes (code, chave, lead_id, nome, prova, cadastro_em, status)
  select upper(trim(g.ref)), g.chave, g.lead_id_recente, (select l.nome from leads l where l.id = g.lead_id_recente), 'lp', g.primeiro_contato, 'lead'
  from public.crm_lead_pessoa g
  where g.user_id is null and coalesce(g.ref,'') <> ''
    and exists (select 1 from public.parceiros p where upper(trim(p.code)) = upper(trim(g.ref)))
  on conflict (code, chave) do nothing;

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

  with canc as (
    update public.parc_cobrancas x
       set status = 'cancelada', cancelada_em = now(), motivo = e.event_type
      from (select distinct purchase_id, min(event_type) as event_type from public.hotmart_eventos
             where upper(event_type) in ('PURCHASE_REFUNDED','PURCHASE_CHARGEBACK','PURCHASE_CANCELED','PURCHASE_PROTEST')
               and purchase_id is not null group by purchase_id) e
     where x.purchase_id = e.purchase_id and x.tipo in ('nova','renovacao') and x.status in ('pendente','confirmada')
    returning 1
  ) select count(*) into v_canc from canc;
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

  with conf as (
    update public.parc_cobrancas set status = 'confirmada', confirmada_em = now()
     where status = 'pendente' and ocorreu_em <= now() - make_interval(days => v_dias)
    returning 1
  ) select count(*) into v_conf from conf;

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

  insert into public.parc_conquistas (code, tipo, nome)
  select p.code, c.tipo, c.nome
  from public.parceiros p
  cross join lateral (values
    ('primeira_assinatura', 'Primeira assinatura', (select count(*) from public.parc_cobrancas x where x.code = p.code and x.tipo = 'nova' and x.status <> 'cancelada') >= 1),
    ('ativos_5',   '5 clientes ativos',   (select count(*) from public.parc_indicacoes i where i.code = upper(trim(p.code)) and i.status = 'ativo') >= 5),
    ('nivel_embaixador', 'Embaixador', p.vp_ativos >= (select vp_min from public.parc_niveis where slug = 'embaixador'))
  ) as c(tipo, nome, ok)
  where c.ok
  on conflict (code, tipo) do nothing;

  return jsonb_build_object('indicacoes', v_ind, 'cobrancas_novas', v_cob, 'canceladas', v_canc, 'confirmadas', v_conf, 'em', now());
end $function$;
