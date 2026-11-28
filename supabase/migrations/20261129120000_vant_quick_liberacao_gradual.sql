-- ============================================================================================
-- VANT Quick: gradual release to eligible Pro accounts, in waves (Rick, 28/11/2026).
--
-- Release tooling ONLY. It changes nothing in VANT Quick, in the DEFCON ledger or in any app:
-- switching an account on is still one row in defcon_persistencia_contas (ADR 0001), the same
-- switch the homologation account uses. That row turns on BOTH the ledger for the account's NEXT
-- DEFCON sessions (on every device: iPhone, Android, web) and VANT Quick interactive (only builds
-- >= 31 show it). So a wave is gated by the ledger's shadow-mode approval, not only by VANT Quick.
--
-- Operator: service role only (Rick asks, Claude runs). Every function is a dry run unless
-- p_confirmar = true. Nothing here is called by a client.
--
--   vant_quick_elegiveis()                         who may enter a wave, and why
--   vant_quick_liberar_onda(onda, limite, contas, confirmar)
--   vant_quick_recolher_onda(onda, confirmar)      undo a wave (ledger off for next sessions,
--                                                  VANT Quick blocked, credentials revoked)
--   vant_quick_conferir_plano()                    daily: pause VANT Quick of a member who is no
--                                                  longer Pro, resume when Pro again
--   vant_quick_liberacao_resumo()                  monitoring per wave
--
-- Rollback of a wave never erases a sale: a marked session stays marked for good (ADR 0001
-- defcon_desligar_conta), so the guards keep protecting what VANT Quick registered.
-- ============================================================================================

-- exists in production since 07/10/2026 (contas_teste_tabela); created here only for the test database
create table if not exists public.contas_teste (user_id uuid primary key, criado_em timestamptz not null default now());

create table if not exists public.vant_quick_liberacao (
  user_id uuid primary key references auth.users(id) on delete cascade,
  onda integer not null check (onda >= 0),
  liberado_em timestamptz not null default now(),
  recolhido_em timestamptz,
  pausado_por_plano_em timestamptz,
  observacao text
);
create index if not exists vant_quick_liberacao_onda on public.vant_quick_liberacao (onda);
alter table public.vant_quick_liberacao enable row level security;
revoke all on public.vant_quick_liberacao from public, anon, authenticated;

-- The shadow-mode gate: every criterion of defcon_sombra_aprovacao over all measured days, at least
-- one measurement in the last 2 days (a stopped nightly job never counts as "no divergence").
create or replace function public.vant_quick_sombra_ok() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_de date; v_ate date; v_crit jsonb; v_ok boolean;
begin
  select min(data), max(data) into v_de, v_ate from public.defcon_sombra;
  if v_de is null then
    return jsonb_build_object('ok', false, 'motivo', 'sem_medicao', 'criterios', '[]'::jsonb);
  end if;
  select jsonb_agg(jsonb_build_object('criterio', criterio, 'valor', valor, 'exigido', exigido, 'ok', ok)), bool_and(ok)
    into v_crit, v_ok from public.defcon_sombra_aprovacao(v_de, v_ate);
  if v_ate < (now() at time zone 'America/Sao_Paulo')::date - 2 then
    return jsonb_build_object('ok', false, 'motivo', 'medicao_parada', 'de', v_de, 'ate', v_ate, 'criterios', v_crit);
  end if;
  return jsonb_build_object('ok', coalesce(v_ok, false), 'motivo', case when coalesce(v_ok, false) then null else 'criterio_reprovado' end,
                            'de', v_de, 'ate', v_ate, 'criterios', v_crit);
end $$;

