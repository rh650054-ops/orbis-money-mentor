-- ============================================================================================
-- Homologation build 46 — ONE revenue rule and ONE profit rule (Rick, 05/12/2026, P0-1).
--
-- Revenue = sales tapped (DEFCON, Quick, Vender) + legitimate sales found by the bank under the
-- approved reconciliation (#437/#438/#439: banco_reconciliar, FAT-01, tolerance, cash moved to Pix,
-- personal transfers). The bank sale is the part of the reconciled day (daily_sales: caiu + faltou)
-- above what was tapped; it has no product, so its cost is UNKNOWN. Counted once: a tapped sale
-- later seen by the bank never adds again; receipts of older sales are not new revenue (FAT-01).
-- Profit = revenue − cost frozen on each sale − applicable expenses. Unknown cost is never zero:
-- with any sale without cost the profit is "not measured" (apurado null) and no estimate is made.
--
-- Changes (no historical row is written or deleted by this migration):
--  1. vendas_banco_extras_de(user, de, ate): the bank sales per day (only reconciled days, from
--     faturamento_regra_desde() = 04/12/2026; read-only).
--  2. financeiro_periodo_de: the Financial Core adds them to faturamento and to faturamento_sem_custo;
--     with any of them the period is "incompleto", apurado and estimado are null. The previous body
--     is kept as financeiro_periodo_calotes_de (identical). Release of the Core is unchanged.
--  3. objetivo_lucro_dias / objetivo_lucro_meta_dia: the mission uses the same definitions
--     (frozen cost per sale, unknown cost = no profit, expenses of the period once) and computes
--     the revenue still needed from the real contribution margin and the expenses still expected.
--  4. "Reiniciar o dia": deleting a DEFCON session takes its sales with it (each one copied to the
--     undo audit defcon_vendas_desfeitas, restorable by an admin with defcon_venda_restaurar).
--     No more orphan sales counted by the Core and not by the Dashboard. Old clients included.
-- Rollback: drop trigger challenge_sessions_leva_vendas; re-run financeiro_periodo_de from
-- 20261129230000_calotes.sql and objetivo_lucro_dias / objetivo_lucro_meta_dia from
-- 20261102060000_missao_lucro_real.sql / 20261028120000_objetivo_lucro_molda_meta.sql.
-- ============================================================================================

-- 1. bank sales of each reconciled day ------------------------------------------------------------
create or replace function public.vendas_banco_extras_de(p_user uuid, p_de date, p_ate date)
returns table(dia date, valor numeric)
language sql stable security definer set search_path to 'public' as $$
  with dias as (
    select ds.date as d, sum(coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0)) as reconciliado
      from public.daily_sales ds
     where ds.user_id = p_user
       and ds.date between greatest(p_de, public.faturamento_regra_desde()) and least(p_ate, (now() at time zone 'America/Sao_Paulo')::date - 1)
       and not coalesce(ds.pix_manual, false)
       -- only a day the reconciliation reads: a closed Foco and a bank read after the day
       and exists (select 1 from public.challenge_sessions cs where cs.user_id = p_user and cs.date = ds.date and cs.ended_at is not null)
       and exists (select 1 from public.bank_connections c
                    where c.user_id = p_user and coalesce(c.status, '') <> 'deleted'
                      and c.leitura_ok_em >= (((ds.date + 1)::timestamp) at time zone 'America/Sao_Paulo'))
     group by ds.date
  ),
  tocado as (   -- the Core's own definition of a tapped sale (non-late, no tip) + session adjustments
    select coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                    (s.created_at at time zone 'America/Sao_Paulo')::date) as d, s.amount as v
      from public.defcon_sales s
     where s.user_id = p_user and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
       and s.created_at >= (p_de - 1)::timestamp at time zone 'America/Sao_Paulo'
       and s.created_at <  (p_ate + 2)::timestamp at time zone 'America/Sao_Paulo'
    union all
    select cs.date, j.dinheiro + j.cartao + j.pix + j.calote + j.extra
      from public.defcon_ajustes j join public.challenge_sessions cs on cs.id = j.session_id
     where j.user_id = p_user and cs.date between p_de and p_ate
  ),
  t as (select d, sum(v) as v from tocado group by d)
  select dias.d, round(dias.reconciliado - coalesce(t.v, 0), 2)
    from dias left join t on t.d = dias.d
   where dias.reconciliado - coalesce(t.v, 0) >= 0.01
