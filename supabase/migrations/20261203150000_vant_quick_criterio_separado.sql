-- 03/12 (Rick): the gate for widening VANT Quick measures the sessions that really use Quick.
--
-- Before: vant_quick_sombra_ok() asked defcon_sombra_aprovacao(), which mixes the old app (the phone
-- adds up the day) with Quick sessions (the server adds up). The two 01/12 day-total divergences were
-- both old-app sessions (see docs/vant-quick-divergencias-0112.md), so the gate could never pass for
-- reasons that say nothing about Quick — and it would pass on "no divergence" even if nobody pressed
-- a native button.
--
-- Now:
--   * vant_quick_aprovacao(): criteria on server-total sessions only, AND real use of the native
--     buttons (an absence of use is never taken as stability).
--   * defcon_sombra_aprovacao() is left exactly as it was and is still reported, under "legado",
--     so the old app keeps being monitored on its own.
--   * vant_quick_sombra_ok() decides by vant_quick_aprovacao() only.
-- Reading functions only: no table, no sale, no session and no credential is changed.

create or replace function public.vant_quick_aprovacao(p_desde date, p_ate date)
returns table(criterio text, valor numeric, exigido text, ok boolean)
language sql stable security definer set search_path = public as $$
  with srv as (select cs.id from public.challenge_sessions cs where cs.totais_servidor and cs.date between p_desde and p_ate),
       m as (select s.* from public.defcon_sombra s join srv on srv.id = s.session_id where s.data between p_desde and p_ate),
       nat as (select a.session_id, a.user_id from public.defcon_abordagens a join srv on srv.id = a.session_id
                where a.origem in ('widget', 'atividade')),
       c as (select * from public.defcon_conflitos where criado_em::date between p_desde and p_ate
                and session_id in (select id from srv))
  select 'dias com sessoes do Quick medidas', (select count(distinct data) from m), '>= 3', (select count(distinct data) from m) >= 3
  union all select 'sessoes do Quick medidas', (select count(distinct session_id) from m), '>= 30', (select count(distinct session_id) from m) >= 30
  union all select 'sessoes com registro pelos botoes nativos', (select count(distinct session_id) from nat), '>= 10', (select count(distinct session_id) from nat) >= 10
  union all select 'contas que usaram os botoes nativos', (select count(distinct user_id) from nat), '>= 3', (select count(distinct user_id) from nat) >= 3
  union all select 'Quick: divergencias no total do dia', (select count(*) from m where item = 'total_sessao' and classe = 'nao_explicada'), '= 0',
                   not exists (select 1 from m where item = 'total_sessao' and classe = 'nao_explicada')
  union all select 'Quick: divergencias de dinheiro por bloco', (select count(*) from m where item = 'dinheiro_do_bloco' and classe = 'nao_explicada'), '= 0',
                   not exists (select 1 from m where item = 'dinheiro_do_bloco' and classe = 'nao_explicada')
  union all select 'Quick: divergencias de vendas por bloco', (select count(*) from m where item = 'vendas_do_bloco' and classe = 'nao_explicada'), '= 0',
                   not exists (select 1 from m where item = 'vendas_do_bloco' and classe = 'nao_explicada')
  union all select 'Quick: divergencias de abordagens por bloco', (select count(*) from m where item = 'abordagens_do_bloco' and classe = 'nao_explicada'), '= 0',
                   not exists (select 1 from m where item = 'abordagens_do_bloco' and classe = 'nao_explicada')
  union all select 'Quick: abordagens desatualizadas de aparelhos antigos', (select count(*) from c where motivo = 'abordagens_desatualizadas'), '= 0',
                   not exists (select 1 from c where motivo = 'abordagens_desatualizadas')
$$;

create or replace function public.vant_quick_sombra_ok() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_de date; v_ate date; v_crit jsonb; v_ok boolean; v_legado jsonb;
begin
  select min(data), max(data) into v_de, v_ate from public.defcon_sombra;
  if v_de is null then
    return jsonb_build_object('ok', false, 'motivo', 'sem_medicao', 'criterios', '[]'::jsonb);
  end if;
  select jsonb_agg(jsonb_build_object('criterio', criterio, 'valor', valor, 'exigido', exigido, 'ok', ok)), bool_and(ok)
    into v_crit, v_ok from public.vant_quick_aprovacao(v_de, v_ate);
  -- the old app, reported apart and never deciding the gate
  select jsonb_agg(jsonb_build_object('criterio', criterio, 'valor', valor, 'exigido', exigido, 'ok', ok))
    into v_legado from public.defcon_sombra_aprovacao(v_de, v_ate);
  if v_ate < (now() at time zone 'America/Sao_Paulo')::date - 2 then
    return jsonb_build_object('ok', false, 'motivo', 'medicao_parada', 'de', v_de, 'ate', v_ate, 'criterios', v_crit, 'legado', v_legado);
  end if;
  return jsonb_build_object('ok', coalesce(v_ok, false), 'motivo', case when coalesce(v_ok, false) then null else 'criterio_reprovado' end,
                            'de', v_de, 'ate', v_ate, 'criterios', v_crit, 'legado', v_legado);
end $$;

revoke all on function public.vant_quick_aprovacao(date, date) from public, anon, authenticated;
revoke all on function public.vant_quick_sombra_ok() from public, anon, authenticated;
