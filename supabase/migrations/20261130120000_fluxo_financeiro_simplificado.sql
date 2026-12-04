-- ============================================================================================
-- VANT simplified financial flow (Rick, 30/11/2026 14:28, approved):
--   Mercado updates the PLANNED cost of the recipes (last purchase price), the recipe updates the
--   planned cost of the products, the DEFCON (and its close) says how many were really sold, and
--   the Financial Core counts only the cost of the goods sold. Resumo and Relatórios read the same
--   function (financeiro_periodo_de).
--
-- Released accounts only (financeiro_core_contas). For every other account nothing changes: same
-- triggers, same old Fechamento, same daily_sales.cost. The gate is empty since the 30/11 rollback,
-- so applying this changes nothing until an account is released again.
--
--  1. ingredients.ultimo_preco: the price per unit of the last purchase. The recipe's planned cost
--     uses it (the weighted average stays in cost_per_unit, for the real cost of a production).
--  2. products.custo_origem: receita | revenda | manual (where the planned cost came from).
--  3. compra_impactos + compra_impacto(): what a purchase did to each recipe (cost and margin,
--     before and after), read by the Mercado card. Read only.
--  4. The cost frozen by a sale: the finished-stock cost only when the product has a real stock
--     history (production or purchase); otherwise the planned cost. Past sales are never rewritten.
--  5. fechamento_custos + fechamento_custos_do_dia()/fechamento_custos_salvar(): the DEFCON close
--     completes ONLY the missing cost ("quantas sobraram?" on the Carga do dia, the quantities sold
--     without a Carga, or a manual cost), each row with its origin. Saving again REPLACES the row
--     of that day and product, it never adds a second one. The cost of the sales registered by
--     product is never counted again.
--  6. financeiro_periodo_base_de: the close's costs enter the CMV; a day whose cost is unknown is
--     "incompleto" (never 100% margin); a period estimated only by the purchases of merchandise of a
--     seller without automatic cost is "estimado". The E6 layer no longer estimates the missing
--     cost by the margin of other sales (unknown stays unknown).
--     Review of 30/11 15:05 (Rick, PR #420): a day is covered only when EVERY Carga item is answered
--     (or, without a Carga, the seller says those were all the products) and every completed unit has a
--     known cost; one method per day (quantities, manual cost or merchandise), never two; merchandise
--     is refused as an estimate on a day with automatic cost; a cost from the recipe forecast, without
--     production control, makes the result "estimado" (product_sales_log.custo_tipo).
--  Emptying the gate turns all of this off for the account and keeps every row it wrote.
--  7. vant_sobrar_mes (Missão Lucro): released accounts show the core result of the month; an
--     incomplete month shows no profit (null) instead of a 100% margin.
--  8. The profile trigger that released every new sign-up (20261129280000) is dropped, as the
--     30/11 rollback already did in production.
-- Not touched: ranking, prizes, X1, VANT Quick, the late-receipts rule, Open Finance, the Cora.
-- Rollback: delete from financeiro_core_contas (nothing else reads these objects).
-- ============================================================================================

drop trigger if exists profiles_financeiro_core on public.profiles;

create or replace function public.financeiro_core_liberada(p_user uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.financeiro_core_contas c where c.user_id = p_user)
$$;
revoke all on function public.financeiro_core_liberada(uuid) from public, anon, authenticated;

-- ------------------------------------------------------------------ 1-2) last price, cost origin
alter table public.ingredients add column if not exists ultimo_preco numeric;
alter table public.ingredients add column if not exists ultimo_preco_em timestamptz;
alter table public.products add column if not exists custo_origem text;

-- the planned cost of a recipe: last purchase price when there is one (released accounts)
create or replace function public.recalc_custo_produtos_do_ingrediente(p_ingredient_id uuid) returns void
language plpgsql security definer set search_path to 'public' as $function$
declare
  v_dono uuid; v_lib boolean; v_origem text := coalesce(current_setting('vant.custo_origem', true), '');
begin
  select i.user_id into v_dono from public.ingredients i where i.id = p_ingredient_id;
  if v_dono is null then return; end if;
  if auth.uid() is not null
     and auth.uid() <> v_dono
     and coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     and not public.is_orbis_admin() then
    raise exception 'ingrediente não é seu';
  end if;
  v_lib := public.financeiro_core_liberada(v_dono);
  perform set_config('vant.custo_origem', 'receita', true);
  -- só a BASE entra no custo do produto; o extra de cada sabor é somado em produto_sabores()
  -- 25/11: plus the costs without stock (labour, fees); '[]' adds 0, so old products are unchanged
  update public.products p
     set cost = case when p.recipe_mode = 'batch' and coalesce(p.batch_yield, 0) > 0
                     then round(sub.custo / p.batch_yield + public.custo_extra_por_unidade(p.custos_extras, p.batch_yield), 2)
                     else round(sub.custo, 2) end,
         updated_at = now()
    from (select r.product_id,
                 sum(r.quantity * coalesce(case when v_lib then nullif(i.ultimo_preco, 0) end, i.cost_per_unit, 0))::numeric as custo
            from public.product_recipes r
            join public.ingredients i on i.id = r.ingredient_id
           where r.variant_id is null
             and r.product_id in (select r2.product_id from public.product_recipes r2
                                   where r2.ingredient_id = p_ingredient_id)
           group by r.product_id) sub
   where p.id = sub.product_id and p.user_id = v_dono;
  perform set_config('vant.custo_origem', v_origem, true);