$$;
revoke all on function public.vendas_banco_extras_de(uuid, date, date) from public, anon, authenticated;

-- 2. the Financial Core with the bank sales ---------------------------------------------------------
-- 2a. the previous body, unchanged, under its own name
create or replace function public.financeiro_periodo_calotes_de(p_user uuid, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare f jsonb := public.financeiro_periodo_e6_de(p_user, p_de, p_ate); c jsonb := public.calotes_periodo_de(p_user, p_de, p_ate);
        r jsonb := f -> 'resultados'; v_aj numeric; v_est jsonb; v_cx jsonb;
begin
  v_aj := (c ->> 'recuperado')::numeric - (c ->> 'perdas')::numeric;
  v_est := r -> 'estimado';
  if v_est ->> 'valor' is not null then
    v_est := v_est || jsonb_build_object('valor', round((v_est ->> 'valor')::numeric + v_aj, 2), 'minimo', round((v_est ->> 'minimo')::numeric + v_aj, 2));
  end if;
  v_cx := r -> 'caixa';
  v_cx := v_cx || jsonb_build_object(
    'recebido', round((v_cx ->> 'recebido')::numeric - (c ->> 'nao_recebido_no_dia')::numeric + (c ->> 'recebido')::numeric, 2),
    'valor', round((v_cx ->> 'valor')::numeric - (c ->> 'nao_recebido_no_dia')::numeric + (c ->> 'recebido')::numeric, 2),
    'recebido_depois', (c ->> 'recebido')::numeric);
  return f || jsonb_build_object(
    'a_receber', (c ->> 'pendente_do_periodo')::numeric,
    'lucro_operacional', round((f ->> 'lucro_operacional')::numeric + v_aj, 2),
    'calotes', c,
    'despesas_categorias', coalesce(public.despesas_conciliadas_de(p_user, p_de, p_ate) -> 'por_categoria', '[]'::jsonb),
    'resultados', r || jsonb_build_object(
      'apurado', case when r ->> 'apurado' is not null then round((r ->> 'apurado')::numeric + v_aj, 2) end,
      'estimado', v_est, 'caixa', v_cx));
end $function$;
revoke all on function public.financeiro_periodo_calotes_de(uuid, date, date) from public, anon, authenticated;

-- 2b. the public entry point: + bank sales (cost unknown)
create or replace function public.financeiro_periodo_de(p_user uuid, p_de date, p_ate date)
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
  -- one "vendas sem custo" line with the bank sales inside (never an estimate for them)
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
revoke all on function public.financeiro_periodo_de(uuid, date, date) from public, anon, authenticated;

-- 3. the profit mission on the same rule -----------------------------------------------------------
-- Per day: (tapped sales WITH a frozen cost − that cost) − the day's expenses (Raio-X, each once).
-- Sales without cost and bank sales add revenue but no profit (unknown ≠ zero). Today too (no
-- estimate by the recipe any more). Columns unchanged.
create or replace function public.objetivo_lucro_dias(p_obj uuid, p_ate date)
returns table(d date, unid numeric, vendido numeric, lucro numeric, fechado boolean)
language sql stable security definer set search_path to 'public' as $function$
  with o as (select * from public.objetivos_lucro where id = p_obj),
  hoje as (select (now() at time zone 'America/Sao_Paulo')::date as d),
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
           coalesce(sum(vs.amount - c.cmv) filter (where c.cmv is not null), 0) as margem
      from vs left join custo c on c.defcon_sale_id = vs.id
     group by vs.d
  ),
  banco as (select e.dia as d, e.valor from o, public.vendas_banco_extras_de(o.user_id, o.inicio, least(p_ate, o.fim)) e),
  dias as (select d from vd union select d from banco)
  select dias.d,
         coalesce(vd.unid, 0),
         round(coalesce(vd.vendido, 0) + coalesce(banco.valor, 0), 2),
         round(coalesce(vd.margem, 0) - coalesce((public.despesas_conciliadas_de(o.user_id, dias.d, dias.d) ->> 'total')::numeric, 0), 2),
         dias.d < (select d from hoje)
    from dias cross join o
    left join vd on vd.d = dias.d
    left join banco on banco.d = dias.d
