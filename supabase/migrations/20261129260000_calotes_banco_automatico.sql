-- ============================================================================================
-- VANT Financial Core (Rick, 29/11/2026 17:27): with Open Finance nobody confirms a receipt by hand.
-- The rule stays the one the Relatório already uses (relatorio_calote_banco): the Pix that arrives
-- after a day's DEFCON and before the next focus mode starts (banco_entradas_detalhe attributes it
-- to that day) completes that day, capped by what the day did not receive. A new journey's sales and
-- money belong to the new day. Revenue is never touched: the sale was already "Vendeu" on its day.
--
-- The automatic receipt counts as received on the origin day. A manual "Recebi" on the same day is
-- treated as the same money (the larger of the two counts, never the sum): nothing is taken twice.
-- Rollback: re-run the calotes_dias_de / calotes_periodo_de / calotes_pendentes of 20261129230000
-- and drop calote_banco_de, calotes_banco_auto_de.
-- ============================================================================================

-- relatorio_calote_banco for a given user (that one reads auth.uid()); same body otherwise
create or replace function public.calote_banco_de(p_user uuid, p_de date, p_ate date)
returns table(dia date, recuperado numeric, n integer)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
  with dias as (
    select r.dia from public.ranking_valor_dias(p_de, p_ate, p_user) r
     where r.pelo_banco and p_user is not null and p_ate >= p_de and p_ate - p_de <= 400
       and r.dia >= coalesce(public.banco_ligou_em(p_user), 'infinity'::date)
  ),
  fim as (
    select cs.date as d, max(cs.ended_at) as fim from public.challenge_sessions cs
     where cs.user_id = p_user and cs.date between p_de and p_ate and cs.ended_at is not null
     group by cs.date
  ),
  e as (
    select x.dia, x.amount, x.quando > f.fim as depois
      from public.banco_entradas_detalhe(p_user, p_de, p_ate) x
      join fim f on f.d = x.dia
     where x.dia in (select dias.dia from dias)
  ),
  t as (
    select e.dia,
           coalesce(sum(e.amount) filter (where not coalesce(e.depois, false)), 0) as antes,
           coalesce(sum(e.amount) filter (where e.depois), 0) as depois,
           count(*) filter (where e.depois)::int as n
      from e group by e.dia
  )
  select t.dia,
         round(least(t.depois, greatest(
           coalesce(nullif(public.banco_lancado_dia(p_user, t.dia), 0),
                    (select coalesce(s.total_profit, 0) + coalesce(s.total_debt, 0) from public.daily_sales s
                      where s.user_id = p_user and s.date = t.dia))
           - coalesce((select s.cash_sales from public.daily_sales s where s.user_id = p_user and s.date = t.dia), 0)
           - t.antes, 0)), 2),
         t.n
    from t
   where t.depois > 0;
end $$;
revoke all on function public.calote_banco_de(uuid, date, date) from public, anon, authenticated;

-- per origin day: what the bank already shows as received after the DEFCON, capped by what was not received
create or replace function public.calotes_banco_auto_de(p_user uuid) returns table (dia date, auto numeric)
language plpgsql stable security definer set search_path = public as $$
declare v_de date; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if to_regprocedure('public.ranking_valor_dias(date,date,uuid)') is null then return; end if;  -- no Open Finance reading here
  select greatest(min(ds.date), v_hoje - 400) into v_de from public.daily_sales ds where ds.user_id = p_user and coalesce(ds.total_debt, 0) > 0;
  if v_de is null then return; end if;
  return query
    select b.dia, round(least(b.recuperado, ds.total_debt), 2)
      from public.calote_banco_de(p_user, v_de, v_hoje) b
      join public.daily_sales ds on ds.user_id = p_user and ds.date = b.dia
     where coalesce(ds.total_debt, 0) > 0 and b.recuperado > 0;
end $$;
revoke all on function public.calotes_banco_auto_de(uuid) from public, anon, authenticated;