-- Eligible: Pro now, not a test account, never switched on or blocked before, used the DEFCON on
-- at least one day of the last 14 (an inactive account would tell nothing). Most active first.
create or replace function public.vant_quick_elegiveis()
returns table (user_id uuid, dias_defcon integer, ultima_sessao date)
language sql stable security definer set search_path to 'public' as $$
  select s.user_id, count(distinct s.date)::integer, max(s.date)
    from public.challenge_sessions s
   where s.date >= (now() at time zone 'America/Sao_Paulo')::date - 14
     and public.orbis_pro_ativo(s.user_id)
     and not exists (select 1 from public.contas_teste t where t.user_id = s.user_id)
     and not exists (select 1 from public.defcon_persistencia_contas c where c.user_id = s.user_id)
     and not exists (select 1 from public.vant_quick_liberacao l where l.user_id = s.user_id)
     and exists (select 1 from auth.users a where a.id = s.user_id)
   group by s.user_id
   order by count(distinct s.date) desc, max(s.date) desc, s.user_id
$$;

-- p_contas: release exactly these accounts (each must still be eligible); null = the most active
-- eligible accounts up to p_limite. At most 25 accounts per wave.
create or replace function public.vant_quick_liberar_onda(p_onda integer, p_limite integer, p_contas uuid[] default null,
                                                         p_confirmar boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v_sombra jsonb := public.vant_quick_sombra_ok(); v_sel uuid[]; v_recusadas jsonb; u uuid;
begin
  if p_onda is null or p_onda < 0 then raise exception 'onda_invalida'; end if;
  if p_limite is null or p_limite not between 1 and 25 then raise exception 'limite_invalido (1 a 25)'; end if;
  -- one release at a time: two operators can never put the same account in two waves
  perform pg_advisory_xact_lock(hashtextextended('vant_quick_liberacao', 0));

  if p_contas is null then
    select coalesce(array_agg(e.user_id), '{}') into v_sel from (select e.user_id from public.vant_quick_elegiveis() e limit p_limite) e;
    v_recusadas := '[]'::jsonb;
  else
    select coalesce(array_agg(c), '{}') into v_sel
      from (select c from unnest(p_contas) c where c in (select e.user_id from public.vant_quick_elegiveis() e) limit p_limite) x;
    select coalesce(jsonb_agg(jsonb_build_object('conta', left(c::text, 8), 'motivo',
             case when exists (select 1 from public.vant_quick_liberacao l where l.user_id = c) then 'ja_em_onda'
                  when exists (select 1 from public.defcon_persistencia_contas p where p.user_id = c) then 'ja_ligada_ou_bloqueada'
                  when exists (select 1 from public.contas_teste t where t.user_id = c) then 'conta_teste'
                  when not public.orbis_pro_ativo(c) then 'sem_pro'
                  when c = any(v_sel) then null
                  when not exists (select 1 from public.challenge_sessions s where s.user_id = c
                                     and s.date >= (now() at time zone 'America/Sao_Paulo')::date - 14) then 'sem_defcon_14_dias'
                  else 'acima_do_limite' end)), '[]'::jsonb)
      into v_recusadas from unnest(p_contas) c where not (c = any(v_sel));
  end if;

  if p_confirmar then
    if not (v_sombra ->> 'ok')::boolean then
      raise exception 'sombra_nao_aprovada: %', v_sombra ->> 'motivo' using detail = v_sombra::text;
    end if;
    foreach u in array v_sel loop
      insert into public.defcon_persistencia_contas (user_id, ativo, observacao)
      values (u, true, format('VANT Quick onda %s', p_onda));
      insert into public.vant_quick_liberacao (user_id, onda) values (u, p_onda);
    end loop;
  end if;

  return jsonb_build_object('onda', p_onda, 'confirmado', p_confirmar, 'sombra', v_sombra,
    'contas', (select coalesce(jsonb_agg(left(x::text, 8)), '[]'::jsonb) from unnest(v_sel) x),
    'quantidade', cardinality(v_sel), 'recusadas', v_recusadas);
end $$;

create or replace function public.vant_quick_recolher_onda(p_onda integer, p_confirmar boolean default false) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r record; v_n integer := 0; v_cred integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('vant_quick_liberacao', 0));
  for r in select user_id from public.vant_quick_liberacao where onda = p_onda and recolhido_em is null loop
    v_n := v_n + 1;
    if p_confirmar then
      perform public.defcon_desligar_conta(r.user_id);                         -- ledger off for NEXT sessions
      v_cred := v_cred + public.vant_quick_bloquear_conta(r.user_id, true);    -- VANT Quick off, credentials revoked
      update public.vant_quick_liberacao set recolhido_em = now() where user_id = r.user_id;
    end if;
  end loop;
  return jsonb_build_object('onda', p_onda, 'confirmado', p_confirmar, 'contas', v_n, 'credenciais_revogadas', v_cred);