$function$;

-- What the mission still needs, from the Core's own numbers:
--   lucro_feito  = sum of objetivo_lucro_dias before today (measured part only)
--   margem       = real CONTRIBUTION margin (price − frozen cost; not the net margin) of the last 60 days;
--                  without history, the mission's own unit margin
--   despesas     = expenses per worked day of the last 30 days × work days still planned
--                  (only future days: past expenses are already inside lucro_feito — never twice)
--   faturar      = (alvo − lucro_feito + despesas) ÷ margem, spread over the planned days
--   por_hora     = today's revenue ÷ today's planned hours, when the DEFCON plan has them
create or replace function public.objetivo_lucro_meta_dia(p_user uuid, p_dia date)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  o objetivos_lucro%rowtype;
  v_dias int; v_lucro_antes numeric; v_sem_custo numeric := 0; v_restante numeric;
  v_tem_plano boolean; v_hoje jsonb; v_trabalha boolean := true; v_peso numeric := 0; v_soma numeric := 0;
  v_dias_plano_rest int := 0; v_plan_unid_antes numeric := 0; v_plan_lucro_antes numeric; v_ritmo text;
  v_preco numeric; v_margem numeric; v_fonte_margem text := 'historico'; v_hist jsonb; v_desp_dia numeric := 0;
  v_dias_rest int; v_desp_prev numeric; v_fat_total numeric; v_faturar numeric; v_unid_meta numeric;
  v_horas numeric; v_faltam jsonb := '[]'::jsonb;
begin
  select * into o from objetivos_lucro
   where user_id = p_user and status = 'ativo' and p_dia between inicio and fim
   order by criado_em desc limit 1;
  if not found or coalesce(o.lucro_unid, 0) <= 0 then return null; end if;

  select coalesce(sum(x.lucro), 0), count(*) filter (where x.vendido > 0)
    into v_lucro_antes, v_dias
    from public.objetivo_lucro_dias(o.id, p_dia - 1) x where x.d < p_dia;
  if p_dia > o.inicio then
    v_sem_custo := coalesce((public.financeiro_periodo_de(p_user, o.inicio, p_dia - 1) ->> 'faturamento_sem_custo')::numeric, 0);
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

-- 4. "Reiniciar o dia" leaves no orphan sale ---------------------------------------------------------
-- AFTER the session row is gone (C0 already archived it and counted what it left): its sales go
-- through the undo audit (defcon_sales_desfeita copies each one; the stock trigger returns stock).
-- Wiping a whole account is not a restart: nothing to do there (the cascade handles it).
create or replace function public.challenge_sessions_leva_vendas() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_ctx text;
begin
  get diagnostics v_ctx = pg_context;
  if v_ctx ~ '(apagar_dados_do_usuario|conta_teste_zerar)' then return old; end if;
  if not exists (select 1 from auth.users a where a.id = old.user_id) then return old; end if;
  delete from public.defcon_sales where session_id = old.id;
  return old;
end $$;
revoke all on function public.challenge_sessions_leva_vendas() from public, anon, authenticated;

drop trigger if exists challenge_sessions_leva_vendas on public.challenge_sessions;
create trigger challenge_sessions_leva_vendas after delete on public.challenge_sessions
  for each row execute function public.challenge_sessions_leva_vendas();

