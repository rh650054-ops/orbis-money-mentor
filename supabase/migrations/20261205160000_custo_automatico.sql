-- Homologation build 47 (Rick, 05/12/2026 10:40): "o app tem que fazer isso sozinho".
-- The Dashboard said "Lucro não apurado · R$ 1.016 vendidos sem custo" for a seller whose every
-- product has a cost: those were sales tapped by value only (Quick / no product picked) and sales
-- found in the bank. The rule "unknown cost is never zero" stays: the cost of those sales is now
-- calculated automatically from the seller's OWN costs, never left blank and never zero:
--   1. his cost ÷ price over the last 90 days of tapped sales that carry a frozen cost (≥ 10 sales);
--   2. otherwise his active products' registered cost ÷ sale price;
--   3. with neither (no product has a cost), it stays "não apurado" — there is nothing to compute from.
-- Nothing historical is written: these are read-only functions; no table, row or closed prize changes.
-- The ranking, the prize and the revenue are untouched (they never used the profit).

-- 1. the seller's own cost ratio --------------------------------------------------------------------
create or replace function public.custo_automatico_de(p_user uuid, p_ate date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare v_n int; v_fat numeric; v_cmv numeric; v_cat numeric;
begin
  with c as (
    select s.id, s.amount, sum(l.unit_cost * l.quantity) as cmv
      from public.defcon_sales s join public.product_sales_log l on l.defcon_sale_id = s.id
     where s.user_id = p_user and coalesce(l.unit_cost, 0) > 0 and coalesce(s.amount, 0) > 0
       and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
       and s.created_at >= (p_ate - 89)::timestamp at time zone 'America/Sao_Paulo'
       and s.created_at <  (p_ate + 1)::timestamp at time zone 'America/Sao_Paulo'
     group by 1, 2)
  select count(*), coalesce(sum(amount), 0), coalesce(sum(cmv), 0) into v_n, v_fat, v_cmv from c;
  if v_n >= 10 and v_fat > 0 and v_cmv > 0 and v_cmv < v_fat then
    return jsonb_build_object('fator', round(v_cmv / v_fat, 4), 'fonte', 'vendas', 'vendas', v_n);
  end if;
  select sum(p.cost) / nullif(sum(p.sale_price), 0) into v_cat
    from public.products p
   where p.user_id = p_user and coalesce(p.is_active, true) and coalesce(p.cost, 0) > 0 and coalesce(p.sale_price, 0) > 0;
  if v_cat > 0 and v_cat < 1 then
    return jsonb_build_object('fator', round(v_cat, 4), 'fonte', 'produtos', 'vendas', v_n);
  end if;
  return null;
end $function$;
revoke all on function public.custo_automatico_de(uuid, date) from public, anon, authenticated;

-- 2. the period: the bank layer keeps its body (copy of 20261205120000 2b), the public entry adds the automatic cost
create or replace function public.financeiro_periodo_banco_de(p_user uuid, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare f jsonb := public.financeiro_periodo_calotes_de(p_user, p_de, p_ate);
        v_banco numeric; r jsonb; v_falta jsonb; v_sem numeric; v_achou boolean := false; x jsonb;
begin
  select coalesce(round(sum(e.valor), 2), 0) into v_banco from public.vendas_banco_extras_de(p_user, p_de, p_ate) e;
  if v_banco <= 0 then
    return f || jsonb_build_object('vendas_banco', 0);
  end if;
  v_sem := (f ->> 'faturamento_sem_custo')::numeric + v_banco;
  r := f -> 'resultados';
  v_falta := '[]'::jsonb;
  for x in select * from jsonb_array_elements(coalesce(r -> 'falta', '[]'::jsonb)) loop
    if x ->> 'tipo' = 'vendas_sem_custo' then
      v_falta := v_falta || (x || jsonb_build_object('valor', v_sem, 'como', 'custo desconhecido', 'banco', v_banco));
      v_achou := true;
    else
      v_falta := v_falta || x;
    end if;
  end loop;
  if not v_achou then
    v_falta := jsonb_build_array(jsonb_build_object('tipo', 'vendas_sem_custo', 'valor', v_sem, 'como', 'custo desconhecido', 'banco', v_banco)) || v_falta;
  end if;
  return f || jsonb_build_object(
    'vendas_banco', v_banco,
    'faturamento', round((f ->> 'faturamento')::numeric + v_banco, 2),
    'faturamento_sem_custo', v_sem,
    'sem_custo', coalesce(f -> 'sem_custo', '{}'::jsonb) || jsonb_build_object('sem_produto', round(coalesce((f -> 'sem_custo' ->> 'sem_produto')::numeric, 0) + v_banco, 2), 'banco', v_banco),
    'status', case when f ->> 'status' in ('completo', 'estimado', 'sem_vendas', 'sem_custos') then 'incompleto' else f ->> 'status' end,
    'margem', null,
    'resultados', case when r is null then null else r || jsonb_build_object(
      'apurado', null,
      'estimado', jsonb_build_object('valor', null, 'minimo', null, 'cmv_estimado', null),
      'falta', v_falta) end);
end $function$;
revoke all on function public.financeiro_periodo_banco_de(uuid, date, date) from public, anon, authenticated;

create or replace function public.financeiro_periodo_de(p_user uuid, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  f jsonb := public.financeiro_periodo_banco_de(p_user, p_de, p_ate);
  v_sem numeric := coalesce((f ->> 'faturamento_sem_custo')::numeric, 0);
  v_fat numeric := (f ->> 'faturamento')::numeric;
  v_banco numeric := coalesce((f ->> 'vendas_banco')::numeric, 0);
  v_pend int := coalesce((f -> 'despesas_pendentes' ->> 'n')::int, 0);
  v_conf numeric := coalesce((f -> 'despesas_pendentes' ->> 'a_confirmar')::numeric, 0);
  v_auto jsonb; v_custo numeric; v_cmv numeric; v_lo numeric; v_status text; r jsonb; v_falta jsonb := '[]'::jsonb; x jsonb;
begin
  if v_sem <= 0 then return f; end if;
  v_auto := public.custo_automatico_de(p_user, p_ate);
  if v_auto is null then return f; end if;   -- no cost of his to compute from: stays "não apurado"

  v_custo := round(v_sem * (v_auto ->> 'fator')::numeric, 2);
  v_cmv := round((f ->> 'cmv')::numeric + v_custo, 2);
  -- the bank sales were added to revenue only (not to the operating profit) by the bank layer
  v_lo := round((f ->> 'lucro_operacional')::numeric + v_banco - v_custo, 2);
  v_status := case when coalesce((f -> 'custos_vendidos' ->> 'estimativa')::numeric, 0) > 0
                     or coalesce((f -> 'custos_vendidos' ->> 'previsto_pela_receita')::boolean, false) then 'estimado'
                   else 'completo' end;
  r := f -> 'resultados';
  for x in select * from jsonb_array_elements(coalesce(r -> 'falta', '[]'::jsonb)) loop
    if x ->> 'tipo' <> 'vendas_sem_custo' then v_falta := v_falta || x; end if;
  end loop;

  return f || jsonb_build_object(
    'status', v_status,
    'cmv', v_cmv,
    'custos_vendidos', coalesce(f -> 'custos_vendidos', '{}'::jsonb) || jsonb_build_object('automatico', v_custo),
    'custo_automatico', v_auto || jsonb_build_object('valor', v_custo, 'sobre', v_sem, 'banco', v_banco),
    'faturamento_com_custo', v_fat,
    'faturamento_sem_custo', 0,
    'sem_custo', jsonb_build_object('sem_produto', 0, 'produto_sem_custo', 0, 'banco', 0),
    'lucro_bruto', round(v_fat - v_cmv, 2),
    'lucro_operacional', v_lo,
    'margem', case when v_fat > 0 then round(100 * v_lo / v_fat, 1) end,
    'resultados', case when r is null then null else r || jsonb_build_object(
      'apurado', case when v_status = 'completo' and v_pend = 0 then v_lo end,
      'estimado', jsonb_build_object('valor', v_lo, 'minimo', round(v_lo - v_conf, 2),
                                     'cmv_estimado', coalesce((f -> 'custos_vendidos' ->> 'estimativa')::numeric, 0)),
      'falta', v_falta) end);
end $function$;
revoke all on function public.financeiro_periodo_de(uuid, date, date) from public, anon, authenticated;

-- 3. the profit mission on the same rule: a sale without a frozen cost and a bank sale give
--    profit at the seller's own margin (same factor), instead of none. Columns unchanged.
create or replace function public.objetivo_lucro_dias(p_obj uuid, p_ate date)
returns table(d date, unid numeric, vendido numeric, lucro numeric, fechado boolean)
language sql stable security definer set search_path to 'public' as $function$
  with o as (select * from public.objetivos_lucro where id = p_obj),
  hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
  fator as (select coalesce((public.custo_automatico_de(o.user_id, least(p_ate, o.fim)) ->> 'fator')::numeric, null) as f from o),
  vs as (
    select (s.created_at at time zone 'America/Sao_Paulo')::date as d, s.id, s.amount, s.method, coalesce(s.qty, 1) as qty
      from public.defcon_sales s, o
     where s.user_id = o.user_id and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
       and (s.created_at at time zone 'America/Sao_Paulo')::date between o.inicio and least(p_ate, o.fim)
  ),
  custo as (
    select l.defcon_sale_id, sum(l.unit_cost * l.quantity) as cmv
      from public.product_sales_log l where l.defcon_sale_id in (select id from vs) and coalesce(l.unit_cost, 0) > 0
     group by 1
  ),
  vd as (
    select vs.d, sum(vs.qty) as unid, sum(vs.amount) as vendido,
           coalesce(sum(vs.amount - c.cmv) filter (where c.cmv is not null), 0)
           + coalesce(sum(vs.amount * (1 - fator.f)) filter (where c.cmv is null and fator.f is not null), 0) as margem
      from vs left join custo c on c.defcon_sale_id = vs.id cross join fator
     group by vs.d
  ),
  banco as (select e.dia as d, e.valor from o, public.vendas_banco_extras_de(o.user_id, o.inicio, least(p_ate, o.fim)) e),
  dias as (select d from vd union select d from banco)
  select dias.d,
         coalesce(vd.unid, 0),
         round(coalesce(vd.vendido, 0) + coalesce(banco.valor, 0), 2),
         round(coalesce(vd.margem, 0) + coalesce(banco.valor * (1 - (select f from fator)), 0)
               - coalesce((public.despesas_conciliadas_de(o.user_id, dias.d, dias.d) ->> 'total')::numeric, 0), 2),
         dias.d < (select d from hoje)
    from dias cross join o
    left join vd on vd.d = dias.d
    left join banco on banco.d = dias.d
$function$;