end $function$;

-- a cost typed by hand is "manual"; the recipe, the purchase and the close say their own origin
create or replace function public.produto_custo_origem() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v text := coalesce(current_setting('vant.custo_origem', true), '');
begin
  if new.cost is distinct from old.cost then
    new.custo_origem := case when v <> '' then v else 'manual' end;
  end if;
  return new;
end $$;
revoke all on function public.produto_custo_origem() from public, anon, authenticated;
drop trigger if exists products_custo_origem on public.products;
create trigger products_custo_origem before update of cost on public.products
  for each row execute function public.produto_custo_origem();

-- ------------------------------------------------------------------ 3) what a purchase did
create table if not exists public.compra_impactos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  compra_id uuid not null references public.compras_mercadoria(id) on delete cascade,
  ingredient_id uuid,
  product_id uuid not null,
  preco_anterior numeric,
  preco_novo numeric,
  custo_antes numeric,
  custo_depois numeric,
  preco_venda numeric,
  criado_em timestamptz not null default now()
);
create index if not exists compra_impactos_user on public.compra_impactos (user_id, criado_em desc);
alter table public.compra_impactos enable row level security;
drop policy if exists "dono le impactos" on public.compra_impactos;
create policy "dono le impactos" on public.compra_impactos for select using (user_id = auth.uid());
revoke all on public.compra_impactos from public, anon, authenticated;
grant select on public.compra_impactos to authenticated;

alter table public.compras_mercadoria add column if not exists preco_anterior numeric;

-- BEFORE (between a0_core and aplicar): the price before this purchase, and the origin of the
-- product cost that aplicar_compra_mercadoria is about to write
create or replace function public.compra_preco_anterior() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.financeiro_core_liberada(new.user_id) then return new; end if;
  create temp table if not exists _compra_antes (compra_id uuid, product_id uuid, custo numeric, primary key (compra_id, product_id)) on commit drop;
  if new.item_tipo = 'ingrediente' then
    select coalesce(nullif(i.ultimo_preco, 0), nullif(i.cost_per_unit, 0)) into new.preco_anterior
      from public.ingredients i where i.id = new.ingredient_id;
    -- the cost of each recipe BEFORE this purchase, then the new last price (aplicar_compra_mercadoria
    -- recalculates the recipes right after this trigger, already with it)
    insert into _compra_antes
    select distinct new.id, p.id, p.cost from public.products p
      join public.product_recipes r on r.product_id = p.id and r.variant_id is null
     where r.ingredient_id = new.ingredient_id and p.user_id = new.user_id
    on conflict do nothing;
    if new.total_pago > 0 then
      update public.ingredients set ultimo_preco = round(new.total_pago / new.quantidade, 10), ultimo_preco_em = now()
       where id = new.ingredient_id and user_id = new.user_id;
    end if;
  else
    select nullif(p.cost, 0) into new.preco_anterior from public.products p where p.id = new.product_id;
  end if;
  perform set_config('vant.custo_origem', case when new.item_tipo = 'produto' then 'revenda' else 'receita' end, true);
  return new;
end $$;
revoke all on function public.compra_preco_anterior() from public, anon, authenticated;
drop trigger if exists compras_mercadoria_ab_preco on public.compras_mercadoria;
create trigger compras_mercadoria_ab_preco before insert on public.compras_mercadoria
  for each row execute function public.compra_preco_anterior();

-- AFTER: the last price becomes the planned cost; the recipes follow; each product touched is logged
create or replace function public.compra_ultimo_preco() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_preco numeric := round(new.total_pago / new.quantidade, 10);
begin
  if not public.financeiro_core_liberada(new.user_id) or new.total_pago <= 0 then
    perform set_config('vant.custo_origem', '', true);
    return null;
  end if;
  if new.item_tipo = 'ingrediente' then
    insert into public.compra_impactos (user_id, compra_id, ingredient_id, product_id, preco_anterior, preco_novo, custo_antes, custo_depois, preco_venda)
    select new.user_id, new.id, new.ingredient_id, p.id, new.preco_anterior, v_preco, a.custo, p.cost, p.sale_price
      from _compra_antes a join public.products p on p.id = a.product_id where a.compra_id = new.id;
  else
    -- resale: the planned cost is the last price paid; the stock keeps its average (custo_estoque)
    perform set_config('vant.custo_origem', 'revenda', true);
    update public.products set cost = round(v_preco, 2), updated_at = now() where id = new.product_id;
    insert into public.compra_impactos (user_id, compra_id, product_id, preco_anterior, preco_novo, custo_antes, custo_depois, preco_venda)
    select new.user_id, new.id, p.id, new.preco_anterior, round(v_preco, 2), new.preco_anterior, p.cost, p.sale_price
      from public.products p where p.id = new.product_id;
  end if;
  perform set_config('vant.custo_origem', '', true);
  return null;
end $$;
revoke all on function public.compra_ultimo_preco() from public, anon, authenticated;
drop trigger if exists compras_mercadoria_zy_ultimo_preco on public.compras_mercadoria;
create trigger compras_mercadoria_zy_ultimo_preco after insert on public.compras_mercadoria
  for each row execute function public.compra_ultimo_preco();