-- 3b. the mission screen gets what the target is made of (unchanged otherwise)
create or replace function public.objetivo_lucro_atual()
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  u uuid := auth.uid();
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  o objetivos_lucro%rowtype;
  v_valor_antes numeric; v_unid_antes numeric; v_dias_antes int;
  v_valor_hoje numeric; v_unid_hoje numeric;
  v_lucro_antes numeric; v_lucro_hoje numeric; v_lucro numeric;
  v_dias jsonb; m jsonb; v_trabalha boolean;
begin
  if u is null then return null; end if;
  select * into o from objetivos_lucro
  where user_id = u and (status = 'ativo' or (status = 'concluido' and fim >= hoje - 3)
                         or (status = 'encerrado' and fim between hoje - 3 and hoje - 1))
  order by (status = 'ativo') desc, criado_em desc limit 1;
  if not found then return null; end if;

  select coalesce(sum(x.vendido) filter (where x.d < hoje), 0), coalesce(sum(x.unid) filter (where x.d < hoje), 0),
         count(*) filter (where x.d < hoje and x.vendido > 0),
         coalesce(sum(x.vendido) filter (where x.d = hoje), 0), coalesce(sum(x.unid) filter (where x.d = hoje), 0),
         coalesce(sum(x.lucro) filter (where x.d < hoje), 0), coalesce(sum(x.lucro) filter (where x.d = hoje), 0),
         coalesce(jsonb_agg(jsonb_build_object('dia', x.d, 'unid', x.unid, 'lucro', x.lucro, 'real', x.fechado) order by x.d), '[]'::jsonb)
    into v_valor_antes, v_unid_antes, v_dias_antes, v_valor_hoje, v_unid_hoje, v_lucro_antes, v_lucro_hoje, v_dias
    from public.objetivo_lucro_dias(o.id, least(hoje, o.fim)) x;

  v_lucro := v_lucro_antes + v_lucro_hoje;

  if o.status <> 'ativo' then
    null;
  elsif v_lucro >= o.alvo then
    update objetivos_lucro set status = 'concluido' where id = o.id;
    o.status := 'concluido';
  elsif hoje > o.fim then
    update objetivos_lucro set status = 'encerrado' where id = o.id;
    o.status := 'encerrado';
  end if;

  m := case when o.status = 'ativo' then public.objetivo_lucro_meta_dia(u, hoje) end;
  v_trabalha := coalesce((m ->> 'trabalha')::boolean,
                         (select coalesce((x ->> 't')::boolean, true) from jsonb_array_elements(coalesce(o.plano, '[]'::jsonb)) x where x ->> 'd' = hoje::text limit 1),
                         true);

  return jsonb_build_object(
    'id', o.id, 'alvo', o.alvo, 'inicio', o.inicio, 'fim', o.fim, 'status', o.status,
    'dias_periodo', o.fim - o.inicio + 1,
    'dia_atual', least(o.fim - o.inicio + 1, hoje - o.inicio + 1),
    'dias_trabalho', o.dias_trabalho, 'dias_trabalhados', v_dias_antes + case when v_valor_hoje > 0 then 1 else 0 end,
    'custo_unid', o.custo_unid, 'lucro_unid', o.lucro_unid,
    'lucro', round(v_lucro, 2), 'vendas', round(v_valor_antes + v_valor_hoje, 2),
    'unidades', v_unid_antes + v_unid_hoje,
    'hoje', jsonb_build_object('precisa', coalesce((m ->> 'precisa_lucro')::numeric, 0), 'unid_meta', (m ->> 'unid_meta')::numeric,
                               'unid', v_unid_hoje, 'lucro', round(v_lucro_hoje, 2),
                               'trabalha', v_trabalha, 'ritmo', m ->> 'ritmo', 'atraso', (m ->> 'atraso')::numeric),
    'meta', m,
    'dias', v_dias,
    'plano', coalesce(o.plano, '[]'::jsonb),
    'calote_fonte', o.calote_fonte,
    'analise', o.analise
  );
