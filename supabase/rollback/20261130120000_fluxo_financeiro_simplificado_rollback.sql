-- ROLLBACK of 20261130120000_fluxo_financeiro_simplificado.sql (PR #420).
-- Restores the exact function definitions that were live in production on 30/11/2026 15:40 (pg_get_functiondef),
-- removes the new triggers and RPCs. Tables and columns created by the migration are KEPT (homologation data preserved).
-- The app falls back to the old Fechamento when fechamento_custos_do_dia does not exist (PGRST202/42883 -> null).
-- Step 0 (instant, no DDL): delete from public.financeiro_core_contas;  -- already disables everything new.

begin;

-- 1. New triggers off
drop trigger if exists products_custo_origem on public.products;
drop trigger if exists compras_mercadoria_ab_preco on public.compras_mercadoria;
drop trigger if exists compras_mercadoria_zy_ultimo_preco on public.compras_mercadoria;

-- 2. New RPCs off (frontend falls back to the old flow)
drop function if exists public.fechamento_custos_do_dia(date);
drop function if exists public.fechamento_custos_salvar(date, text, jsonb, boolean, numeric);
drop function if exists public.compra_impacto(timestamptz);

-- 3. vant_sobrar_mes back to the original
do $$
begin
  if to_regprocedure('public.vant_sobrar_mes_v1()') is not null then
    drop function if exists public.vant_sobrar_mes();
    alter function public.vant_sobrar_mes_v1() rename to vant_sobrar_mes;
    grant execute on function public.vant_sobrar_mes() to authenticated;
  end if;
end $$;

-- 4. Period chain back to the original
drop function public.financeiro_periodo_base_de(uuid, date, date);
alter function public.financeiro_periodo_base_e5_de(uuid, date, date) rename to financeiro_periodo_base_de;

CREATE OR REPLACE FUNCTION public.financeiro_periodo_e6_de(p_user uuid, p_de date, p_ate date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  f jsonb := public.financeiro_periodo_base_de(p_user, p_de, p_ate);
  v_fat numeric := (f ->> 'faturamento')::numeric;
  v_cmv numeric := (f ->> 'cmv')::numeric;
  v_com numeric := (f ->> 'faturamento_com_custo')::numeric;
  v_sem numeric := (f ->> 'faturamento_sem_custo')::numeric;
  v_desp numeric := (f ->> 'despesas_operacionais')::numeric;
  v_pend int := coalesce((f -> 'despesas_pendentes' ->> 'n')::int, 0);
  v_conf numeric := coalesce((f -> 'despesas_pendentes' ->> 'a_confirmar')::numeric, 0);
  v_compras numeric := coalesce((f -> 'compras' ->> 'total')::numeric, 0);
  v_cmv_est numeric; v_est numeric; v_apurado numeric; v_receb numeric; v_falta jsonb := '[]';
  v_ini numeric; v_fim numeric; v_entrada numeric; v_conferencia jsonb;
begin
  v_cmv_est := case when v_sem <= 0 then 0 when v_com > 0 then round(v_sem * v_cmv / v_com, 2) end;
  v_est := case when v_cmv_est is not null then round(v_fat - v_cmv - v_cmv_est - v_desp, 2) end;
  v_apurado := case when f ->> 'status' in ('completo', 'sem_vendas') and v_pend = 0 then (f ->> 'lucro_operacional')::numeric end;

  if v_sem > 0 then
    v_falta := v_falta || jsonb_build_object('tipo', 'vendas_sem_custo', 'valor', v_sem,
      'como', case when v_cmv_est is null then 'sem base para estimar' else 'custo estimado pela margem das vendas com custo' end);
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
                                   'cmv_estimado', v_cmv_est),
    'falta', v_falta,
    'caixa', jsonb_build_object('recebido', v_receb, 'despesas', v_desp, 'compras', v_compras,
                                'valor', round(v_receb - v_desp - v_compras, 2), 'pendente', v_conf,
                                'status', case when v_pend > 0 then 'com_pendencias' else 'completo' end),
    'conferencia_estoque', v_conferencia));
end $function$;

-- 5. Recipe cost recalculation back to cost_per_unit only
CREATE OR REPLACE FUNCTION public.recalc_custo_produtos_do_ingrediente(p_ingredient_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_dono uuid;
begin
  select i.user_id into v_dono from public.ingredients i where i.id = p_ingredient_id;
  if v_dono is null then return; end if;
  if auth.uid() is not null
     and auth.uid() <> v_dono
     and coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
     and not public.is_orbis_admin() then
    raise exception 'ingrediente não é seu';
  end if;
  update public.products p
     set cost = case when p.recipe_mode = 'batch' and coalesce(p.batch_yield, 0) > 0
                     then round(sub.custo / p.batch_yield + public.custo_extra_por_unidade(p.custos_extras, p.batch_yield), 2)
                     else round(sub.custo, 2) end,
         updated_at = now()
    from (select r.product_id,
                 sum(r.quantity * coalesce(i.cost_per_unit, 0))::numeric as custo
            from public.product_recipes r
            join public.ingredients i on i.id = r.ingredient_id
           where r.variant_id is null
             and r.product_id in (select r2.product_id from public.product_recipes r2
                                   where r2.ingredient_id = p_ingredient_id)
           group by r.product_id) sub
   where p.id = sub.product_id and p.user_id = v_dono;
end $function$;

-- 6. Sale cost trigger function back to the original
CREATE OR REPLACE FUNCTION public.custo_da_venda_pelo_estoque()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_ce numeric;
begin
  if not exists (select 1 from public.financeiro_core_contas c where c.user_id = new.user_id) then return new; end if;
  select custo_estoque into v_ce from public.products where id = new.product_id;
  if coalesce(v_ce, 0) > 0 then new.unit_cost := v_ce; end if;
  return new;
end $function$;

-- 7. Helper functions created by the migration (no longer referenced)
drop function if exists public.fechamento_custos_estado(uuid, date);
drop function if exists public.fechamento_cobertura_dia(uuid, date);
drop function if exists public.fechamento_vendas_do_dia(uuid, date);
drop function if exists public.compra_ultimo_preco();
drop function if exists public.compra_preco_anterior();
drop function if exists public.produto_custo_origem();
drop function if exists public.custo_aplicavel_tipo(uuid);
drop function if exists public.custo_aplicavel(uuid);
drop function if exists public.financeiro_core_liberada(uuid);

-- KEPT on purpose (data): fechamento_custos, compra_impactos, ingredients.ultimo_preco/_em,
-- products.custo_origem, compras_mercadoria.preco_anterior, product_sales_log.custo_tipo.
commit;
