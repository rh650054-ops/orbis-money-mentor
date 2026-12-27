-- 25/12/2026 (Rick): "day 1 plans, day 2 sells". The 3 free days count from the day the person
-- marked to sell (it is day 1), never past 7 days after the sign-up.
-- Off by default: nothing changes until comeco_config.ligado = true.
--   * Whoever is in the test today, whoever skips the marking and whoever takes "vender agora" keep
--     the current rule (sign-up + 3): the function only runs when somebody marks a day.
--   * The database computes every date; the app only sends the day and the hour.
--   * Nobody loses days: trial_end can only go up (marking tomorrow gives the same end as today).
--   * Moving the day later changes the notice, not the end of the test (open question for Rick; this
--     is the choice that gives nothing away).
-- trial_start becomes the eve of the marked day, so the guided journey and the CRM (day 1/2/3), which
-- count from trial_start, follow the marked day with no other change.

create table public.comeco_config (
  id boolean primary key default true check (id),
  ligado boolean not null default false,
  desde timestamptz,        -- only accounts created from here on
  vapid_publica text        -- public half of the notice key; the private half is in comeco_chave
);
insert into public.comeco_config default values;

create table public.comeco_combinados (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cadastro date not null,            -- sign-up day in Brasília, copied from the protected trial_start
  dia date,                          -- null while the person only asked to be asked later
  perguntar_em timestamptz,          -- "ainda não sei": when to ask again
  hora smallint not null check (hora between 5 and 22),
  marcado_em timestamptz not null default now(),
  mudou_em timestamptz,
  push_endpoint text,
  avisado_em timestamptz,
  check (dia >= cadastro),
  check (dia is not null or perguntar_em is not null)
);
create index comeco_combinados_dia on public.comeco_combinados (dia) where push_endpoint is not null;

-- The private half of the notice key: made by the comeco-avisos function on its first round, read only by it.
create table public.comeco_chave (id boolean primary key default true check (id), privada jsonb not null, criada_em timestamptz not null default now());

-- No policy on purpose: read and written only through the functions below.
alter table public.comeco_config enable row level security;
alter table public.comeco_combinados enable row level security;
alter table public.comeco_chave enable row level security;
revoke all on public.comeco_config, public.comeco_combinados, public.comeco_chave from public, anon, authenticated;

create or replace function public.comeco_fim_do_teste(p_cadastro date, p_dia date)
returns date language sql immutable set search_path to 'public' as $$ select least(p_dia + 2, p_cadastro + 7) $$;

-- Can this account mark its first day under the new rule?
create or replace function public._comeco_pode_marcar(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from public.profiles p join auth.users u on u.id = p.user_id cross join public.comeco_config c
     where p.user_id = p_user and c.ligado
       and (u.created_at >= c.desde or exists (select 1 from public.contas_teste t where t.user_id = p_user))
       and p.plan_status = 'trial' and coalesce(p.is_trial_active, false)
       and not coalesce(p.is_demo, false) and not coalesce(p.billing_exempt, false)
       and p.trial_end >= (now() at time zone 'America/Sao_Paulo')::date
       and p.trial_end = p.trial_start + 3   -- only the plain test: an extended one is left alone
  ) and not exists (select 1 from public.comeco_combinados m where m.user_id = p_user and m.dia is not null);
$$;

create or replace function public.comeco_estado()
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; m public.comeco_combinados; p record;
begin
  if u is null then return jsonb_build_object('pode_marcar', false, 'combinado', null); end if;
  select trial_start, trial_end, plan_status, trial_started_at into p from public.profiles where user_id = u;
  -- a team test account that was reset starts over
  delete from public.comeco_combinados c where c.user_id = u and c.marcado_em < p.trial_started_at
     and exists (select 1 from public.contas_teste t where t.user_id = u);
  select * into m from public.comeco_combinados where user_id = u;
  return jsonb_build_object(
    'pode_marcar', public._comeco_pode_marcar(u),
    'hoje', hoje,
    'cadastro', coalesce(m.cadastro, p.trial_start),
    'fim', p.trial_end,
    'chave', (select vapid_publica from public.comeco_config),
    'combinado', case when m.dia is not null and p.plan_status = 'trial' then
      jsonb_build_object('dia', m.dia, 'hora', m.hora, 'tem_aviso', m.push_endpoint is not null) end);
end $$;

create or replace function public.comeco_marcar(p_dia date, p_hora integer)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  u uuid := auth.uid();
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  claims text := current_setting('request.jwt.claims', true);
  papel text := current_setting('request.jwt.claim.role', true);
  m public.comeco_combinados; p record;
