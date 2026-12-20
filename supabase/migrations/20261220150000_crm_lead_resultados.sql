-- CRM · lead results (20/12/2026, Rick): when the sales team opens a lead card they need the
-- seller's own numbers to talk about — what he sold in the last months, day by day, in how many
-- hours — and whether he only used the Modo Foco (DEFCON) or also went to the Ranking.
--
-- Read-only. One call per opened card (never inside crm_funil: 4.7k cards would pay for it on
-- every load). Same gate as the rest of the CRM (is_orbis_crm) and it only answers for a user who
-- IS a CRM card, so it cannot be used to look up an arbitrary account.
--
-- Rules reused, not reinvented:
--   sold of the day  = daily_sales.total_profit + total_debt   (shared/lib/vendido.ts, crm_funil 'faz')
--   time on the street = challenge_sessions.worked_minutes      (the "na rua" number the seller sees)
--   R$/hour          = only over days that have BOTH a sale and a measured time
--   opened Ranking   = jornada_teste passo 'ranking' (the Ranking screen marks it since 07/10/2026)
--   ranking position = leaderboard_stats of the current month

create or replace function public.crm_lead_resultados(p_cartao bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path to 'public'
as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  mes_atual text := to_char(hoje, 'YYYY-MM');
  v_user uuid;
  v jsonb;
begin
  if not public.is_orbis_crm() then
    raise exception 'apenas admin';
  end if;

  select c.user_id into v_user from public.crm_cartoes c where c.id = p_cartao;
  if not found then
    raise exception 'cartao nao encontrado';
  end if;
  if v_user is null then
    return jsonb_build_object('conta', false);   -- landing-page lead: no account yet, nothing to show
  end if;

  with dia as (
    -- one row per day the seller did something: registered a sale and/or ran a Foco session
    select coalesce(d.date, s.date) as dia,
           round(coalesce(d.total_profit, 0) + coalesce(d.total_debt, 0), 2) as vendido,
           nullif(s.worked_minutes, 0) as minutos,
           (s.id is not null) as foco
      from (select * from public.daily_sales where user_id = v_user and date <= hoje) d
      full join (select * from public.challenge_sessions where user_id = v_user and date <= hoje) s
        on s.date = d.date
  ),
  ativo as (
    select * from dia where vendido > 0 or foco
  ),
  mes as (
    select to_char(a.dia, 'YYYY-MM') as mes,
           sum(a.vendido) as vendido,
           count(*) filter (where a.vendido > 0) as dias_venda,
           count(*) filter (where a.foco) as dias_foco,
           coalesce(sum(a.minutos), 0) as minutos,
           coalesce(sum(a.vendido) filter (where a.minutos is not null and a.vendido > 0), 0) as vendido_medido,
           coalesce(sum(a.minutos) filter (where a.vendido > 0), 0) as minutos_medidos
      from ativo a
     group by 1
  )
  select jsonb_build_object(
    'conta', true,
    'hoje', to_char(hoje, 'YYYY-MM-DD'),
    'geral', (select jsonb_build_object(
                'vendido', coalesce(sum(a.vendido), 0),
                'dias_venda', count(*) filter (where a.vendido > 0),
                'dias_foco', count(*) filter (where a.foco),
                'minutos', coalesce(sum(a.minutos), 0),
                'primeiro', to_char(min(a.dia), 'YYYY-MM-DD'),
                'ultimo', to_char(max(a.dia), 'YYYY-MM-DD'))
                from ativo a),
    -- the 4 most recent months WITH activity (a lead who tested in September still shows September)
    'meses', coalesce((select jsonb_agg(jsonb_build_object(
                'mes', m.mes, 'vendido', m.vendido, 'dias_venda', m.dias_venda, 'dias_foco', m.dias_foco,
                'minutos', m.minutos, 'vendido_medido', m.vendido_medido, 'minutos_medidos', m.minutos_medidos)
                order by m.mes desc)
                from (select * from mes order by mes desc limit 4) m), '[]'::jsonb),
    -- the 14 most recent active days, whenever they were
    'dias', coalesce((select jsonb_agg(jsonb_build_object(
                'dia', to_char(x.dia, 'YYYY-MM-DD'), 'vendido', x.vendido, 'minutos', x.minutos, 'foco', x.foco)
                order by x.dia desc)
                from (select * from ativo order by dia desc limit 14) x), '[]'::jsonb),
    'ranking', jsonb_build_object(
                'abriu_em', (select to_char(j.feito_em at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')
                               from public.jornada_teste j where j.user_id = v_user and j.passo = 'ranking'),
                'oculto', coalesce((select coalesce(p.ranking_oculto, false) or coalesce(p.ranking_hidden, false)
                                      from public.profiles p where p.user_id = v_user), false),
                'mes_valor', coalesce((select l.faturamento_total_mes from public.leaderboard_stats l
                                        where l.user_id = v_user and l.mes_referencia = mes_atual), 0),
                'mes_posicao', (select l.posicao_faturamento from public.leaderboard_stats l
                                 where l.user_id = v_user and l.mes_referencia = mes_atual
                                   and coalesce(l.faturamento_total_mes, 0) > 0),
                'meses_pontuados', (select count(*) from public.leaderboard_stats l
                                     where l.user_id = v_user and coalesce(l.faturamento_total_mes, 0) > 0))
  ) into v;

  return v;
end $function$;

revoke all on function public.crm_lead_resultados(bigint) from public, anon;
grant execute on function public.crm_lead_resultados(bigint) to authenticated, service_role;