-- the Mercado card: the purchases of this seller since p_desde that changed a recipe or a product
create or replace function public.compra_impacto(p_desde timestamptz) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare u uuid := auth.uid();
begin
  if u is null or not public.financeiro_core_liberada(u) then return null; end if;
  return coalesce((
    select jsonb_agg(x order by x ->> 'item') from (
      select jsonb_build_object(
        'item', coalesce(i.name, p1.name),
        'unidade', coalesce(i.unit, 'un'),
        'pacote', coalesce(nullif(i.pacote_qtd, 0), 1),
        'preco_anterior', min(ci.preco_anterior),
        'preco_novo', max(ci.preco_novo),
        'variacao', case when min(ci.preco_anterior) > 0
                         then round(100 * (max(ci.preco_novo) - min(ci.preco_anterior)) / min(ci.preco_anterior), 1) end,
        'produtos', jsonb_agg(jsonb_build_object(
            'nome', p.name, 'custo_antes', round(ci.custo_antes, 2), 'custo_depois', round(ci.custo_depois, 2),
            'preco_venda', ci.preco_venda,
            'margem_antes', case when ci.preco_venda > 0 and ci.custo_antes is not null then round(100 * (ci.preco_venda - ci.custo_antes) / ci.preco_venda, 1) end,
            'margem_depois', case when ci.preco_venda > 0 then round(100 * (ci.preco_venda - ci.custo_depois) / ci.preco_venda, 1) end)
          order by p.name)) as x
        from public.compra_impactos ci
        join public.products p on p.id = ci.product_id
        left join public.ingredients i on i.id = ci.ingredient_id
        left join public.products p1 on p1.id = ci.product_id and ci.ingredient_id is null
       where ci.user_id = u and ci.criado_em >= p_desde
         and ci.preco_anterior is not null and ci.preco_novo is distinct from ci.preco_anterior
       group by coalesce(ci.ingredient_id, ci.product_id), i.name, p1.name, i.unit, i.pacote_qtd) s), '[]'::jsonb);
end $$;
revoke all on function public.compra_impacto(timestamptz) from public, anon;
grant execute on function public.compra_impacto(timestamptz) to authenticated;

-- ------------------------------------------------------------------ 4) the cost a sale freezes
-- the cost that applies to a product NOW and where it comes from:
--   estoque  the finished stock's cost, when the product has a real stock history (production or purchase)
--   receita  the planned cost of the recipe, without production control: an ESTIMATE
--   revenda  the price paid for a ready product
--   manual   the cost the seller typed
create or replace function public.custo_aplicavel(p_produto uuid) returns numeric
language sql stable security definer set search_path to 'public' as $$
  select case when coalesce(p.controla_estoque, true) and coalesce(p.custo_estoque, 0) > 0
                   and coalesce(p.custo_estoque_origem, 'inicial_estimado') <> 'inicial_estimado'
              then p.custo_estoque else p.cost end
    from public.products p where p.id = p_produto
$$;
create or replace function public.custo_aplicavel_tipo(p_produto uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select case when coalesce(p.controla_estoque, true) and coalesce(p.custo_estoque, 0) > 0
                   and coalesce(p.custo_estoque_origem, 'inicial_estimado') <> 'inicial_estimado' then 'estoque'
              when p.custo_origem in ('receita', 'revenda', 'manual') then p.custo_origem
              when exists (select 1 from public.product_recipes r where r.product_id = p.id) then 'receita'
              else 'manual' end
    from public.products p where p.id = p_produto
$$;
revoke all on function public.custo_aplicavel(uuid), public.custo_aplicavel_tipo(uuid) from public, anon, authenticated;

alter table public.product_sales_log add column if not exists custo_tipo text;

create or replace function public.custo_da_venda_pelo_estoque() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v numeric;
begin
  if not public.financeiro_core_liberada(new.user_id) then return new; end if;
  v := public.custo_aplicavel(new.product_id);
  if coalesce(v, 0) > 0 then new.unit_cost := v; end if;
  new.custo_tipo := public.custo_aplicavel_tipo(new.product_id);
  return new;
end $$;
revoke all on function public.custo_da_venda_pelo_estoque() from public, anon, authenticated;

-- ------------------------------------------------------------------ 5) the DEFCON close
-- One way to complete the missing cost per day, never two at once (no overlap):
--   cmv_produto       quantities: "Quantas sobraram?" (Carga do dia) or "Quantas vendeu?" (+ 'cobertura')
--   custo_manual      the cost of what was sold without a known cost
--   gasto_mercadoria  the merchandise bought, as an estimate
-- Choosing one method removes the rows of the other two for that day (the seller's explicit choice,
-- on the same screen); the cost the sales registered by product is never touched.
create table if not exists public.fechamento_custos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  dia date not null,
  tipo text not null check (tipo in ('cmv_produto', 'custo_manual', 'gasto_mercadoria', 'cobertura')),
  product_id uuid,
  chave text not null,                -- product id, or '-' for the day's lines
  levou numeric,                      -- Carga do dia, when there is one
  sobraram numeric,
  perdas numeric not null default 0,  -- lost or given away: not sold, not in the CMV
  vendidas numeric,                   -- sold in all (with and without product at the sale)
  vendidas_com_produto numeric,       -- already in the CMV by the sale itself
  quantidade numeric not null default 0, -- the complement: vendidas - vendidas_com_produto
  unit_cost numeric,                  -- frozen when first saved
  custo_tipo text,                    -- estoque | receita | revenda | manual, frozen with the cost
  valor numeric not null default 0,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (user_id, dia, tipo, chave)
);
alter table public.fechamento_custos enable row level security;
drop policy if exists "dono le fechamento" on public.fechamento_custos;
create policy "dono le fechamento" on public.fechamento_custos for select using (user_id = auth.uid());
revoke all on public.fechamento_custos from public, anon, authenticated;
grant select on public.fechamento_custos to authenticated;