create or replace function public.calotes_dias_de(p_user uuid) returns table (dia date, original numeric, recebido numeric, perda numeric, pendente numeric)
language sql stable security definer set search_path to 'public' as $$
  with b as (
    select dia_origem, coalesce(sum(valor) filter (where tipo = 'recebido'), 0) as r, coalesce(sum(valor) filter (where tipo = 'perda'), 0) as l
      from public.calote_baixas where user_id = p_user and desfeito_em is null group by 1),
  d as (select ds.date, round(coalesce(ds.total_debt, 0), 2) as o from public.daily_sales ds where ds.user_id = p_user and coalesce(ds.total_debt, 0) > 0),
  a as (select x.dia, x.auto from public.calotes_banco_auto_de(p_user) x),
  r as (select d.date, d.o, least(d.o, greatest(coalesce(b.r, 0), coalesce(a.auto, 0))) as rec, coalesce(b.l, 0) as l
          from d left join b on b.dia_origem = d.date left join a on a.dia = d.date)
  select r.date, r.o, r.rec, greatest(0, least(r.l, r.o - r.rec)), greatest(0, r.o - r.rec - greatest(0, least(r.l, r.o - r.rec))) from r
$$;

create or replace function public.calotes_periodo_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare e record; v_dia date; v_o numeric; v_a numeric; v_m numeric; v_r numeric; v_l numeric; v_le numeric; v_le_novo numeric; v_rr numeric;
        v_perdas numeric := 0; v_recup numeric := 0; v_receb numeric := 0; v_auto jsonb; v_dias jsonb;
begin
  select coalesce(jsonb_object_agg(x.dia, x.auto), '{}'::jsonb) into v_auto from public.calotes_banco_auto_de(p_user) x;
  for e in
    select b.*, coalesce(ds.total_debt, 0) as original from public.calote_baixas b
      left join public.daily_sales ds on ds.user_id = b.user_id and ds.date = b.dia_origem
     where b.user_id = p_user and b.desfeito_em is null and b.data <= p_ate
     order by b.dia_origem, b.data, b.criado_em, b.id
  loop
    if v_dia is distinct from e.dia_origem then
      v_dia := e.dia_origem; v_o := e.original; v_a := least(v_o, coalesce((v_auto ->> v_dia::text)::numeric, 0));
      v_m := 0; v_r := v_a; v_l := 0; v_le := 0;
    end if;
    v_rr := v_r;
    -- a manual receipt and the bank's automatic one are the same money: the larger counts
    if e.tipo = 'recebido' then v_m := v_m + e.valor; v_r := least(v_o, greatest(v_m, v_a)); else v_l := v_l + e.valor; end if;
    v_le_novo := greatest(0, least(v_l, v_o - v_r));
    if e.data >= p_de then
      if v_le_novo > v_le then v_perdas := v_perdas + (v_le_novo - v_le); else v_recup := v_recup + (v_le - v_le_novo); end if;
      v_receb := v_receb + (v_r - v_rr);
    end if;
    v_le := v_le_novo;
  end loop;
  select jsonb_build_object(
    'pendente', coalesce(round(sum(c.pendente) filter (where c.dia <= p_ate), 2), 0),
    'pendente_do_periodo', coalesce(round(sum(c.pendente) filter (where c.dia between p_de and p_ate), 2), 0),
    -- what the DEFCON counted as sold but did not come in by the next journey (the bank's automatic receipt came in)
    'nao_recebido_no_dia', coalesce(round(sum(c.original - least(c.original, coalesce((v_auto ->> c.dia::text)::numeric, 0))) filter (where c.dia between p_de and p_ate), 2), 0),
    'recebido_banco', coalesce(round(sum(least(c.original, coalesce((v_auto ->> c.dia::text)::numeric, 0))) filter (where c.dia between p_de and p_ate), 2), 0))
    into v_dias from public.calotes_dias_de(p_user) c;
  return jsonb_build_object('perdas', round(v_perdas, 2), 'recuperado', round(v_recup, 2), 'recebido', round(v_receb, 2)) || v_dias;
end $$;

-- the "Entrou R$ X de Pix depois do DEFCON" hint is gone: that money now counts by itself
create or replace function public.calotes_pendentes(p_de date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.financeiro_core_contas c where c.user_id = auth.uid()) then return null; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'original', original, 'recebido', recebido, 'perda', perda, 'pendente', pendente, 'banco_depois', 0) order by dia desc)
                     from public.calotes_dias_de(auth.uid()) where dia >= p_de and pendente > 0), '[]'::jsonb);
end $$;
