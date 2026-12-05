-- Homologation build 47 (Rick, 05/12/2026 10:40): "o app tem que fazer isso sozinho".
-- Rick 15:03: "custo calculado por proporção histórica ou pelos produtos é uma estimativa, não um
-- custo apurado". Three results, never mixed:
--   Lucro apurado     = every sale with its real cost and every expense confirmed (resultados.apurado);
--   Lucro estimado    = a cost unknown, calculated from the seller's OWN history (resultados.estimado);
--   Lucro não apurado = nothing of his to calculate from (both null).
-- The real cost of a sale always comes first; only sales without one get the automatic cost:
--   1. his cost ÷ price over the last 90 days of tapped sales that carry a frozen cost (≥ 10 sales);
--   2. otherwise his active products' registered cost ÷ sale price;
--   3. with neither (no product has a cost), it stays "não apurado" — there is nothing to compute from.
-- Build 47 compatibility: apurado stays null and status stays "incompleto" whenever a cost was
-- estimated, so the build-47 Dashboard keeps "Lucro não apurado" and Finanças/Relatório show the
-- value with their "Estimado" seal — an estimate is never shown as a definitive profit.
-- The mission keeps its real profit (it can mark a mission "concluído": never on an estimate) and
-- gets the estimate beside it. Nothing historical is written: read-only functions only.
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
  v_banco numeric := coalesce((f ->> 'vendas_banco')::numeric, 0);
  v_conf numeric := coalesce((f -> 'despesas_pendentes' ->> 'a_confirmar')::numeric, 0);
  v_auto jsonb; v_custo numeric; v_est numeric; r jsonb; v_falta jsonb := '[]'::jsonb; x jsonb;
begin
  if v_sem <= 0 then
    return f || jsonb_build_object('lucro_status', case when (f -> 'resultados' ->> 'apurado') is not null then 'apurado'
                                                        when (f -> 'resultados' -> 'estimado' ->> 'valor') is not null then 'estimado'
                                                        else 'nao_apurado' end);
  end if;
  v_auto := public.custo_automatico_de(p_user, p_ate);
  if v_auto is null then return f || jsonb_build_object('lucro_status', 'nao_apurado'); end if;

  -- real figures untouched (cmv, lucro_operacional, faturamento_sem_custo, status, apurado = null);
  -- the estimate goes where every screen already reads an estimate
  v_custo := round(v_sem * (v_auto ->> 'fator')::numeric, 2);
  -- the bank sales were added to revenue only (not to the operating profit) by the bank layer
  v_est := round((f ->> 'lucro_operacional')::numeric + v_banco - v_custo, 2);
  r := f -> 'resultados';
  for x in select * from jsonb_array_elements(coalesce(r -> 'falta', '[]'::jsonb)) loop
    v_falta := v_falta || case when x ->> 'tipo' = 'vendas_sem_custo'
                               then x || jsonb_build_object('como', 'custo estimado pelo histórico', 'estimado', v_custo)
                               else x end;
  end loop;

  return f || jsonb_build_object(
    'lucro_status', 'estimado',
    'custo_automatico', v_auto || jsonb_build_object('valor', v_custo, 'sobre', v_sem, 'banco', v_banco),
    'custos_vendidos', coalesce(f -> 'custos_vendidos', '{}'::jsonb) || jsonb_build_object('automatico', v_custo),
    'resultados', case when r is null then null else r || jsonb_build_object(
      'apurado', null,
      'estimado', jsonb_build_object('valor', v_est, 'minimo', round(v_est - v_conf, 2),
                                     'cmv_estimado', round(coalesce((f -> 'custos_vendidos' ->> 'estimativa')::numeric, 0) + v_custo, 2)),
      'falta', v_falta) end);
end $function$;
revoke all on function public.financeiro_periodo_de(uuid, date, date) from public, anon, authenticated;

