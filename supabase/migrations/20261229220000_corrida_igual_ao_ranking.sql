-- 29/12/2026 (Rick: "tem que ser igual ao ranking"): the race at the end of the DEFCON shows the same line of the
-- ranking, so ranking_corrida() also returns the verified badge and the last time in the DEFCON of each one
-- (both already public in the ranking), and the person's newest name and photo. Places and totals are the same.
create or replace function public.ranking_corrida()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; mes text := to_char(hoje, 'YYYY-MM');
  eu public.leaderboard_stats; v_hoje numeric; v_sem numeric; v_antes int; v_depois int; v_todos int; v_pessoas jsonb;
begin
  if u is null or not coalesce((select ranking_animado from public.comeco_config), false) then return null; end if;
  select * into eu from public.leaderboard_stats where user_id = u and mes_referencia = mes and dias_trabalhados_mes > 0;
  if eu.id is null or eu.faturamento_total_mes <= 0 then return null; end if;
  select count(*) filter (where faturamento_total_mes > eu.faturamento_total_mes or (faturamento_total_mes = eu.faturamento_total_mes and id < eu.id)) + 1, count(*)
    into v_depois, v_todos from public.leaderboard_stats where mes_referencia = mes and dias_trabalhados_mes > 0;
  select coalesce(sum(total_profit), 0) into v_hoje from public.daily_sales where user_id = u and date = hoje;
  v_sem := greatest(0, eu.faturamento_total_mes - v_hoje);
  -- the same day closed again keeps the start of the first closing
  select antes into v_antes from public.ranking_fechamentos where user_id = u and dia = hoje;
  if v_antes is null then
    select f.depois into v_antes from public.ranking_fechamentos f where f.user_id = u and f.dia < hoje and f.dia >= (mes || '-01')::date order by f.dia desc limit 1;
  end if;
  if v_antes is null then
    select count(*) + 1 into v_antes from public.leaderboard_stats
     where mes_referencia = mes and dias_trabalhados_mes > 0 and user_id <> u and (v_sem = 0 or faturamento_total_mes > v_sem);
  end if;
  v_antes := least(v_antes, v_todos);
  insert into public.ranking_fechamentos (user_id, dia, antes, depois) values (u, hoje, v_antes, v_depois)
    on conflict (user_id, dia) do update set depois = excluded.depois;
  select coalesce(jsonb_agg(jsonb_build_object('lugar', r.lugar, 'nome', coalesce(nullif(pp.nickname, ''), r.nome_usuario), 'foto', coalesce(nullif(pp.avatar_url, ''), r.avatar_url), 'total', r.faturamento_total_mes,
      'verificado', coalesce(pp.verificado, false), 'visto', up.last_active_at) order by r.lugar), '[]'::jsonb)
    into v_pessoas
    from (select l.*, row_number() over (order by l.faturamento_total_mes desc, l.id) as lugar from public.leaderboard_stats l
           where l.mes_referencia = mes and l.dias_trabalhados_mes > 0) r
    left join public.public_profiles pp on pp.user_id = r.user_id
    left join public.user_presence up on up.user_id = r.user_id
   where r.user_id <> u and r.lugar between least(v_antes, v_depois) - 5 and greatest(v_antes, v_depois) + 5;
  return jsonb_build_object('antes', v_antes, 'depois', v_depois, 'total', eu.faturamento_total_mes, 'sem_hoje', v_sem,
    'nome', coalesce((select nullif(nickname, '') from public.public_profiles where user_id = u), eu.nome_usuario),
    'foto', coalesce((select nullif(avatar_url, '') from public.public_profiles where user_id = u), eu.avatar_url),
    'verificado', coalesce((select verificado from public.public_profiles where user_id = u), false), 'pessoas', v_pessoas);
end $$;
