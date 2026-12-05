-- Homologation build 47 (Rick, 05/12/2026 15:25): "o vendedor trabalha, vende e a VANT cuida dos
-- cálculos". No confirmation journey: the estimate (20261205160000, the seller's own history) is
-- also what the mission progress and the DEFCON "Sobrar" line can show, said discreetly as an
-- estimate. Only the real profit concludes a mission (unchanged: objetivo_lucro_dias stays real).
-- Additive only: new fields, existing ones untouched, so build 47 renders exactly as before.
-- Read-only except the existing mission status rule (unchanged). No historical row changes.

-- 1. the mission: lucro_estimado / lucro_status / meta_estimada_atingida beside the real lucro
create or replace function public.objetivo_lucro_atual()
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  u uuid := auth.uid();
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  o objetivos_lucro%rowtype;
  v_valor_antes numeric; v_unid_antes numeric; v_dias_antes int;
  v_valor_hoje numeric; v_unid_hoje numeric;
  v_lucro_antes numeric; v_lucro_hoje numeric; v_lucro numeric;
  v_dias jsonb; m jsonb; v_trabalha boolean; v_per jsonb; v_extra numeric; v_lstatus text; v_lest numeric;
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

  -- 05/12 15:25 (Rick): progress also on the estimate; only the real profit concludes a mission
  v_per := public.financeiro_periodo_de(u, o.inicio, least(hoje, o.fim));
  v_extra := case when v_per ? 'custo_automatico'
                  then (v_per -> 'custo_automatico' ->> 'sobre')::numeric - (v_per -> 'custo_automatico' ->> 'valor')::numeric end;
  v_lstatus := case when v_extra is not null then 'estimado'
                    when coalesce((v_per ->> 'faturamento_sem_custo')::numeric, 0) > 0 then 'nao_apurado' else 'apurado' end;
  v_lest := case when v_extra is not null then round(v_lucro + v_extra, 2) end;
  return jsonb_build_object(
    'id', o.id, 'alvo', o.alvo, 'inicio', o.inicio, 'fim', o.fim, 'status', o.status,
    'lucro_status', v_lstatus, 'lucro_estimado', v_lest,
    'meta_estimada_atingida', o.status <> 'concluido' and v_lest is not null and v_lest >= o.alvo,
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

-- 2. DEFCON "Sobrar": lucro_mes_estimado beside lucro_mes (null for build 47 when estimated)
create or replace function public.vant_sobrar_mes() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); b jsonb := public.vant_sobrar_mes_v1(); hoje date := (now() at time zone 'America/Sao_Paulo')::date;
        f jsonb; v_lucro numeric; v_status text;
begin
  if b is null or u is null or not public.financeiro_core_liberada(u) then return b; end if;
  f := public.financeiro_periodo_de(u, date_trunc('month', hoje)::date, hoje);
  v_status := f ->> 'status';
  v_lucro := coalesce((f -> 'resultados' ->> 'apurado')::numeric, (f -> 'resultados' -> 'estimado' ->> 'valor')::numeric);
  return b || jsonb_build_object(
    'lucro_mes', case when v_status = 'incompleto' then null else coalesce(v_lucro, (f ->> 'lucro_operacional')::numeric) end,
    'lucro_status', case v_status when 'completo' then 'calculado' when 'sem_vendas' then 'calculado' else v_status end,
    'faturamento_sem_custo', (f ->> 'faturamento_sem_custo')::numeric,
    -- 05/12 15:25: the month's estimate for screens that label it (build 47 keeps lucro_mes = null)
    'lucro_mes_estimado', case when f ? 'custo_automatico' then (f -> 'resultados' -> 'estimado' ->> 'valor')::numeric end,
    'missao', case when v_status = 'incompleto' and b -> 'missao' is not null and jsonb_typeof(b -> 'missao') = 'object'
                   then (b -> 'missao') || jsonb_build_object('lucro', null) else b -> 'missao' end);
end $$;
revoke all on function public.vant_sobrar_mes() from public, anon;
grant execute on function public.vant_sobrar_mes() to authenticated;