-- the day's sales by DEFCON day (session date, else the Brasília date), as the core counts them
create or replace function public.fechamento_vendas_do_dia(p_user uuid, p_dia date)
returns table (sale_id uuid, amount numeric, product_id uuid)
language sql stable security definer set search_path to 'public' as $$
  select s.id, s.amount, s.product_id
    from public.defcon_sales s
   where s.user_id = p_user and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
     and s.created_at >= (p_dia - 1)::timestamp at time zone 'America/Sao_Paulo'
     and s.created_at <  (p_dia + 2)::timestamp at time zone 'America/Sao_Paulo'
     and coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                  (s.created_at at time zone 'America/Sao_Paulo')::date) = p_dia
$$;
revoke all on function public.fechamento_vendas_do_dia(uuid, date) from public, anon, authenticated;

-- how one day stands: what was sold without a known cost, and whether the close covers it.
-- Covered = every Carga item answered (or, without a Carga, the seller said those were all the
-- products), at least one unit completed, every completed unit with a known cost; or a manual
-- cost; or (estimate) the merchandise bought. A product sold by product with no cost is only
-- covered by a manual cost.
create or replace function public.fechamento_cobertura_dia(p_user uuid, p_dia date)
returns table (sem_valor numeric, sem_prod numeric, coberto boolean, estimado boolean, metodo text, gasto numeric,
               receita boolean, cmv_fechamento numeric, manual numeric)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_n_carga int; v_n_conf int; v_q numeric; v_desc boolean; v_rec boolean; v_todos boolean;
begin
  select coalesce(sum(v.amount) filter (where v.product_id is null), 0),
         coalesce(sum(v.amount) filter (where v.product_id is not null and not exists (
           select 1 from public.product_sales_log l where l.defcon_sale_id = v.sale_id and coalesce(l.unit_cost, 0) > 0)), 0),
         coalesce(bool_or(exists (select 1 from public.product_sales_log l where l.defcon_sale_id = v.sale_id and l.custo_tipo = 'receita')), false)
    into sem_valor, sem_prod, receita
    from public.fechamento_vendas_do_dia(p_user, p_dia) v;
  select count(*) into v_n_carga from public.defcon_daily_loadout d
   where d.user_id = p_user and d.date = p_dia and coalesce(d.qty_initial, 0) > 0;
  select count(*) filter (where f.levou is not null), coalesce(sum(f.quantidade), 0),
         coalesce(bool_or(f.quantidade > 0 and coalesce(f.unit_cost, 0) <= 0), false),
         coalesce(bool_or(f.quantidade > 0 and f.custo_tipo = 'receita'), false),
         coalesce(round(sum(f.valor), 2), 0)
    into v_n_conf, v_q, v_desc, v_rec, cmv_fechamento
    from public.fechamento_custos f where f.user_id = p_user and f.dia = p_dia and f.tipo = 'cmv_produto';
  v_todos := exists (select 1 from public.fechamento_custos f where f.user_id = p_user and f.dia = p_dia and f.tipo = 'cobertura');
  select f.valor into manual from public.fechamento_custos f where f.user_id = p_user and f.dia = p_dia and f.tipo = 'custo_manual';
  select f.valor into gasto from public.fechamento_custos f where f.user_id = p_user and f.dia = p_dia and f.tipo = 'gasto_mercadoria';
  metodo := case when manual is not null then 'custo_manual' when gasto is not null then 'gasto_mercadoria'
                 when v_q > 0 or v_n_conf > 0 or v_todos then 'quantidade' end;
  receita := receita or v_rec;
  estimado := false;
  if sem_valor = 0 and sem_prod = 0 then
    coberto := true;
  elsif manual is not null then
    coberto := true;
  elsif sem_prod = 0 and v_q > 0 and not v_desc
        and ((v_n_carga > 0 and v_n_conf >= v_n_carga) or (v_n_carga = 0 and v_todos)) then
    coberto := true;
  elsif gasto is not null then
    coberto := true; estimado := true;
  else
    coberto := false;
  end if;
  return next;
end $$;
revoke all on function public.fechamento_cobertura_dia(uuid, date) from public, anon, authenticated;