end $$;

-- Daily. Only wave members that were not taken back (a manual block of a member is done with
-- vant_quick_recolher_onda, so this job never lifts it). The ledger stays on: it is not a Pro benefit.
create or replace function public.vant_quick_conferir_plano() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare r record; v_pausa integer := 0; v_volta integer := 0;
begin
  perform pg_advisory_xact_lock(hashtextextended('vant_quick_liberacao', 0));
  for r in select l.user_id, l.pausado_por_plano_em from public.vant_quick_liberacao l where l.recolhido_em is null loop
    if not public.orbis_pro_ativo(r.user_id) and r.pausado_por_plano_em is null then
      perform public.vant_quick_bloquear_conta(r.user_id, true);
      update public.vant_quick_liberacao set pausado_por_plano_em = now() where user_id = r.user_id;
      v_pausa := v_pausa + 1;
    elsif public.orbis_pro_ativo(r.user_id) and r.pausado_por_plano_em is not null then
      perform public.vant_quick_bloquear_conta(r.user_id, false);
      update public.vant_quick_liberacao set pausado_por_plano_em = null where user_id = r.user_id;
      v_volta := v_volta + 1;
    end if;
  end loop;
  return jsonb_build_object('pausadas', v_pausa, 'retomadas', v_volta);
end $$;

create or replace function public.vant_quick_liberacao_resumo() returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'sombra', public.vant_quick_sombra_ok(),
    'elegiveis', (select count(*) from public.vant_quick_elegiveis()),
    'ondas', (select coalesce(jsonb_agg(o order by o ->> 'onda'), '[]'::jsonb) from (
      select jsonb_build_object(
        'onda', l.onda,
        'contas', count(*),
        'ativas', count(*) filter (where l.recolhido_em is null and l.pausado_por_plano_em is null),
        'recolhidas', count(*) filter (where l.recolhido_em is not null),
        'pausadas_por_plano', count(*) filter (where l.recolhido_em is null and l.pausado_por_plano_em is not null),
        'com_iphone_ativo', count(*) filter (where exists (select 1 from public.vant_quick_credenciais c
                                 where c.user_id = l.user_id and c.revogado_em is null and c.expira_em > now())),
        'usaram_quick_7d', count(*) filter (where exists (select 1 from public.vant_quick_credenciais c
                                 where c.user_id = l.user_id and c.ultimo_uso_em > now() - interval '7 days')),
        'sessoes_no_livro', (select count(*) from public.challenge_sessions s
                              where s.totais_servidor and s.user_id in (select x.user_id from public.vant_quick_liberacao x where x.onda = l.onda)),
        'conflitos_7d', (select count(*) from public.defcon_conflitos k where k.criado_em > now() - interval '7 days'
                              and k.user_id in (select x.user_id from public.vant_quick_liberacao x where x.onda = l.onda))) o
        from public.vant_quick_liberacao l group by l.onda) w)
  )
$$;

revoke all on function public.vant_quick_sombra_ok(), public.vant_quick_elegiveis(),
  public.vant_quick_liberar_onda(integer, integer, uuid[], boolean), public.vant_quick_recolher_onda(integer, boolean),
  public.vant_quick_conferir_plano(), public.vant_quick_liberacao_resumo() from public, anon, authenticated;

-- 06:41 UTC = 03:41 in Brazil, after the shadow measurement (06:13). A no-op while no wave exists.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'vant-quick-plano';
    perform cron.schedule('vant-quick-plano', '41 6 * * *', $c$ select public.vant_quick_conferir_plano(); $c$);
  end if;
end $$;