-- 3. the profit mission: lucro_feito stays the real profit (and only it can conclude a mission);
--    the estimate and which of the three it is come beside it.
create or replace function public.objetivo_lucro_meta_dia(p_user uuid, p_dia date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  o objetivos_lucro%rowtype;
  v_dias int; v_lucro_antes numeric; v_sem_custo numeric := 0; v_restante numeric;
  v_tem_plano boolean; v_hoje jsonb; v_trabalha boolean := true; v_peso numeric := 0; v_soma numeric := 0;
  v_dias_plano_rest int := 0; v_plan_unid_antes numeric := 0; v_plan_lucro_antes numeric; v_ritmo text;
  v_preco numeric; v_margem numeric; v_fonte_margem text := 'historico'; v_hist jsonb; v_desp_dia numeric := 0;
  v_dias_rest int; v_desp_prev numeric; v_fat_total numeric; v_faturar numeric; v_unid_meta numeric;
  v_horas numeric; v_faltam jsonb := '[]'::jsonb; v_periodo jsonb; v_extra numeric;
begin
  select * into o from objetivos_lucro
   where user_id = p_user and status = 'ativo' and p_dia between inicio and fim
   order by criado_em desc limit 1;
  if not found or coalesce(o.lucro_unid, 0) <= 0 then return null; end if;

  select coalesce(sum(x.lucro), 0), count(*) filter (where x.vendido > 0)
    into v_lucro_antes, v_dias
    from public.objetivo_lucro_dias(o.id, p_dia - 1) x where x.d < p_dia;
  if p_dia > o.inicio then
    v_periodo := public.financeiro_periodo_de(p_user, o.inicio, p_dia - 1);
    v_sem_custo := coalesce((v_periodo ->> 'faturamento_sem_custo')::numeric, 0);
    -- what the sales without a real cost add at the seller's own margin (estimate, never in lucro_feito)
    v_extra := case when v_periodo ? 'custo_automatico'
                    then (v_periodo -> 'custo_automatico' ->> 'sobre')::numeric - (v_periodo -> 'custo_automatico' ->> 'valor')::numeric end;
  end if;

  v_restante := o.alvo - v_lucro_antes;
  if v_restante <= 0 then return null; end if;
  v_preco := o.custo_unid + o.lucro_unid;

  -- the real margin and expenses (same Core, last 60 / 30 days before today)
  v_hist := public.financeiro_periodo_de(p_user, p_dia - 60, p_dia - 1);
  v_margem := (v_hist ->> 'margem_vendas_com_custo')::numeric / 100;
  if v_margem is null or v_margem <= 0 or coalesce((v_hist ->> 'faturamento_com_custo')::numeric, 0) < 100 then
    v_margem := o.lucro_unid / nullif(v_preco, 0);
    v_fonte_margem := 'missao';
    v_faltam := v_faltam || to_jsonb('historico de vendas com custo'::text);
  end if;
  select coalesce((public.despesas_conciliadas_de(p_user, p_dia - 30, p_dia - 1) ->> 'total')::numeric, 0)
         / nullif(count(distinct cs.date), 0)
    into v_desp_dia
    from public.challenge_sessions cs where cs.user_id = p_user and cs.date between p_dia - 30 and p_dia - 1 and cs.ended_at is not null;
  v_desp_dia := coalesce(v_desp_dia, 0);

  v_tem_plano := o.plano is not null and jsonb_typeof(o.plano) = 'array' and jsonb_array_length(o.plano) > 0;
  if v_tem_plano then
    select x into v_hoje from jsonb_array_elements(o.plano) x where x ->> 'd' = p_dia::text limit 1;
    v_trabalha := coalesce((v_hoje ->> 't')::boolean, false);
    v_peso := coalesce((v_hoje ->> 'u')::numeric, 0);
    select coalesce(sum((x ->> 'u')::numeric), 0), count(*) into v_soma, v_dias_plano_rest
      from jsonb_array_elements(o.plano) x where (x ->> 'd')::date >= p_dia and coalesce((x ->> 't')::boolean, false);
    select coalesce(sum((x ->> 'u')::numeric), 0) into v_plan_unid_antes
      from jsonb_array_elements(o.plano) x where (x ->> 'd')::date < p_dia and coalesce((x ->> 't')::boolean, false);
    v_plan_lucro_antes := v_plan_unid_antes * o.lucro_unid;
    v_ritmo := case when v_lucro_antes >= v_plan_lucro_antes + greatest(20, o.lucro_unid * 3) then 'adiantado'
                    when v_lucro_antes < v_plan_lucro_antes - greatest(20, o.lucro_unid * 3) then 'atrasado'
                    else 'no_plano' end;
    v_dias_rest := greatest(v_dias_plano_rest, 1);
  else
    v_dias_rest := greatest(1, o.dias_trabalho - v_dias);
  end if;

  v_desp_prev := round(v_desp_dia * v_dias_rest, 2);
  v_fat_total := (v_restante + v_desp_prev) / v_margem;
  if v_tem_plano and v_trabalha and v_soma > 0 then v_faturar := v_fat_total * v_peso / v_soma;
  else v_faturar := v_fat_total / v_dias_rest; end if;
  v_unid_meta := greatest(1, ceil(v_faturar / nullif(v_preco, 0)));

  select count(*) into v_horas from public.hourly_goal_blocks b join public.daily_goal_plans p on p.id = b.plan_id
   where p.user_id = p_user and p.date = p_dia;
  if v_horas = 0 then v_horas := null; end if;
  if v_sem_custo > 0 then v_faltam := v_faltam || to_jsonb('custo de ' || to_char(v_sem_custo, 'FM999G999D00') || ' vendidos'); end if;

  return jsonb_build_object(
    'id', o.id, 'alvo', o.alvo, 'fim', o.fim,
    'lucro_feito', round(v_lucro_antes, 2), 'lucro_apurado', v_sem_custo = 0, 'vendido_sem_custo', round(v_sem_custo, 2),
    'lucro_status', case when v_sem_custo = 0 then 'apurado' when v_extra is not null then 'estimado' else 'nao_apurado' end,
    'lucro_estimado', case when v_sem_custo > 0 and v_extra is not null then round(v_lucro_antes + v_extra, 2) end,
    'precisa_lucro', round(v_faturar * v_margem, 2),
    'unid_meta', v_unid_meta, 'faturar', round(v_faturar, 2), 'faturar_total', round(v_fat_total, 2),
    -- contribution margin (price − cost of the product), NOT the net margin: expenses are separate
    'margem_contribuicao', round(v_margem * 100, 1), 'margem_fonte', v_fonte_margem,
    'despesas_previstas', v_desp_prev, 'dias_restantes', v_dias_rest,
    'horas', v_horas, 'por_hora', case when v_horas is not null then round(v_faturar / v_horas, 2) end,
    'faltam_dados', v_faltam,
    'produto', o.analise ->> 'produto_nome',
    'trabalha', v_trabalha, 'ritmo', v_ritmo,
    'atraso', case when v_tem_plano then round(v_lucro_antes - v_plan_lucro_antes, 2) end,
    'dia', p_dia - o.inicio + 1, 'dias_periodo', o.fim - o.inicio + 1,
    'dias_plano_restantes', case when v_tem_plano then v_dias_plano_rest end
  );
end $function$;
revoke all on function public.objetivo_lucro_meta_dia(uuid, date) from public, anon, authenticated;