create or replace function public.fechamento_custos_estado(p_user uuid, p_dia date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_itens jsonb; v_sem_qtd int; v_sem_valor numeric; v_cmv numeric; c record;
begin
  select count(*) filter (where v.product_id is null), coalesce(round(sum(v.amount) filter (where v.product_id is null), 2), 0)
    into v_sem_qtd, v_sem_valor from public.fechamento_vendas_do_dia(p_user, p_dia) v;
  select coalesce(round(sum(l.unit_cost * l.quantity), 2), 0) into v_cmv
    from public.product_sales_log l where l.defcon_sale_id in (select sale_id from public.fechamento_vendas_do_dia(p_user, p_dia))
     and coalesce(l.unit_cost, 0) > 0;
  select * into c from public.fechamento_cobertura_dia(p_user, p_dia);
  -- one line per product of the Carga do dia, plus the products already confirmed without a Carga
  with com as (
    select l.product_id, sum(l.quantity) as q from public.product_sales_log l
     where l.defcon_sale_id in (select sale_id from public.fechamento_vendas_do_dia(p_user, p_dia)) group by 1),
  carga as (select d.product_id, d.product_name, d.qty_initial from public.defcon_daily_loadout d
             where d.user_id = p_user and d.date = p_dia and coalesce(d.qty_initial, 0) > 0),
  conf as (select * from public.fechamento_custos f where f.user_id = p_user and f.dia = p_dia and f.tipo = 'cmv_produto'),
  -- without a Carga, every active product can be answered ("quantas vendeu?")
  ids as (select product_id from carga union select product_id from conf
          union select p.id from public.products p where p.user_id = p_user and coalesce(p.is_active, true) and not exists (select 1 from carga))
  select coalesce(jsonb_agg(jsonb_build_object(
           'product_id', ids.product_id, 'nome', coalesce(c2.product_name, p.name),
           'levou', c2.qty_initial, 'vendidas_com_produto', coalesce(com.q, 0),
           'custo_unitario', coalesce(conf.unit_cost, public.custo_aplicavel(ids.product_id)),
           'origem_custo', coalesce(conf.custo_tipo, public.custo_aplicavel_tipo(ids.product_id)),
           'confirmado', case when conf.id is not null then jsonb_build_object('sobraram', conf.sobraram, 'perdas', conf.perdas,
                              'vendidas', conf.vendidas, 'complemento', conf.quantidade, 'valor', conf.valor) end)
           order by coalesce(c2.product_name, p.name)), '[]'::jsonb)
    into v_itens
    from ids left join carga c2 on c2.product_id = ids.product_id left join com on com.product_id = ids.product_id
    left join conf on conf.product_id = ids.product_id join public.products p on p.id = ids.product_id;
  return jsonb_build_object(
    'dia', p_dia,
    'cmv_vendas', v_cmv,
    'cmv_fechamento', c.cmv_fechamento,
    'vendas_sem_produto', jsonb_build_object('n', v_sem_qtd, 'valor', v_sem_valor),
    'vendas_produto_sem_custo', round(c.sem_prod, 2),
    -- everything sold today has a cost: nothing to ask
    'precisa_perguntar', (c.sem_valor > 0 or c.sem_prod > 0),
    'tem_carga', exists (select 1 from public.defcon_daily_loadout d where d.user_id = p_user and d.date = p_dia and coalesce(d.qty_initial, 0) > 0),
    'itens', v_itens,
    'metodo', c.metodo,
    'todos_informados', exists (select 1 from public.fechamento_custos f where f.user_id = p_user and f.dia = p_dia and f.tipo = 'cobertura'),
    'custo_manual', c.manual,
    'gasto_mercadoria', c.gasto,
    'coberto', c.coberto,
    'selo', case when not c.coberto then 'incompleto' when c.estimado or c.receita then 'estimado' else 'calculado' end,
    'total', round(v_cmv + c.cmv_fechamento + coalesce(c.manual, 0) + coalesce(c.gasto, 0), 2));
end $$;
revoke all on function public.fechamento_custos_estado(uuid, date) from public, anon, authenticated;

create or replace function public.fechamento_custos_do_dia(p_dia date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare u uuid := auth.uid();
begin
  if u is null or not public.financeiro_core_liberada(u) then return null; end if;
  return public.fechamento_custos_estado(u, p_dia);
end $$;
revoke all on function public.fechamento_custos_do_dia(date) from public, anon;
grant execute on function public.fechamento_custos_do_dia(date) to authenticated;

-- p_metodo: 'quantidade' | 'custo_manual' | 'gasto_mercadoria' (one per day; the others of that day are removed).
-- p_itens: [{product_id, sobraram, perdas}] for a Carga item, or [{product_id, vendidas}] without one.
-- p_todos: without a Carga, "esses foram todos os produtos que vendi hoje".
-- p_valor: the manual cost or the merchandise bought (0 removes it).
drop function if exists public.fechamento_custos_salvar(date, jsonb, numeric, numeric);
create or replace function public.fechamento_custos_salvar(p_dia date, p_metodo text, p_itens jsonb default '[]'::jsonb,
  p_todos boolean default false, p_valor numeric default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); it jsonb; v_prod uuid; v_levou numeric; v_sobr numeric; v_perd numeric; v_vend numeric;
        v_com numeric; v_q numeric; v_unit numeric; v_tipo text;
begin
  if u is null then raise exception 'sem_login'; end if;
  if not public.financeiro_core_liberada(u) then return null; end if;
  if p_dia is null or p_dia > (now() at time zone 'America/Sao_Paulo')::date + 1 then raise exception 'dia_invalido'; end if;
  if p_metodo not in ('quantidade', 'custo_manual', 'gasto_mercadoria') then raise exception 'metodo_invalido'; end if;
  -- the merchandise bought is an estimate only for a day with no automatic cost (it would count the
  -- same goods the sales by product already costed)
  if p_metodo = 'gasto_mercadoria' and coalesce(p_valor, 0) > 0 and exists (
       select 1 from public.product_sales_log l
        where l.defcon_sale_id in (select sale_id from public.fechamento_vendas_do_dia(u, p_dia)) and coalesce(l.unit_cost, 0) > 0) then
    raise exception 'gasto_com_custo_automatico';
  end if;
  -- one method per day: the other two are removed (never added on top)
  delete from public.fechamento_custos f where f.user_id = u and f.dia = p_dia
     and case p_metodo when 'quantidade' then f.tipo in ('custo_manual', 'gasto_mercadoria')
                       when 'custo_manual' then f.tipo in ('cmv_produto', 'cobertura', 'gasto_mercadoria')
                       else f.tipo in ('cmv_produto', 'cobertura', 'custo_manual') end;
  if p_metodo = 'quantidade' then
    for it in select * from jsonb_array_elements(coalesce(p_itens, '[]'::jsonb)) loop
      v_prod := (it ->> 'product_id')::uuid;
      if not exists (select 1 from public.products p where p.id = v_prod and p.user_id = u) then raise exception 'produto_invalido'; end if;
      select d.qty_initial into v_levou from public.defcon_daily_loadout d
       where d.user_id = u and d.date = p_dia and d.product_id = v_prod and coalesce(d.qty_initial, 0) > 0;
      v_perd := greatest(coalesce((it ->> 'perdas')::numeric, 0), 0);
      if v_levou is not null then
        v_sobr := greatest(coalesce((it ->> 'sobraram')::numeric, 0), 0);
        if v_sobr + v_perd > v_levou then raise exception 'sobrou_mais_que_levou'; end if;
        v_vend := v_levou - v_sobr - v_perd;
      else
        v_sobr := null;
        v_vend := greatest(coalesce((it ->> 'vendidas')::numeric, 0), 0);
      end if;
      select coalesce(sum(l.quantity), 0) into v_com from public.product_sales_log l
       where l.product_id = v_prod and l.defcon_sale_id in (select sale_id from public.fechamento_vendas_do_dia(u, p_dia));
      v_q := greatest(v_vend - v_com, 0);   -- never the units the sales already costed
      -- the unit cost and its origin are frozen the first time; saving again keeps them
      select f.unit_cost, f.custo_tipo into v_unit, v_tipo from public.fechamento_custos f
       where f.user_id = u and f.dia = p_dia and f.tipo = 'cmv_produto' and f.chave = v_prod::text;
      if not found then
        v_unit := coalesce(public.custo_aplicavel(v_prod), 0);
        v_tipo := public.custo_aplicavel_tipo(v_prod);
      end if;
      insert into public.fechamento_custos (user_id, dia, tipo, product_id, chave, levou, sobraram, perdas, vendidas,
                                            vendidas_com_produto, quantidade, unit_cost, custo_tipo, valor)
      values (u, p_dia, 'cmv_produto', v_prod, v_prod::text, v_levou, v_sobr, v_perd, v_vend, v_com, v_q, v_unit, v_tipo, round(v_q * v_unit, 2))
      on conflict (user_id, dia, tipo, chave) do update
         set levou = excluded.levou, sobraram = excluded.sobraram, perdas = excluded.perdas, vendidas = excluded.vendidas,
             vendidas_com_produto = excluded.vendidas_com_produto, quantidade = excluded.quantidade,
             valor = round(excluded.quantidade * public.fechamento_custos.unit_cost, 2), atualizado_em = now();
    end loop;
    if coalesce(p_todos, false) then
      insert into public.fechamento_custos (user_id, dia, tipo, chave) values (u, p_dia, 'cobertura', '-')
      on conflict (user_id, dia, tipo, chave) do update set atualizado_em = now();
    else
      delete from public.fechamento_custos f where f.user_id = u and f.dia = p_dia and f.tipo = 'cobertura';
    end if;
  else
    if coalesce(p_valor, 0) <= 0 then
      delete from public.fechamento_custos f where f.user_id = u and f.dia = p_dia and f.tipo = p_metodo;
    else
      insert into public.fechamento_custos (user_id, dia, tipo, chave, valor) values (u, p_dia, p_metodo, '-', round(p_valor, 2))
      on conflict (user_id, dia, tipo, chave) do update set valor = excluded.valor, atualizado_em = now();
    end if;
  end if;
  return public.fechamento_custos_estado(u, p_dia);
end $$;
revoke all on function public.fechamento_custos_salvar(date, text, jsonb, boolean, numeric) from public, anon;
grant execute on function public.fechamento_custos_salvar(date, text, jsonb, boolean, numeric) to authenticated;

-- ------------------------------------------------------------------ 6) the period result
alter function public.financeiro_periodo_base_de(uuid, date, date) rename to financeiro_periodo_base_e5_de;
revoke all on function public.financeiro_periodo_base_e5_de(uuid, date, date) from public, anon, authenticated;

-- Each day of the period through fechamento_cobertura_dia: a day sold without a known cost is
-- "incompleto"; a day whose cost is a recipe forecast (no production control) or the merchandise
-- bought is "estimado". The merchandise typed in the old expenses ("Mercadoria") is an estimate only
-- for a seller with no automatic cost in the period, and never on a day the close already has one.
create or replace function public.financeiro_periodo_base_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  f jsonb := public.financeiro_periodo_base_e5_de(p_user, p_de, p_ate);
  v_fat numeric := (f ->> 'faturamento')::numeric;
  v_cmv_vendas numeric := (f ->> 'cmv')::numeric;
  r record; v_status text; v_cmv numeric; v_sem numeric; v_estim numeric := 0; v_lb numeric; v_lo numeric; v_desc_valor numeric := 0;
begin
  with dias as (
    select d::date as dia from generate_series(p_de, p_ate, interval '1 day') d),
  c as (select dias.dia, x.* from dias cross join lateral public.fechamento_cobertura_dia(p_user, dias.dia) x),
  pe as (select pe.date as dia, sum(pe.amount) as gasto from public.personal_expenses pe
          where pe.user_id = p_user and pe.date between p_de and p_ate and coalesce(pe.amount, 0) > 0
            and lower(coalesce(pe.category, '')) like '%mercadoria%' group by 1)
  select coalesce(sum(c.cmv_fechamento), 0) as prod,
         coalesce(sum(c.manual), 0) as manual,
         coalesce(sum(c.gasto) filter (where c.estimado), 0) as gasto_dias,
         coalesce(sum(c.sem_valor + c.sem_prod) filter (where not c.coberto), 0) as descoberto,
         coalesce(sum(c.sem_valor) filter (where not c.coberto), 0) as descoberto_sem_produto,
         -- merchandise of the period, the close's value winning on its own day (never both)
         coalesce(sum(coalesce(c.gasto, pe.gasto, 0)), 0) as gasto_periodo,
         bool_or(c.receita) as receita
    into r
    from c left join pe on pe.dia = c.dia;

  v_cmv := round(v_cmv_vendas + r.prod + r.manual, 2);
  v_sem := r.descoberto;
  v_estim := r.gasto_dias;
  if v_sem > 0 and v_cmv = 0 and r.gasto_dias = 0 and r.gasto_periodo > 0 then
    -- a seller with no automatic cost at all: the merchandise bought in the period is the estimate
    v_estim := r.gasto_periodo; v_sem := 0;
  end if;
  v_cmv := round(v_cmv + v_estim, 2);
  v_status := case when v_fat <= 0 then 'sem_vendas'
                   when v_sem > 0 then 'incompleto'
                   when v_estim > 0 or coalesce(r.receita, false) then 'estimado'
                   else 'completo' end;
  v_lb := round(v_fat - v_cmv, 2);
  v_lo := round((f ->> 'lucro_operacional')::numeric - (v_cmv - v_cmv_vendas), 2);
  return f || jsonb_build_object(
    'status', v_status,
    'cmv', v_cmv,
    'custos_vendidos', jsonb_build_object('vendas', v_cmv_vendas, 'fechamento', r.prod, 'manual', r.manual, 'estimativa', v_estim,
                                          'previsto_pela_receita', coalesce(r.receita, false)),
    'faturamento_com_custo', round(v_fat - v_sem, 2),
    'faturamento_sem_custo', round(v_sem, 2),
    'sem_custo', case when v_sem > 0 then jsonb_build_object('sem_produto', round(r.descoberto_sem_produto, 2),
                                                             'produto_sem_custo', round(v_sem - r.descoberto_sem_produto, 2))
                      else jsonb_build_object('sem_produto', 0, 'produto_sem_custo', 0) end,
    'lucro_bruto', v_lb,
    'lucro_operacional', v_lo,
    'margem', case when v_status in ('completo', 'estimado') and v_fat > 0 then round(100 * v_lo / v_fat, 1) end,
    'margem_vendas_com_custo', case when v_fat - v_sem > 0 then round(100 * (v_fat - v_sem - v_cmv) / (v_fat - v_sem), 1) end);
end $$;
revoke all on function public.financeiro_periodo_base_de(uuid, date, date) from public, anon, authenticated;

-- E6 layer: unknown stays unknown (no estimate by the margin of other sales); "estimado" now
-- comes only from what the seller informed by approximation, already in the base's CMV
create or replace function public.financeiro_periodo_e6_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  f jsonb := public.financeiro_periodo_base_de(p_user, p_de, p_ate);
  v_fat numeric := (f ->> 'faturamento')::numeric;
  v_cmv numeric := (f ->> 'cmv')::numeric;
  v_sem numeric := (f ->> 'faturamento_sem_custo')::numeric;
  v_desp numeric := (f ->> 'despesas_operacionais')::numeric;
  v_pend int := coalesce((f -> 'despesas_pendentes' ->> 'n')::int, 0);
  v_conf numeric := coalesce((f -> 'despesas_pendentes' ->> 'a_confirmar')::numeric, 0);
  v_compras numeric := coalesce((f -> 'compras' ->> 'total')::numeric, 0);
  v_est numeric; v_apurado numeric; v_receb numeric; v_falta jsonb := '[]';
  v_ini numeric; v_fim numeric; v_entrada numeric; v_conferencia jsonb;
begin
  v_est := case when v_sem <= 0 then round(v_fat - v_cmv - v_desp, 2) end;
  v_apurado := case when f ->> 'status' in ('completo', 'sem_vendas') and v_pend = 0 then (f ->> 'lucro_operacional')::numeric end;

  if v_sem > 0 then
    v_falta := v_falta || jsonb_build_object('tipo', 'vendas_sem_custo', 'valor', v_sem, 'como', 'custo desconhecido');
  end if;
  if v_pend > 0 then
    v_falta := v_falta || jsonb_build_object('tipo', 'gastos_para_conferir', 'n', v_pend, 'valor', v_conf);
  end if;

  select coalesce(round(sum(x.v), 2), 0) into v_receb from (
    select s.amount as v
      from public.defcon_sales s
     where s.user_id = p_user and not coalesce(s.late, false) and s.method in ('pix', 'dinheiro', 'cartao')
       and s.created_at >= (p_de - 1)::timestamp at time zone 'America/Sao_Paulo'
       and s.created_at <  (p_ate + 2)::timestamp at time zone 'America/Sao_Paulo'
       and coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                    (s.created_at at time zone 'America/Sao_Paulo')::date) between p_de and p_ate
    union all
    select s.amount from public.defcon_sales s
     where s.user_id = p_user and coalesce(s.late, false) and s.method in ('pix', 'dinheiro', 'cartao')
       and (s.created_at at time zone 'America/Sao_Paulo')::date between p_de and p_ate
    union all
    select j.dinheiro + j.cartao + j.pix from public.defcon_ajustes j join public.challenge_sessions cs on cs.id = j.session_id
     where j.user_id = p_user and cs.date between p_de and p_ate) x;

  select ef.valor_produtos + ef.valor_insumos into v_ini from public.estoque_fotos ef
   where ef.user_id = p_user and ef.dia = p_de - 1 and ef.qualidade = 'completo';
  select ef.valor_produtos + ef.valor_insumos into v_fim from public.estoque_fotos ef
   where ef.user_id = p_user and ef.dia = p_ate and ef.qualidade = 'completo';
  if v_ini is not null and v_fim is not null then
    select coalesce(sum(c.total_pago), 0) into v_entrada from public.compras_mercadoria c
     where c.user_id = p_user and c.data between p_de and p_ate;
    v_conferencia := jsonb_build_object('cmv_por_estoque', round(v_ini + v_entrada - v_fim, 2), 'estoque_inicial', v_ini,
      'entradas', v_entrada, 'estoque_final', v_fim, 'diferenca', round(v_ini + v_entrada - v_fim - v_cmv, 2));
  end if;

  return f || jsonb_build_object('resultados', jsonb_build_object(
    'apurado', v_apurado,
    'estimado', jsonb_build_object('valor', v_est, 'minimo', case when v_est is not null then round(v_est - v_conf, 2) end,
                                   'cmv_estimado', case when v_est is not null then coalesce((f -> 'custos_vendidos' ->> 'estimativa')::numeric, 0) end),
    'falta', v_falta,
    'caixa', jsonb_build_object('recebido', v_receb, 'despesas', v_desp, 'compras', v_compras,
                                'valor', round(v_receb - v_desp - v_compras, 2), 'pendente', v_conf,
                                'status', case when v_pend > 0 then 'com_pendencias' else 'completo' end),
    'conferencia_estoque', v_conferencia));
