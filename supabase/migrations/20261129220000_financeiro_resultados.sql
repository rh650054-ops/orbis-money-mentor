-- ============================================================================================
-- VANT Financial Core, E6 (Rick, 29/11/2026): three results, never mixed.
--
--   apurado   the operating profit, only when nothing is missing: every sale has its frozen cost
--             and no bank expense waits for an answer. Otherwise null (never a provisional number).
--   estimado  the same formula with what is missing estimated and said: the cost of sales without
--             cost at the margin of the sales with cost; a bank expense still to confirm is left
--             out of "valor" and taken in "minimo" (the range). With no sale with cost to compare,
--             there is no estimate (null): unknown is never zero.
--   caixa     money: what was received (Pix, cash, card registered at the sale and debts received
--             later) minus the operating payments (expenses counted + purchases of merchandise,
--             each once, E5). Purchases are here and never in the profit.
--
-- Plus a check, when the daily stock photos exist for the day before the period and its last day
-- (both complete): CMV by stock = opening stock + purchases into stock − closing stock.
--
-- The base result keeps its logic: financeiro_periodo_de is renamed financeiro_periodo_base_de and
-- the new financeiro_periodo_de adds the "resultados" block. Every caller (financeiro_mes_de,
-- financeiro_periodo, financeiro_mes) gets it without change. Read-only; nothing is written.
-- Rollback: drop the new function and rename the base back.
-- ============================================================================================

alter function public.financeiro_periodo_de(uuid, date, date) rename to financeiro_periodo_base_de;
revoke all on function public.financeiro_periodo_base_de(uuid, date, date) from public, anon, authenticated;

create or replace function public.financeiro_periodo_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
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
  -- cost of the sales without cost, at the margin of the sales with cost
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

  -- money received in the period (registered at the sale, by the DEFCON day) and debts received later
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

  -- check by the stock photos (only with both photos complete)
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
end $$;
revoke all on function public.financeiro_periodo_de(uuid, date, date) from public, anon, authenticated;