end;
$function$;

-- 5. the DEFCON month card (metas_dia.vendido_mes) on the same revenue for accounts released to the Core.
--    Unchanged otherwise (body of 20261105020000_meta_do_dia_com_teto.sql).
create or replace function public.vant_meta_calcular(p_user uuid, p_dia date)
 returns metas_dia
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_meta_mensal numeric; v_horas int; v_dias text[]; v_base numeric;
  v_vendido_mes numeric; v_ritmo numeric; v_amostra int := 0; v_aprendendo boolean := false;
  v_geral numeric; v_do_dia numeric; n_trab int;
  v_hoje_trabalha boolean; v_dias_rest int; v_falta numeric; v_precisa numeric;
  v_status text; v_meta numeric; v_ticket numeric; v_curva jsonb;
  v_cap numeric; v_proj numeric; v_n int; k int; v_extras text[] := '{}'; v_cands text[];
  v_blocos_extra int; v_valor_bloco numeric; v_maximo jsonb; v_chega boolean := false;
  v_dow_nome text := lower(trim(to_char(p_dia, 'day')));
  v_adaptativa boolean := false; v_meta_adapt numeric;
  v_missao jsonb; v_faixa numeric; v_teto numeric;
  r public.metas_dia;
begin
  select coalesce(monthly_goal, 0), least(16, greatest(1, coalesce(goal_hours, 8))),
         coalesce(working_days, '{}'), coalesce(base_daily_goal, 200), coalesce(meta_adaptativa, false)
    into v_meta_mensal, v_horas, v_dias, v_base, v_adaptativa
    from public.profiles where user_id = p_user;
  if v_meta_mensal is null then return null; end if;
  if v_adaptativa and not public.vant_recursos_pro(p_user) then v_adaptativa := false; end if;  -- 25/10: adaptativa é do Pro
  if coalesce(array_length(v_dias, 1), 0) = 0 then v_dias := '{monday,tuesday,wednesday,thursday,friday,saturday}'; end if;

  -- 05/12 (build 46): an account released to the Financial Core sees the month's revenue of the Core
  -- (the same figure as the Dashboard, Finanças and the Relatório); the others keep the daily rows
  if public.financeiro_core_liberada(p_user) and p_dia > date_trunc('month', p_dia)::date then
    v_vendido_mes := coalesce((public.financeiro_periodo_de(p_user, date_trunc('month', p_dia)::date, p_dia - 1) ->> 'faturamento')::numeric, 0);
  else
    select coalesce(sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)), 0) into v_vendido_mes
      from public.daily_sales where user_id = p_user and date >= date_trunc('month', p_dia)::date and date < p_dia;
  end if;

  with trab as (
    select date, coalesce(total_profit, 0) + coalesce(total_debt, 0) as v
      from public.daily_sales
     where user_id = p_user and date < p_dia and date >= p_dia - 56
       and coalesce(total_profit, 0) + coalesce(total_debt, 0) > 0
     order by date desc
  ),
  geral as (select percentile_cont(0.5) within group (order by v) as m from (select v from trab limit 14) t),
  dodia as (select percentile_cont(0.5) within group (order by v) as m, count(*)::int as n
              from (select v from trab where lower(trim(to_char(date, 'day'))) = v_dow_nome limit 6) t)
  select (select count(*) from trab), (select m from geral), (select m from dodia), (select n from dodia)
    into n_trab, v_geral, v_do_dia, v_amostra;

  if coalesce(n_trab, 0) < 1 then
    v_aprendendo := true; v_ritmo := round(greatest(50, v_base) / 10) * 10; v_amostra := 0;
  else
    v_ritmo := case when v_amostra >= 3 then 0.6 * v_do_dia + 0.4 * v_geral
                    when v_amostra > 0 then 0.3 * v_do_dia + 0.7 * v_geral
                    else v_geral end;
    v_ritmo := round(greatest(50, v_ritmo) / 10) * 10;
  end if;

  v_hoje_trabalha := v_dow_nome = any (select lower(x) from unnest(v_dias) x);
  v_dias_rest := greatest(case when v_hoje_trabalha then 1 else 0 end, public.meta_dias_de_trabalho(p_dia, v_dias, v_hoje_trabalha));
  v_falta := greatest(0, v_meta_mensal - v_vendido_mes);
  v_precisa := round((v_falta / greatest(1, v_dias_rest)) / 10) * 10;

  if v_aprendendo then
    v_status := 'aprendendo';
    v_meta := case when v_precisa > 0 then least(v_precisa, round(v_ritmo * 1.3 / 10) * 10) else v_ritmo end;
  elsif v_falta <= 0 or v_precisa <= v_ritmo then v_status := 'folga'; v_meta := v_ritmo;
  elsif v_precisa <= v_ritmo * 1.1 then v_status := 'no_ritmo'; v_meta := v_precisa;
  elsif v_precisa <= v_ritmo * 1.3 then v_status := 'apertado'; v_meta := v_precisa;
  else v_status := 'inviavel'; v_meta := round(v_ritmo * 1.3 / 10) * 10;
  end if;

  -- 25/10: o status acima é a análise (dá ou não dá). A meta que ele VÊ:
  --   padrão     = o que falta do mês ÷ dias de trabalho que faltam (a meta dele, sem trava)
  --   adaptativa = a meta pelo ritmo (acima), com Mínimo · Meta · Turbo
  -- 04/11: the most a day can ask for — 1.3× what he really sells (or his base goal while learning)
  v_teto := round(greatest(50, v_ritmo) * 1.3 / 10) * 10;
  v_meta_adapt := v_meta;
  if not v_adaptativa then
    v_meta := case
      when v_precisa > 0 then least(v_precisa, v_teto)   -- 04/11: never above what he can reach
      when v_meta_mensal > 0 then greatest(10, round(v_meta_mensal
             / greatest(1, public.meta_dias_de_trabalho(date_trunc('month', p_dia)::date, v_dias, true)) / 10) * 10)
      else v_ritmo end;
  end if;

  -- 28/10: missão de lucro ativa → a meta do dia é o faturamento que a missão pede hoje.
  -- Mínimo/Turbo (modo adaptativo) passam a girar em torno dela.
  v_missao := public.objetivo_lucro_meta_dia(p_user, p_dia);
  v_faixa := v_meta_adapt;
  if v_missao is not null then
    v_meta := least(v_teto, ceil((v_missao ->> 'faturar')::numeric / 10) * 10);
    v_faixa := v_meta;
  end if;

  select f.ticket into v_ticket from public.orbis_ficha f where f.user_id = p_user;
  if v_ticket is null or v_ticket <= 0 then
    select round((percentile_cont(0.5) within group (order by x.amount))::numeric, 2) into v_ticket
      from public.defcon_sales x join public.challenge_sessions s on s.id = x.session_id
     where x.user_id = p_user and x.amount > 0 and x.amount <= 5000 and s.date > p_dia - 30;
  end if;

  select coalesce(jsonb_agg(round(media, 2) order by hour_index), '[]'::jsonb) into v_curva
    from (select b.hour_index, avg(coalesce(b.valor_dinheiro, 0) + coalesce(b.valor_cartao, 0) + coalesce(b.valor_pix, 0) + coalesce(b.valor_calote, 0)) as media
            from public.hourly_goal_blocks b join public.daily_goal_plans p on p.id = b.plan_id
           where p.user_id = p_user and p.date >= p_dia - 45 and p.date < p_dia
           group by b.hour_index having count(*) >= 3) c;

  select coalesce(array_agg(d order by media desc nulls last, pref), '{}') into v_cands
    from (
      select n.d, n.pref,
             (select percentile_cont(0.5) within group (order by coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0))
                from public.daily_sales ds
               where ds.user_id = p_user and ds.date < p_dia and ds.date >= p_dia - 84
                 and coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0) > 0
                 and lower(trim(to_char(ds.date, 'day'))) = n.d) as media
        from (values ('saturday', 1), ('friday', 2), ('sunday', 3), ('thursday', 4), ('wednesday', 5), ('tuesday', 6), ('monday', 7)) n(d, pref)
       where not (n.d = any (select lower(x) from unnest(v_dias) x))
    ) q;
  v_blocos_extra := least(2, 14 - v_horas);
  v_valor_bloco := (v_ritmo / v_horas) * 0.6;
  v_cap := round((v_ritmo * 1.3 + v_blocos_extra * v_valor_bloco) / 10) * 10;
  v_cands := v_cands[1:greatest(0, 6 - coalesce(array_length(v_dias, 1), 0))];
  k := 0;
  loop
    v_extras := v_cands[1:k];
    v_n := public.meta_dias_de_trabalho(p_dia, v_dias || v_extras, true);
    v_proj := v_vendido_mes + v_cap * v_n;
    v_chega := v_proj >= v_meta_mensal;
    exit when v_chega or k >= coalesce(array_length(v_cands, 1), 0);
    k := k + 1;
  end loop;
  v_maximo := jsonb_build_object(
    'dias_extra', to_jsonb(v_extras),
    'blocos', v_horas + v_blocos_extra,
    'meta_dia', v_cap,
    'dias_restantes', v_n,
    'projecao', round(v_proj / 100) * 100,
    'pct', least(999, round(100 * v_proj / nullif(v_meta_mensal, 0))),
    'chega', v_chega,
    'vendas_dia', case when v_ticket > 0 then ceil(v_cap / v_ticket) else null end,
    'vendas_hora', case when v_ticket > 0 then round(v_cap / v_ticket / (v_horas + v_blocos_extra), 1) else null end,
    'vendas_dia_realista', case when v_ticket > 0 then ceil(v_ritmo * 1.2 / v_ticket) else null end
  );

  insert into public.metas_dia as m (user_id, dia, ritmo, amostra_dia, precisa_dia, dias_restantes, vendido_mes, meta_mensal, falta_mes,
                                     meta, minimo, turbo, status, mes_viavel, ticket, plano_maximo, curva, calculada_em,
                                     modo, meta_adaptativa, dias_vendidos, missao)
  values (p_user, p_dia, v_ritmo, v_amostra, v_precisa, v_dias_rest, v_vendido_mes, v_meta_mensal, v_falta,
          v_meta, round(v_faixa * 0.8 / 10) * 10, round(v_faixa * 1.2 / 10) * 10, v_status,
          round((v_vendido_mes + v_ritmo * 1.2 * v_dias_rest) / 100) * 100, v_ticket, v_maximo, v_curva, now(),
          case when v_adaptativa then 'adaptativo' else 'padrao' end, v_meta_adapt, coalesce(n_trab, 0), v_missao)
  on conflict (user_id, dia) do update
     set ritmo = excluded.ritmo, amostra_dia = excluded.amostra_dia, precisa_dia = excluded.precisa_dia,
         dias_restantes = excluded.dias_restantes, vendido_mes = excluded.vendido_mes, meta_mensal = excluded.meta_mensal,
         falta_mes = excluded.falta_mes, meta = excluded.meta, minimo = excluded.minimo, turbo = excluded.turbo,
         status = excluded.status, mes_viavel = excluded.mes_viavel, ticket = excluded.ticket,
         plano_maximo = excluded.plano_maximo, curva = excluded.curva, calculada_em = now(),
         modo = excluded.modo, meta_adaptativa = excluded.meta_adaptativa, dias_vendidos = excluded.dias_vendidos,
         missao = excluded.missao
  returning * into r;
  return r;
end $function$;