end $$;
revoke all on function public.financeiro_periodo_e6_de(uuid, date, date) from public, anon, authenticated;

-- ------------------------------------------------------------------ 7) Missão Lucro
do $$
begin
  if to_regprocedure('public.vant_sobrar_mes()') is not null and to_regprocedure('public.vant_sobrar_mes_v1()') is null then
    alter function public.vant_sobrar_mes() rename to vant_sobrar_mes_v1;
    revoke all on function public.vant_sobrar_mes_v1() from public, anon, authenticated;
  end if;
end $$;
create or replace function public.vant_sobrar_mes() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); b jsonb := public.vant_sobrar_mes_v1(); hoje date := (now() at time zone 'America/Sao_Paulo')::date;
        f jsonb; v_lucro numeric; v_status text;
begin
  if b is null or u is null or not public.financeiro_core_liberada(u) then return b; end if;
  f := public.financeiro_periodo_de(u, date_trunc('month', hoje)::date, hoje);
  v_status := f ->> 'status';
  v_lucro := coalesce((f -> 'resultados' ->> 'apurado')::numeric, (f -> 'resultados' -> 'estimado' ->> 'valor')::numeric);
  return b || jsonb_build_object(
    'lucro_mes', case when v_status = 'incompleto' then null else coalesce(v_lucro, (f ->> 'lucro_operacional')::numeric) end,
    'lucro_status', case v_status when 'completo' then 'calculado' when 'sem_vendas' then 'calculado' else v_status end,
    'faturamento_sem_custo', (f ->> 'faturamento_sem_custo')::numeric,
    'missao', case when v_status = 'incompleto' and b -> 'missao' is not null and jsonb_typeof(b -> 'missao') = 'object'
                   then (b -> 'missao') || jsonb_build_object('lucro', null) else b -> 'missao' end);
end $$;
revoke all on function public.vant_sobrar_mes() from public, anon;
grant execute on function public.vant_sobrar_mes() to authenticated;
