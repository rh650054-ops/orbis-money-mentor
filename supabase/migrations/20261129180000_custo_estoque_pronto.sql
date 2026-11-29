-- ============================================================================================
-- VANT Financial Core, E4 (Rick, 29/11/2026): integrity of costs. P1 fixed: the cost of goods
-- already produced is preserved.
--
-- Before: products.cost played two roles. A more expensive ingredient made the recipe recalculate
-- products.cost at once (recalc_custo_produtos_do_ingrediente), and that same cost is what a sale
-- freezes (product_sales_log.unit_cost), so stock produced with the cheaper ingredient was sold at
-- the new cost.
-- Now two costs:
--   products.cost            the PLANNED cost of the next production (recipe), unchanged rules;
--   products.custo_estoque   the weighted average cost of the finished stock on hand:
--                            + production: new units at the planned cost of that moment;
--                            + resale purchase: new units at the price paid;
--                            sales, manual stock edits, deletions and corrections that take
--                            units out keep the average.
-- The sale freezes custo_estoque. Past sales are never recalculated. Ingredient weighted average
-- (aplicar_compra_mercadoria) unchanged.
-- Released accounts only (financeiro_core_contas): every other account keeps the old behaviour.
-- The released accounts start from their current cost ("inicial": the best value known today).
-- ============================================================================================

alter table public.products add column if not exists custo_estoque numeric;
alter table public.products add column if not exists custo_estoque_origem text;
alter table public.products add column if not exists custo_estoque_em timestamptz;