begin
  if u is null then raise exception 'sem_login'; end if;
  if p_dia is null or p_hora is null or p_hora not between 5 and 22 then raise exception 'dia_ou_hora_invalido'; end if;
  -- one marking at a time per account
  select trial_start, trial_end, plan_status into p from public.profiles where user_id = u for update;
  select * into m from public.comeco_combinados where user_id = u;

  if m.dia is null then
    if not public._comeco_pode_marcar(u) then raise exception 'fora_da_regra'; end if;
    if p_dia <= hoje or p_dia > p.trial_start + 7 then raise exception 'dia_fora_do_limite'; end if;
    insert into public.comeco_combinados (user_id, cadastro, dia, hora) values (u, p.trial_start, p_dia, p_hora)
      on conflict (user_id) do update set dia = excluded.dia, hora = excluded.hora, marcado_em = now(), perguntar_em = null, avisado_em = null;
    -- the profile lock only lets the server touch the test dates: act as the server for this one row
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true), set_config('request.jwt.claim.role', 'service_role', true);
    update public.profiles
       set trial_start = p_dia - 1, trial_end = greatest(trial_end, public.comeco_fim_do_teste(p.trial_start, p_dia))
     where user_id = u;
    perform set_config('request.jwt.claims', coalesce(claims, ''), true), set_config('request.jwt.claim.role', coalesce(papel, ''), true);
  else
    if p.plan_status is distinct from 'trial' or p.trial_end < hoje then raise exception 'teste_acabou'; end if;
    if p_dia <= hoje or p_dia > p.trial_end then raise exception 'dia_fora_do_limite'; end if;
    update public.comeco_combinados set dia = p_dia, hora = p_hora, mudou_em = now(), avisado_em = null where user_id = u;
  end if;
  return public.comeco_estado();
end $$;

-- The phone's address for the notice. Only the push services of Apple, Google and Mozilla.
create or replace function public.comeco_guardar_aviso(p_endpoint text)
returns boolean language plpgsql security definer set search_path to 'public' as $$
begin
  if p_endpoint is not null and (length(p_endpoint) > 1000 or p_endpoint !~
     '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com)/') then raise exception 'endereco_invalido'; end if;
  update public.comeco_combinados set push_endpoint = p_endpoint where user_id = auth.uid();
  return found;
end $$;

-- Who to call now (server only). Marks before sending: a repeated round never calls twice.
-- The moments, all in Brasília: the eve at 19h (only when the day was marked 2+ days ahead), the marked
-- hour, one reminder an hour later, the same hour on the other free days, and once 3 days after the
-- test ended without a plan. Whoever said "ainda não sei" is asked once, at the chosen moment.
-- Each moment is worth 2 hours; nobody is called on a day whose Foco already started.
create or replace function public.comeco_avisos_pegar(p_agora timestamptz default now())
returns table (user_id uuid, endpoint text) language plpgsql security definer set search_path to 'public' as $$
declare v_dia date := (p_agora at time zone 'America/Sao_Paulo')::date;
begin
  return query
  with momentos as (
    select c.user_id, m.quando, m.so_depois
      from public.comeco_combinados c join public.profiles p on p.user_id = c.user_id
      cross join lateral (
        select (c.dia - 1 + time '19:00') at time zone 'America/Sao_Paulo', null::timestamptz
         where c.dia > (c.marcado_em at time zone 'America/Sao_Paulo')::date + 1
        union all
        select (c.dia + make_interval(hours => c.hora + 1)) at time zone 'America/Sao_Paulo',
               (c.dia + make_interval(hours => c.hora)) at time zone 'America/Sao_Paulo'
        union all
        select (d::date + make_interval(hours => c.hora)) at time zone 'America/Sao_Paulo', null
          from generate_series(c.dia, p.trial_end, interval '1 day') d
        union all
        select (p.trial_end + 3 + make_interval(hours => c.hora)) at time zone 'America/Sao_Paulo', null where c.dia is not null
        union all
        select c.perguntar_em, null where c.dia is null
      ) m(quando, so_depois)
     where c.push_endpoint is not null and p.plan_status in ('trial', 'expired')
       and p_agora >= m.quando and p_agora < m.quando + interval '2 hours'
       and not exists (select 1 from public.challenge_sessions s where s.user_id = c.user_id and s.date = v_dia)
  ), devidos as (select mo.user_id, max(mo.quando) as quando from momentos mo
       join public.comeco_combinados c on c.user_id = mo.user_id
      where mo.so_depois is null or c.avisado_em >= mo.so_depois group by 1)
  update public.comeco_combinados c set avisado_em = p_agora from devidos d
   where d.user_id = c.user_id and (c.avisado_em is null or c.avisado_em < d.quando)
  returning c.user_id, c.push_endpoint;
end $$;

create or replace function public.comeco_aviso_morto(p_user uuid)
returns void language sql security definer set search_path to 'public' as $$
  update public.comeco_combinados set push_endpoint = null where user_id = p_user $$;

-- Server only. The first key wins: a second round started at the same time gets the one already stored.
create or replace function public.comeco_chave_do_aviso(p_privada jsonb default null, p_publica text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
begin
  if p_privada is not null and p_publica is not null then
    insert into public.comeco_chave (privada) values (p_privada) on conflict do nothing;
    if found then update public.comeco_config set vapid_publica = p_publica; end if;
  end if;
  return (select privada from public.comeco_chave);
end $$;

revoke all on function public.comeco_fim_do_teste(date, date), public._comeco_pode_marcar(uuid), public.comeco_estado(),
  public.comeco_marcar(date, integer), public.comeco_guardar_aviso(text), public.comeco_avisos_pegar(timestamptz),
  public.comeco_aviso_morto(uuid), public.comeco_chave_do_aviso(jsonb, text) from public, anon, authenticated;
grant execute on function public.comeco_estado(), public.comeco_marcar(date, integer), public.comeco_guardar_aviso(text) to authenticated;
grant execute on function public.comeco_avisos_pegar(timestamptz), public.comeco_aviso_morto(uuid), public.comeco_chave_do_aviso(jsonb, text) to service_role;
