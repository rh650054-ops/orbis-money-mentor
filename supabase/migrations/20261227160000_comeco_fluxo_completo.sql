-- 27/12/2026 (Rick, "Perfeito, pode subir"): the whole start of a new account, from the plan to the
-- subscription, plus the ranking race shown whenever a DEFCON is closed.
--   comeco_config.ligado            the new start and the offers (accounts created from `desde` on)
--   comeco_config.ranking_animado   the ranking race, for everybody
-- Both start off. Turning one off gives back today's behaviour in seconds.
alter table public.comeco_config add column ranking_animado boolean not null default false;

-- One extra day for whoever never sold during the free days. The primary key is the "once per account".
create table public.comeco_dia_extra_usado (
  user_id uuid primary key references auth.users(id) on delete cascade,
  dia date not null,
  criado_em timestamptz not null default now()
);
-- Where each person was in the ranking when they closed the day: next time the race starts from there.
create table public.ranking_fechamentos (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  antes integer not null,
  depois integer not null,
  primary key (user_id, dia)
);
alter table public.comeco_dia_extra_usado enable row level security;
alter table public.ranking_fechamentos enable row level security;
revoke all on public.comeco_dia_extra_usado, public.ranking_fechamentos from public, anon, authenticated;

-- Account that lives the new start (stays true after the test ends)
create or replace function public._comeco_conta_nova(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from auth.users u cross join public.comeco_config c
    where u.id = p_user and c.ligado
      and (u.created_at >= c.desde or exists (select 1 from public.contas_teste t where t.user_id = p_user)))
$$;

create or replace function public._comeco_dias_vendidos(p_user uuid)
returns integer language sql stable security definer set search_path to 'public' as $$
  select count(distinct s.date)::int from public.daily_sales s
   where s.user_id = p_user and coalesce(s.total_profit, 0) + coalesce(s.total_debt, 0) > 0
$$;

create or replace function public._comeco_pode_dia_extra(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select public._comeco_conta_nova(p_user) and public._comeco_dias_vendidos(p_user) = 0
     and not exists (select 1 from public.comeco_dia_extra_usado e where e.user_id = p_user)
     and exists (select 1 from public.profiles p where p.user_id = p_user
       and p.plan_status in ('trial', 'expired') and p.subscription_id is null
       and not coalesce(p.is_demo, false) and not coalesce(p.billing_exempt, false)
       and p.trial_end < (now() at time zone 'America/Sao_Paulo')::date)
$$;

-- What the screens of the new start show. Null for every other account: the app stays as it is.
create or replace function public.comeco_resumo()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; p record; v record; d record; h jsonb;
begin
  if u is null or not public._comeco_conta_nova(u) then return null; end if;
  select trial_end, plan_status into p from public.profiles where user_id = u;
  select coalesce(sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)), 0) as vendido, coalesce(sum(cost), 0) as mercadoria,
         coalesce(sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)) filter (where date = hoje), 0) as vendido_hoje,
         coalesce(sum(cost) filter (where date = hoje), 0) as mercadoria_hoje
    into v from public.daily_sales where user_id = u;
  select count(*) as vendas, count(*) filter (where method = 'pix') as no_pix into d
    from public.defcon_sales where user_id = u and coalesce(method, '') <> 'gorjeta' and amount > 0;
  select coalesce(jsonb_agg(jsonb_build_object('hora', x.hora, 'total', x.total) order by x.hora), '[]'::jsonb) into h from (
    select extract(hour from created_at at time zone 'America/Sao_Paulo')::int as hora, round(sum(amount), 2) as total
      from public.defcon_sales where user_id = u and coalesce(method, '') <> 'gorjeta' and not late and amount > 0 group by 1) x;
  return jsonb_build_object(
    'hoje', hoje, 'fim', p.trial_end, 'assinante', p.plan_status = 'active',
    'dias_vendidos', public._comeco_dias_vendidos(u),
    'vendido', round(v.vendido, 2), 'vendido_hoje', round(v.vendido_hoje, 2),
    'gasto', round(v.mercadoria + coalesce((select sum(amount) from public.personal_expenses where user_id = u), 0), 2),
    'gasto_hoje', round(v.mercadoria_hoje + coalesce((select sum(amount) from public.personal_expenses where user_id = u and date = hoje), 0), 2),
    'vendas', d.vendas, 'no_pix', d.no_pix, 'horas', h,
    'abordagens_hoje', coalesce((select sum(b.approaches_count) from public.challenge_blocks b join public.challenge_sessions s on s.id = b.session_id where s.user_id = u and s.date = hoje), 0),
    'lugar', (select l.posicao_faturamento from public.leaderboard_stats l where l.user_id = u and l.mes_referencia = to_char(hoje, 'YYYY-MM') and l.dias_trabalhados_mes > 0),
    'pode_dia_extra', public._comeco_pode_dia_extra(u));
end $$;