-- weighted average of the finished stock after "entra" units at "unit" each
create or replace function public.custo_estoque_entrada(p_produto uuid, p_antes numeric, p_entra numeric, p_unit numeric, p_origem text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_ce numeric; v_cost numeric; v_antes numeric := greatest(coalesce(p_antes, 0), 0);
begin
  if coalesce(p_entra, 0) <= 0 or p_unit is null or p_unit < 0 then return; end if;
  select custo_estoque, cost into v_ce, v_cost from public.products where id = p_produto for update;
  if not found then return; end if;
  v_ce := coalesce(nullif(v_ce, 0), nullif(v_cost, 0), p_unit);
  update public.products
     set custo_estoque = round((v_antes * v_ce + p_entra * p_unit) / (v_antes + p_entra), 4),
         custo_estoque_origem = p_origem, custo_estoque_em = now()
   where id = p_produto;
end $$;

-- production: after each product stock movement of a production record
create or replace function public.custo_estoque_da_producao() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_cost numeric;
begin
  if new.alvo <> 'produto' or coalesce(new.delta, 0) <= 0 then return null; end if;
  if not exists (select 1 from public.financeiro_core_contas c where c.user_id = new.user_id) then return null; end if;
  select cost into v_cost from public.products where id = new.alvo_id and user_id = new.user_id;
  perform public.custo_estoque_entrada(new.alvo_id, new.antes, new.delta, coalesce(v_cost, 0), 'producao');
  return null;
end $$;
drop trigger if exists producao_movimentos_custo_estoque on public.producao_movimentos;
create trigger producao_movimentos_custo_estoque after insert on public.producao_movimentos
  for each row execute function public.custo_estoque_da_producao();

-- resale purchase: after compras_mercadoria_aplicar has added the units (stock already includes them)
create or replace function public.custo_estoque_da_compra() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_stock numeric;
begin
  if new.item_tipo <> 'produto' or new.product_id is null or coalesce(new.quantidade, 0) <= 0 then return null; end if;
  if not exists (select 1 from public.financeiro_core_contas c where c.user_id = new.user_id) then return null; end if;
  select stock_quantity into v_stock from public.products where id = new.product_id;
  -- the stock before was valued at its average, or at the cost before the purchase if none yet
  update public.products set custo_estoque = coalesce(nullif(custo_estoque, 0), new.custo_anterior)
   where id = new.product_id and custo_estoque is null and new.custo_anterior is not null;
  perform public.custo_estoque_entrada(new.product_id, coalesce(v_stock, 0) - new.quantidade, new.quantidade, new.total_pago / new.quantidade, 'compra');
  return null;
end $$;
drop trigger if exists compras_mercadoria_custo_estoque on public.compras_mercadoria;
create trigger compras_mercadoria_custo_estoque after insert on public.compras_mercadoria
  for each row execute function public.custo_estoque_da_compra();

-- the sale freezes the cost of the stock it consumes
create or replace function public.custo_da_venda_pelo_estoque() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_ce numeric;
begin
  if not exists (select 1 from public.financeiro_core_contas c where c.user_id = new.user_id) then return new; end if;
  select custo_estoque into v_ce from public.products where id = new.product_id;
  if coalesce(v_ce, 0) > 0 then new.unit_cost := v_ce; end if;
  return new;
end $$;
drop trigger if exists product_sales_log_custo_estoque on public.product_sales_log;
create trigger product_sales_log_custo_estoque before insert on public.product_sales_log
  for each row execute function public.custo_da_venda_pelo_estoque();

revoke all on function public.custo_estoque_entrada(uuid, numeric, numeric, numeric, text), public.custo_estoque_da_producao(),
  public.custo_estoque_da_compra(), public.custo_da_venda_pelo_estoque() from public, anon, authenticated;

-- released accounts start from the cost known today (no history invented)
update public.products p set custo_estoque = p.cost, custo_estoque_origem = 'inicial', custo_estoque_em = now()
 where p.custo_estoque is null and coalesce(p.cost, 0) > 0
   and exists (select 1 from public.financeiro_core_contas c where c.user_id = p.user_id);

-- the core values the stock by its average cost
create or replace function public.financeiro_periodo_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_ini date := p_de; v_fim date := p_ate;
        v jsonb; r record; a record; d record; o record; e record; b record; dv record; v_status text;
        v_lucro numeric; v_margem numeric; v_margem_coberta numeric;
begin
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 400 then raise exception 'periodo_invalido'; end if;
  -- sales of the period, by the DEFCON day (session date, else the Brasília date of the sale)
  with vs as (
    select s.id, s.amount, s.method, s.product_id,
           coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                    (s.created_at at time zone 'America/Sao_Paulo')::date) as dia
      from public.defcon_sales s
     where s.user_id = p_user and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
       and s.created_at >= (v_ini - 1)::timestamp at time zone 'America/Sao_Paulo'
       and s.created_at <  (v_fim + 2)::timestamp at time zone 'America/Sao_Paulo'),
  vm as (select * from vs where dia between v_ini and v_fim),
  custo as (select l.defcon_sale_id, sum(l.unit_cost * l.quantity) as cmv
              from public.product_sales_log l where l.defcon_sale_id in (select id from vm) and coalesce(l.unit_cost, 0) > 0
             group by 1)
  select count(*)::int as vendas,
         coalesce(round(sum(vm.amount), 2), 0) as fat_vendas,
         coalesce(round(sum(c.cmv), 2), 0) as cmv,
         coalesce(round(sum(vm.amount) filter (where c.cmv is not null), 2), 0) as fat_com_custo,
         coalesce(round(sum(vm.amount) filter (where c.cmv is null and vm.product_id is null), 2), 0) as fat_sem_produto,
         coalesce(round(sum(vm.amount) filter (where c.cmv is null and vm.product_id is not null), 2), 0) as fat_produto_sem_custo,
         count(distinct vm.dia)::int as dias_com_venda,
         coalesce(round(sum(vm.amount) filter (where vm.method = 'pix'), 2), 0) as pix,
         coalesce(round(sum(vm.amount) filter (where vm.method = 'dinheiro'), 2), 0) as dinheiro,
         coalesce(round(sum(vm.amount) filter (where vm.method = 'cartao'), 2), 0) as cartao
    into r from vm left join custo c on c.defcon_sale_id = vm.id;

  select coalesce(round(sum(j.dinheiro + j.cartao + j.pix + j.calote + j.extra), 2), 0) as ajustes
    into a from public.defcon_ajustes j join public.challenge_sessions cs on cs.id = j.session_id
   where j.user_id = p_user and cs.date between v_ini and v_fim;

  select coalesce(round(sum(coalesce(ds.transport_cost, 0) + coalesce(ds.food_cost, 0)), 2), 0) as transp_comida,
         coalesce(round(sum(coalesce(ds.transport_cost, 0)), 2), 0) as transporte,
         coalesce(round(sum(coalesce(ds.food_cost, 0)), 2), 0) as alimentacao,
         coalesce(round(sum(coalesce(ds.total_debt, 0)), 2), 0) as a_receber,
         coalesce(round(sum(coalesce(ds.tip_sales, 0)), 2), 0) as gorjetas
    into d from public.daily_sales ds where ds.user_id = p_user and ds.date between v_ini and v_fim;

  select coalesce(round(sum(pe.amount) filter (where lower(coalesce(pe.category, '')) not like '%mercadoria%'), 2), 0) as despesas,
         coalesce(round(sum(pe.amount) filter (where lower(coalesce(pe.category, '')) like 'transporte%'), 2), 0) as pe_transporte,
         coalesce(round(sum(pe.amount) filter (where lower(coalesce(pe.category, '')) like 'alimenta%'), 2), 0) as pe_alimentacao,
         coalesce(round(sum(pe.amount) filter (where lower(coalesce(pe.category, '')) like '%mercadoria%'), 2), 0) as compras_manuais
    into o from public.personal_expenses pe where pe.user_id = p_user and pe.date between v_ini and v_fim and coalesce(pe.amount, 0) > 0;

  select coalesce(round(sum(abs(l.valor)) filter (where l.categoria in ('mercadoria', 'insumos')), 2), 0) as compras_banco,
         coalesce(round(sum(abs(l.valor)) filter (where l.categoria not in ('mercadoria', 'insumos')), 2), 0) as despesas_banco
    into b from public.extrato_lancamentos l
   where l.user_id = p_user and l.data between v_ini and v_fim and l.tipo = 'saida' and l.esfera = 'corre'
     and coalesce(l.movimento, 'normal') = 'normal' and not coalesce(l.fora_analise, false);

  select coalesce(round(sum(greatest(coalesce(p.stock_quantity, 0), 0) * coalesce(nullif(p.custo_estoque, 0), p.cost, 0))
                  filter (where coalesce(p.controla_estoque, true) and coalesce(p.is_active, true)), 2), 0)
         + coalesce((select round(sum(greatest(coalesce(i.stock_quantity, 0), 0) * coalesce(i.cost_per_unit, 0)), 2)
                       from public.ingredients i where i.user_id = p_user), 0) as estoque,
         count(*) filter (where coalesce(p.is_active, true)) as produtos,
         count(*) filter (where coalesce(p.is_active, true) and coalesce(p.cost, 0) > 0) as produtos_com_custo
    into e from public.products p where p.user_id = p_user;

  -- saved days vs DEFCON sales, shown, never corrected
  with fd as (
    select coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                    (s.created_at at time zone 'America/Sao_Paulo')::date) as dia, sum(s.amount) as v
      from public.defcon_sales s
     where s.user_id = p_user and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
       and s.created_at >= (v_ini - 1)::timestamp at time zone 'America/Sao_Paulo'
       and s.created_at <  (v_fim + 2)::timestamp at time zone 'America/Sao_Paulo'
     group by 1),
  sd as (select ds.date as dia, greatest(coalesce(ds.total_profit, 0), coalesce(ds.cash_sales, 0) + coalesce(ds.pix_sales, 0) + coalesce(ds.card_sales, 0)) as v
           from public.daily_sales ds where ds.user_id = p_user and ds.date between v_ini and v_fim),
  j as (select coalesce(fd.dia, sd.dia) as dia, coalesce(fd.v, 0) as defcon, coalesce(sd.v, 0) as salvo
          from (select * from fd where dia between v_ini and v_fim) fd full join sd on sd.dia = fd.dia)
  select count(*) filter (where abs(defcon - salvo) >= 1)::int as dias,
         coalesce(round(sum(salvo), 2), 0) as total_salvo,
         coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'defcon', round(defcon, 2), 'salvo', round(salvo, 2)) order by dia)
                  filter (where abs(defcon - salvo) >= 1), '[]'::jsonb) as lista
    into dv from j;

  v_lucro := round(r.fat_vendas + a.ajustes - r.cmv - d.transp_comida - o.despesas, 2);
  v_status := case
    when r.fat_vendas + a.ajustes <= 0 then 'sem_vendas'
    when r.cmv = 0 then 'sem_custos'
    when r.fat_sem_produto + r.fat_produto_sem_custo > 0 then 'incompleto'
    else 'completo' end;
  v_margem := case when v_status = 'completo' then round(100 * v_lucro / (r.fat_vendas + a.ajustes), 1) end;
  v_margem_coberta := case when r.fat_com_custo > 0 then round(100 * (r.fat_com_custo - r.cmv) / r.fat_com_custo, 1) end;

  return jsonb_build_object(
    'de', v_ini, 'ate', v_fim, 'status', v_status,
    'faturamento', round(r.fat_vendas + a.ajustes, 2), 'vendas', r.vendas, 'ajustes', a.ajustes,
    'por_metodo', jsonb_build_object('pix', r.pix, 'dinheiro', r.dinheiro, 'cartao', r.cartao),
    'gorjetas', d.gorjetas,
    'a_receber', d.a_receber,
    'cmv', r.cmv,
    'faturamento_com_custo', r.fat_com_custo,
    'faturamento_sem_custo', round(r.fat_sem_produto + r.fat_produto_sem_custo, 2),
    'sem_custo', jsonb_build_object('sem_produto', r.fat_sem_produto, 'produto_sem_custo', r.fat_produto_sem_custo),
    'despesas_operacionais', round(d.transp_comida + o.despesas, 2),
    'despesas', jsonb_build_object('transporte', round(d.transporte + o.pe_transporte, 2), 'alimentacao', round(d.alimentacao + o.pe_alimentacao, 2),
                                   'outros', round(o.despesas - o.pe_transporte - o.pe_alimentacao, 2)),
    'despesas_banco_nao_somadas', b.despesas_banco,
    'lucro_bruto', round(r.fat_vendas + a.ajustes - r.cmv, 2),
    'lucro_operacional', v_lucro,
    'margem', v_margem,
    'margem_vendas_com_custo', v_margem_coberta,
    'dias_com_venda', r.dias_com_venda,
    'estoque', e.estoque,
    'produtos', jsonb_build_object('ativos', e.produtos, 'com_custo', e.produtos_com_custo),
    'compras', jsonb_build_object('banco', b.compras_banco, 'manuais', o.compras_manuais,
      -- E4: purchases registered in the app (Mercado, Custos, notes); shown apart, never added to the bank ones without matching
      'registradas', coalesce((select round(sum(cm.total_pago), 2) from public.compras_mercadoria cm
                                where cm.user_id = p_user and cm.data between v_ini and v_fim), 0)),
    'divergencia', jsonb_build_object('dias', dv.dias, 'total_dias_salvos', dv.total_salvo, 'lista', dv.lista));
end $$;


