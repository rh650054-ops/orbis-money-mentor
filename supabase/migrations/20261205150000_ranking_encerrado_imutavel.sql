-- ============================================================================================
-- A closed competition never changes; the money keeps flowing (Rick, 05/12/2026, build 47).
--
-- Competitive closing ≠ financial closing. The reconciliation (banco_reconciliar) is NOT touched: a late
-- receipt, a paid debt (FAT-01) or a bank sale keeps updating the seller's days, cash flow and finance.
-- What a closed competition protects is the competition:
--   * premio_fechamento of a homologated period was already never rewritten (premio_congelar);
--   * ranking_dia_cache was already frozen up to ranking_congelado_ate() (last homologated period);
--   * the gap fixed here: ranking_atualizar recomputed the MONTH total of the leaderboard live, so a
--     homologated day could still move the monthly ranking. Now a day up to ranking_congelado_ate()
--     counts with its frozen cache value; open days count live as before.
-- Provisional periods (frozen, not homologated) keep their 7-day re-check by design (premio_reavaliar).
-- No row is rewritten by this migration (it changes how future totals are computed).
-- Rollback: re-run ranking_atualizar from 20261115210000_ranking_cache_na_hora.sql.
-- ============================================================================================

create or replace function public.ranking_atualizar(p_user uuid, p_mes text)
returns void language plpgsql security definer set search_path = public as $$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_de date := (p_mes || '-01')::date;
  v_ate date := ((p_mes || '-01')::date + interval '1 month' - interval '1 day')::date;
  v_congelado date := coalesce(public.ranking_congelado_ate(), date '1900-01-01');
begin
  with r as (
    select x.dia, coalesce(x.valor, 0) as valor, coalesce(x.pelo_banco, false) as pelo_banco
      from public.ranking_valor_dias(v_de, v_ate, p_user) x
     where x.dia is not null
  ),
  cache as (
    insert into public.ranking_dia_cache (user_id, dia, valor, pelo_banco, atualizado_em)
    select p_user, r.dia, r.valor, r.pelo_banco, now() from r
     where r.dia < hoje and r.dia > v_congelado
    on conflict (user_id, dia) do update
      set valor = excluded.valor, pelo_banco = excluded.pelo_banco, atualizado_em = now()
      where public.ranking_dia_cache.valor is distinct from excluded.valor
         or public.ranking_dia_cache.pelo_banco is distinct from excluded.pelo_banco
  ),  -- a data-modifying CTE always runs, even when the update below changes nothing
  -- 05/12: a homologated day counts with its frozen value (the competition is closed); open days live
  t as (
    select coalesce(sum(case when r.dia <= v_congelado
                             then coalesce((select c.valor from public.ranking_dia_cache c where c.user_id = p_user and c.dia = r.dia), r.valor)
                             else r.valor end), 0)::numeric as total
      from r
  )
  update public.leaderboard_stats ls
     set faturamento_total_mes = t.total
    from t
   where ls.user_id = p_user and ls.mes_referencia = p_mes
     and ls.faturamento_total_mes is distinct from t.total;
end $$;
