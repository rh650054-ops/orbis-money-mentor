-- ============================================================================================
-- VANT Financial Core, Entrega 2 (Rick, 29/11/2026): one logic for every period, and a purchase
-- never counted twice.
--
-- 1. financeiro_periodo_de(user, de, ate): the same read-only calculation as Entrega 1 for any
--    period (day, week, month, custom; at most 400 days), with operating expenses split into
--    transporte / alimentação / outros. financeiro_mes_de is now this function on the month, so
--    the "Meu negócio" card and the Relatório can never disagree. financeiro_periodo(de, ate) is
--    the app's entry point, own account only, released accounts only (null otherwise).
-- 2. A purchase of merchandise is stock and cash, never the profit again: for released accounts
--    a new purchase no longer goes into the day cost (daily_sales.cost), where it was added on top
--    of the CMV of the sales. A BEFORE INSERT trigger that runs before compras_mercadoria_aplicar
--    turns lancar_custo_dia off, so the delete trigger (which reads the same flag) stays coherent.
--    Stock, average cost of the product and the purchase record are unchanged. Accounts not
--    released keep the old behaviour. No historical row is changed.
-- READ ONLY except item 2. Missão Lucro, ranking, prizes and VANT Quick do not read any of this.
-- ============================================================================================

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

  select coalesce(round(sum(greatest(coalesce(p.stock_quantity, 0), 0) * coalesce(p.cost, 0))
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
    'compras', jsonb_build_object('banco', b.compras_banco, 'manuais', o.compras_manuais),
    'divergencia', jsonb_build_object('dias', dv.dias, 'total_dias_salvos', dv.total_salvo, 'lista', dv.lista));
end $$;


create or replace function public.financeiro_mes_de(p_user uuid, p_mes date) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select public.financeiro_periodo_de(p_user, date_trunc('month', p_mes)::date, (date_trunc('month', p_mes) + interval '1 month - 1 day')::date)
         || jsonb_build_object('mes', date_trunc('month', p_mes)::date)
$$;

create or replace function public.financeiro_periodo(p_de date, p_ate date) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select case when auth.uid() is not null and exists (select 1 from public.financeiro_core_contas c where c.user_id = auth.uid())
              then public.financeiro_periodo_de(auth.uid(), p_de, p_ate) end
$$;

revoke all on function public.financeiro_periodo_de(uuid, date, date), public.financeiro_mes_de(uuid, date), public.financeiro_periodo(date, date)
  from public, anon, authenticated;
grant execute on function public.financeiro_periodo(date, date) to authenticated;

-- 2. purchases of released accounts stay out of the day cost
create or replace function public.compra_fora_do_custo_do_dia() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if exists (select 1 from public.financeiro_core_contas c where c.user_id = new.user_id) then
    new.lancar_custo_dia := false;
  end if;
  return new;
end $$;
revoke all on function public.compra_fora_do_custo_do_dia() from public, anon, authenticated;
-- BEFORE triggers run in name order: "compras_mercadoria_a0_core" runs before "compras_mercadoria_aplicar"
drop trigger if exists compras_mercadoria_a0_core on public.compras_mercadoria;
create trigger compras_mercadoria_a0_core before insert on public.compras_mercadoria
  for each row execute function public.compra_fora_do_custo_do_dia();
