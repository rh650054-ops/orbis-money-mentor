-- ============================================================================================
-- Reconciliation never rewrites a closed period (Rick, 05/12/2026, homologation build 47).
--
-- Found on 05/12: after a weekly / monthly prize period was frozen, the nightly reconciliation (window of
-- 6 days) still rewrote day rows inside it (Nov: 25 day rows of 21 accounts after the monthly freeze;
-- weeks 16–22/11 and 23–29/11: 16 and 13 rows; none of a prize winner; the frozen prize values in
-- premio_fechamento never changed). From now on a day inside a frozen period is skipped. Nothing past
-- is corrected (no retroactive change without Rick's authorization). Everything else is unchanged
-- (body of 20261204170000_fat01_recebimento_venda_anterior.sql + the one condition).
-- Rollback: re-run banco_reconciliar from 20261204170000_fat01_recebimento_venda_anterior.sql.
-- ============================================================================================

create or replace function public.banco_reconciliar(p_user uuid, p_desde date)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r record; e record;
  v_lanc numeric; v_teto numeric; v_exced numeric; v_rec numeric;
  v_base numeric; v_excesso numeric; v_dtap numeric; v_duplicado numeric; v_extra numeric; v_ok boolean;
  v_card numeric; v_pix numeric; v_debt numeric;
  v_plan uuid; v_tot numeric;
  v_ligou date;
  n integer := 0; meses text[] := '{}'; m text;
begin
  if not (public.orbis_pro_ativo(p_user) or public.open_finance_teste(p_user)) then return 0; end if;
  select min((bc.created_at at time zone 'America/Sao_Paulo')::date) into v_ligou
    from public.bank_connections bc where bc.user_id = p_user;
  if v_ligou is null then return 0; end if;

  for r in
    select ds.id, ds.date,
           coalesce(ds.cash_sales, 0) as din, coalesce(ds.card_sales, 0) as card,
           coalesce(ds.pix_sales, 0) as pix, coalesce(ds.total_debt, 0) as debt,
           coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0) as vend
      from public.daily_sales ds
     where ds.user_id = p_user
       and ds.date between greatest(coalesce(p_desde, hoje - 6), public.ranking_banco_desde(), v_ligou) and hoje - 1
       and not ds.pix_manual
       -- 05/12 (Rick): a closed period is never rewritten — a day inside a weekly or monthly prize period
       -- already frozen (premio_fechamento.congelado_em) keeps its numbers; the history stays as it was
       and not exists (select 1 from public.premio_fechamento pf
                         where ds.date between pf.inicio and pf.fim and pf.congelado_em is not null)
       and exists (select 1 from public.challenge_sessions cs where cs.user_id = p_user and cs.date = ds.date and cs.ended_at is not null)
       and exists (select 1 from public.bank_connections c
                    where c.user_id = p_user and coalesce(c.status, '') <> 'deleted'
                      and c.leitura_ok_em >= (((ds.date + 1)::timestamp) at time zone 'America/Sao_Paulo'))
  loop
    select coalesce(sum(x.pix), 0) as pix, coalesce(sum(x.maquininha), 0) as maq
      into e from public.banco_entradas_por_dia(p_user, r.date, r.date) x;

    v_lanc := public.banco_lancado_dia(p_user, r.date);
    if v_lanc <= 0 then v_lanc := r.vend; end if;
    v_ok := exists (select 1 from public.banco_excesso_ok o where o.user_id = p_user and o.dia = r.date);
    if r.date >= public.faturamento_regra_desde() then
      -- 04/12 (Rick): a sale the bank found counts, even if it was never tapped. What does NOT count:
      --  * the money the seller moved from Pix/card to cash ("Ajustar dinheiro"): the bank still shows
      --    it as Pix, but it is the same sale already counted as cash (it inflated 37 days);
      --  * bank money above the usual tolerance (R$ 500) until the seller confirms it was sales:
      --    it waits in banco_excedente_dia (visible, never lost). Confirming never re-counts the
      --    moved cash.
      v_base := greatest(v_lanc - r.din, 0);
      v_excesso := greatest(e.pix + e.maq - v_base, 0);
      select coalesce(sum(ds.amount), 0) into v_dtap
        from public.challenge_sessions cs join public.defcon_sales ds on ds.session_id = cs.id and not coalesce(ds.late, false) and ds.method = 'dinheiro'
       where cs.user_id = p_user and cs.date = r.date;
      v_duplicado := least(v_excesso, greatest(r.din - v_dtap, 0));
      v_extra := case when v_ok then v_excesso - v_duplicado else least(v_excesso - v_duplicado, 500) end;
      v_teto := v_base + v_extra;
    else
      v_teto := case when v_ok then null else greatest(v_lanc - r.din, 0) + 500 end;
    end if;
    v_card := round(case when v_teto is null then e.maq else least(e.maq, v_teto) end, 2);
    v_pix  := round(case when v_teto is null then e.pix else least(e.pix, greatest(v_teto - v_card, 0)) end, 2);
    v_debt := round(greatest(v_lanc - r.din - v_card - v_pix, 0), 2);
    -- FAT-01 (04/12): a proven payment of this day's sale that arrived later lowers what was missing
    -- (it is not a sale of the day it arrived: banco_entradas_detalhe leaves it out there)
    select coalesce(sum(v.valor), 0) into v_rec
      from public.banco_recebimentos_vinculados(p_user, r.date + 1, hoje) v where v.dia_venda = r.date;
    if v_rec > 0 and v_debt > 0 then
      v_pix := round(v_pix + least(v_rec, v_debt), 2);
      v_debt := round(v_debt - least(v_rec, v_debt), 2);
    end if;

    if r.date >= public.faturamento_regra_desde() then
      v_exced := round(greatest(v_excesso - v_duplicado - v_extra, 0), 2);
      if v_exced > 0 then
        insert into public.banco_excedente_dia (user_id, dia, valor, atualizado_em) values (p_user, r.date, v_exced, now())
        on conflict (user_id, dia) do update set valor = excluded.valor, atualizado_em = now()
        where banco_excedente_dia.valor is distinct from excluded.valor;
      else
        delete from public.banco_excedente_dia where user_id = p_user and dia = r.date;
      end if;
    end if;

    if abs(v_card - r.card) < 0.005 and abs(v_pix - r.pix) < 0.005 and abs(v_debt - r.debt) < 0.005 then
      continue;
    end if;

    update public.daily_sales
       set card_sales = v_card, pix_sales = v_pix, total_debt = v_debt,
           total_profit = round(r.din + v_card + v_pix, 2),
           unpaid_sales = case when v_debt > 0 then 1 else 0 end,
           updated_at = now()
     where id = r.id;

    select p.id into v_plan from public.daily_goal_plans p where p.user_id = p_user and p.date = r.date limit 1;
    if v_plan is not null then
      select sum(coalesce(b.valor_dinheiro, 0) + coalesce(b.valor_cartao, 0) + coalesce(b.valor_pix, 0) + coalesce(b.valor_calote, 0))
        into v_tot from public.hourly_goal_blocks b where b.plan_id = v_plan;
      if coalesce(v_tot, 0) > 0 then
        update public.hourly_goal_blocks b
           set valor_dinheiro = round(r.din * s.parte, 2),
               valor_cartao   = round(v_card * s.parte, 2),
               valor_pix      = round(v_pix * s.parte, 2),
               valor_calote   = round(v_debt * s.parte, 2),
               achieved_amount = round((r.din + v_card + v_pix + v_debt) * s.parte, 2)
          from (select hb.id,
                       (coalesce(hb.valor_dinheiro, 0) + coalesce(hb.valor_cartao, 0) + coalesce(hb.valor_pix, 0) + coalesce(hb.valor_calote, 0)) / v_tot as parte
                  from public.hourly_goal_blocks hb where hb.plan_id = v_plan) s
         where b.id = s.id;
      end if;
    end if;

    n := n + 1;
    m := to_char(r.date, 'YYYY-MM');
    if not (m = any(meses)) then meses := meses || m; end if;
  end loop;

  foreach m in array meses loop
    perform public.ranking_atualizar(p_user, m);
    perform public.recalculate_ranking_positions(m);
  end loop;
  return n;
end $function$;
revoke all on function public.banco_reconciliar(uuid, date) from public, anon, authenticated;