-- "Vou vender agora": no date changes (the sign-up day + 3 stays, it gives more); keeps the hour for the notices.
create or replace function public.comeco_agora(p_hora integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if u is null then raise exception 'sem_login'; end if;
  if p_hora is null or p_hora not between 5 and 22 then raise exception 'dia_ou_hora_invalido'; end if;
  perform 1 from public.profiles where user_id = u for update;
  if public._comeco_pode_marcar(u) then
    insert into public.comeco_combinados (user_id, cadastro, dia, hora)
    select u, p.trial_start, hoje, p_hora from public.profiles p where p.user_id = u
      on conflict (user_id) do update set dia = excluded.dia, hora = excluded.hora, marcado_em = now(), perguntar_em = null, avisado_em = null;
  end if;
  return public.comeco_estado();
end $$;

-- "Ainda não sei": only when to ask again. The free days keep counting from the sign-up.
create or replace function public.comeco_perguntar(p_quando text, p_hora integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; v timestamptz;
begin
  if u is null then raise exception 'sem_login'; end if;
  if p_quando not in ('amanha', 'fim_de_semana') or p_hora is null or p_hora not between 5 and 22 then raise exception 'dia_ou_hora_invalido'; end if;
  -- the next Saturday at 10h (on a Saturday: the next one)
  v := case p_quando when 'amanha' then hoje + 1 + time '19:00' else hoje + (6 - extract(dow from hoje)::int + 6) % 7 + 1 + time '10:00' end at time zone 'America/Sao_Paulo';
  if public._comeco_pode_marcar(u) then
    insert into public.comeco_combinados (user_id, cadastro, hora, perguntar_em)
    select u, p.trial_start, p_hora, v from public.profiles p where p.user_id = u
      on conflict (user_id) do update set perguntar_em = excluded.perguntar_em, hora = excluded.hora, avisado_em = null;
  end if;
  return public.comeco_estado();
end $$;

-- The extra day: tomorrow, once per account, only for whoever never sold. Ends at 23:59 of that day.
create or replace function public.comeco_dia_extra(p_hora integer)
returns date language plpgsql security definer set search_path to 'public' as $$
declare
  u uuid := auth.uid(); amanha date := (now() at time zone 'America/Sao_Paulo')::date + 1;
  claims text := current_setting('request.jwt.claims', true); papel text := current_setting('request.jwt.claim.role', true);
begin
  if u is null then raise exception 'sem_login'; end if;
  if p_hora is null or p_hora not between 5 and 22 then raise exception 'dia_ou_hora_invalido'; end if;
  perform 1 from public.profiles where user_id = u for update;
  if not public._comeco_pode_dia_extra(u) then raise exception 'fora_da_regra'; end if;
  insert into public.comeco_dia_extra_usado (user_id, dia) values (u, amanha);
  insert into public.comeco_combinados (user_id, cadastro, dia, hora)
  select u, p.trial_start, amanha, p_hora from public.profiles p where p.user_id = u
    on conflict (user_id) do update set dia = excluded.dia, hora = excluded.hora, marcado_em = now(), perguntar_em = null, avisado_em = null;
  -- the profile lock only lets the server touch the test dates: act as the server for this one row
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true);
  update public.profiles set trial_end = amanha, plan_status = 'trial', is_trial_active = true where user_id = u;
  perform set_config('request.jwt.claims', coalesce(claims, ''), true), set_config('request.jwt.claim.role', coalesce(papel, ''), true);
  return amanha;
end $$;

-- The race: from the place of the last closing (or the place without today's sales) to the place now,
-- with the people in between. Names, photos and totals are the ones the ranking screen already shows;
-- whoever left the ranking has no row there. Null = nothing to show (switch off, no sale this month).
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
  select coalesce(jsonb_agg(jsonb_build_object('lugar', r.lugar, 'nome', coalesce(nullif(pp.nickname, ''), r.nome_usuario), 'foto', coalesce(nullif(pp.avatar_url, ''), r.avatar_url), 'total', r.faturamento_total_mes) order by r.lugar), '[]'::jsonb)
    into v_pessoas
    from (select l.*, row_number() over (order by l.faturamento_total_mes desc, l.id) as lugar from public.leaderboard_stats l
           where l.mes_referencia = mes and l.dias_trabalhados_mes > 0) r
    left join public.public_profiles pp on pp.user_id = r.user_id
   where r.user_id <> u and r.lugar between least(v_antes, v_depois) - 5 and greatest(v_antes, v_depois) + 5;
  return jsonb_build_object('antes', v_antes, 'depois', v_depois, 'total', eu.faturamento_total_mes, 'sem_hoje', v_sem,
    'nome', eu.nome_usuario, 'foto', eu.avatar_url, 'pessoas', v_pessoas);
end $$;

-- comeco_estado() also says whether the account lives the new start
create or replace function public.comeco_estado()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; m public.comeco_combinados; p record;
begin
  if u is null then return jsonb_build_object('pode_marcar', false, 'novo', false, 'combinado', null); end if;
  select trial_start, trial_end, plan_status, trial_started_at into p from public.profiles where user_id = u;
  -- a team test account that was reset starts over
  if exists (select 1 from public.contas_teste t where t.user_id = u) then
    delete from public.comeco_combinados c where c.user_id = u and c.marcado_em < p.trial_started_at;
    delete from public.comeco_dia_extra_usado e where e.user_id = u and e.criado_em < p.trial_started_at;
  end if;
  select * into m from public.comeco_combinados where user_id = u;
  return jsonb_build_object(
    'pode_marcar', public._comeco_pode_marcar(u),
    'novo', public._comeco_conta_nova(u),
    'hoje', hoje,
    'cadastro', coalesce(m.cadastro, p.trial_start),
    'fim', p.trial_end,
    'chave', (select vapid_publica from public.comeco_config),
    'combinado', case when m.dia is not null and p.plan_status = 'trial' then
      jsonb_build_object('dia', m.dia, 'hora', m.hora, 'tem_aviso', m.push_endpoint is not null) end);
end $$;

revoke all on function public._comeco_conta_nova(uuid), public._comeco_dias_vendidos(uuid), public._comeco_pode_dia_extra(uuid),
  public.comeco_resumo(), public.comeco_agora(integer), public.comeco_perguntar(text, integer), public.comeco_dia_extra(integer),
  public.ranking_corrida() from public, anon, authenticated;
grant execute on function public.comeco_resumo(), public.comeco_agora(integer), public.comeco_perguntar(text, integer),
  public.comeco_dia_extra(integer), public.ranking_corrida() to authenticated;
