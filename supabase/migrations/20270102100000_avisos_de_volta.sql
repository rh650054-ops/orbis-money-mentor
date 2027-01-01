-- 01/01/2027 (Rick, "Programar"): VANT calls back the subscriber who stopped selling, on the 3rd and on
-- the 7th WORKING day without a sale. Two calls per pause, never more.
-- Off by default: nothing changes until comeco_config.avisos_de_volta = true.
--   * A working day is the one of the streak (constancia_dia_trabalho): a day off never counts.
--   * Exactly the 3rd and the 7th day: turning it on never calls whoever stopped long ago.
--   * "Dei uma parada" silences everything; a marked day silences until that day. Both belong to the
--     pause (the last sale): the next sale clears them by itself.
--   * Whoever is in the test keeps the notices of the start (comeco_avisos_pegar). Here, subscribers only.
alter table public.comeco_config add column avisos_de_volta boolean not null default false;

create table public.volta_avisos (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ligado boolean not null default true,   -- the switch in Configurações
  push_endpoint text,                     -- this phone; empty = the one accepted in the start, if any
  pausa date,                             -- last sale the answers and marks below belong to
  parada boolean not null default false,  -- "dei uma parada"
  volta_dia date,
  volta_hora smallint check (volta_hora between 5 and 22),
  chamou_3 timestamptz,
  chamou_7 timestamptz,
  chamou_volta timestamptz,
  check ((volta_dia is null) = (volta_hora is null))
);
-- No policy on purpose: read and written only through the functions below.
alter table public.volta_avisos enable row level security;
revoke all on public.volta_avisos from public, anon, authenticated;

-- Last day with a sale, closed or still open in the Foco. Null = never sold.
create or replace function public._volta_ultima_venda(p_user uuid)
returns date language sql stable security definer set search_path to 'public' as $$
  select greatest(
    (select max(s.date) from public.daily_sales s where s.user_id = p_user and coalesce(s.total_profit, 0) + coalesce(s.total_debt, 0) > 0),
    (select max((d.created_at at time zone 'America/Sao_Paulo')::date) from public.defcon_sales d
      where d.user_id = p_user and d.amount > 0 and not d.late and coalesce(d.method, '') <> 'gorjeta'))
$$;

-- The nth working day after the last sale (null past 60 days: nobody is called that late).
create or replace function public._volta_dia_util(p_user uuid, p_ultima date, p_n integer)
returns date language sql stable security definer set search_path to 'public' as $$
  select d::date from generate_series(p_ultima + 1, p_ultima + 60, interval '1 day') d
   where public.constancia_dia_trabalho(p_user, d::date) order by d offset p_n - 1 limit 1
$$;

-- The hour this person usually starts: the middle one of the first sales of the last 60 days. 9h without any.
create or replace function public._volta_hora(p_user uuid, p_ultima date)
returns integer language sql stable security definer set search_path to 'public' as $$
  select least(20, greatest(8, coalesce((
    select percentile_disc(0.5) within group (order by x.h)::int from (
      select min(extract(hour from d.created_at at time zone 'America/Sao_Paulo')) as h from public.defcon_sales d
       where d.user_id = p_user and d.amount > 0 and not d.late and d.created_at >= p_ultima - 60
       group by (d.created_at at time zone 'America/Sao_Paulo')::date) x), 9)))
$$;

create or replace function public._volta_vale(p_user uuid)
returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.profiles p cross join public.comeco_config c
    where p.user_id = p_user and c.avisos_de_volta and p.plan_status = 'active' and not coalesce(p.is_demo, false))
$$;

-- What the screens show. Null = switched off, not a subscriber or never sold: the app stays as it is.
create or replace function public.volta_estado()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; ultima date; v public.volta_avisos;
  minha boolean; parado int; pro boolean := false; md_dia int; md_valor numeric; m_un int; m_valor numeric; m_nome text; v_hora int;
begin
  if u is null or not public._volta_vale(u) then return null; end if;
  ultima := public._volta_ultima_venda(u);
  if ultima is null then return null; end if;
  select * into v from public.volta_avisos where user_id = u;
  minha := v.pausa is not distinct from ultima;
  select count(*)::int into parado from generate_series(greatest(ultima + 1, hoje - 60), hoje, interval '1 day') d
   where public.constancia_dia_trabalho(u, d::date);
  if parado >= 3 then
    pro := public.vant_recursos_pro(u);
    -- the weekday that sells most, on average, in the 60 days before the pause
    select extract(dow from s.date)::int as dia, round(avg(coalesce(s.total_profit, 0) + coalesce(s.total_debt, 0))) as valor into md_dia, md_valor
      from public.daily_sales s where s.user_id = u and s.date > ultima - 60 and coalesce(s.total_profit, 0) + coalesce(s.total_debt, 0) > 0
     group by 1 order by 2 desc limit 1;
  end if;
  if pro then
    select sum(p.stock_quantity)::int as unidades, round(sum(p.stock_quantity * p.sale_price), 2) as valor,
           case when count(*) = 1 then min(p.name) end as nome into m_un, m_valor, m_nome
      from public.products p where p.user_id = u and p.is_active and p.controla_estoque and p.stock_quantity > 0;
    select extract(hour from d.created_at at time zone 'America/Sao_Paulo')::int into v_hora from public.defcon_sales d
     where d.user_id = u and d.amount > 0 and not d.late and coalesce(d.method, '') <> 'gorjeta' and d.created_at >= ultima - 60
     group by 1 order by sum(d.amount) desc limit 1;
  end if;
  return jsonb_build_object(
    'hoje', hoje, 'ultima', ultima, 'parado', parado,
    'parada', minha and coalesce(v.parada, false),
    'volta', case when minha and v.volta_dia is not null then jsonb_build_object('dia', v.volta_dia, 'hora', v.volta_hora) end,
    'hora', public._volta_hora(u, ultima),
    'terceiro', public._volta_dia_util(u, ultima, 3), 'setimo', public._volta_dia_util(u, ultima, 7),
    'dias', (select coalesce(jsonb_agg(x.d order by x.d), '[]'::jsonb) from (select d::date as d from generate_series(hoje + 1, hoje + 21, interval '1 day') d
              where public.constancia_dia_trabalho(u, d::date) order by d limit 6) x),
    'ligado', coalesce(v.ligado, true),
    'tem_aviso', coalesce(v.ligado, true) and coalesce(v.push_endpoint, (select c.push_endpoint from public.comeco_combinados c where c.user_id = u)) is not null,
    'chave', (select vapid_publica from public.comeco_config),
    'lugar', (select l.posicao_faturamento from public.leaderboard_stats l where l.user_id = u and l.mes_referencia = to_char(hoje, 'YYYY-MM') and l.dias_trabalhados_mes > 0),
    'melhor_dia', case when md_valor > 0 then jsonb_build_object('dia', md_dia, 'valor', md_valor) end,
    'melhor_hora', v_hora,
    'mercadoria', case when m_un > 0 then jsonb_build_object('unidades', m_un, 'valor', m_valor, 'nome', m_nome) end);
end $$;

-- 'dia' = marked a day; 'parada' = "dei uma parada"; 'limpar' = takes the answer back.
create or replace function public.volta_responder(p_resposta text, p_dia date default null, p_hora integer default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; ultima date;
begin
  if u is null then raise exception 'sem_login'; end if;
  if not public._volta_vale(u) then raise exception 'fora_da_regra'; end if;
  if p_resposta is null or p_resposta not in ('dia', 'parada', 'limpar') then raise exception 'resposta_invalida'; end if;
  if p_resposta = 'dia' and (p_dia is null or p_hora is null or p_dia <= hoje or p_dia > hoje + 30 or p_hora not between 5 and 22) then raise exception 'dia_ou_hora_invalido'; end if;
  ultima := public._volta_ultima_venda(u);
  if ultima is null then raise exception 'fora_da_regra'; end if;
  insert into public.volta_avisos as v (user_id, pausa, parada, volta_dia, volta_hora)
  values (u, ultima, p_resposta = 'parada', case when p_resposta = 'dia' then p_dia end, case when p_resposta = 'dia' then p_hora end)
  on conflict (user_id) do update set parada = excluded.parada, volta_dia = excluded.volta_dia, volta_hora = excluded.volta_hora, chamou_volta = null,
    chamou_3 = case when v.pausa = excluded.pausa then v.chamou_3 end, chamou_7 = case when v.pausa = excluded.pausa then v.chamou_7 end, pausa = excluded.pausa;
  return public.volta_estado();
end $$;

-- The phone's address (same rule as comeco_guardar_aviso), or only the switch when there is no address.
create or replace function public.volta_ligar(p_ligado boolean, p_endpoint text default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'sem_login'; end if;
  if p_ligado is null then raise exception 'resposta_invalida'; end if;
  if not public._volta_vale(u) then raise exception 'fora_da_regra'; end if;
  if p_endpoint is not null and (length(p_endpoint) > 1000 or p_endpoint !~
     '^https://([a-z0-9-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com)/') then raise exception 'endereco_invalido'; end if;
  insert into public.volta_avisos as v (user_id, ligado, push_endpoint) values (u, p_ligado, p_endpoint)
  on conflict (user_id) do update set ligado = excluded.ligado, push_endpoint = coalesce(excluded.push_endpoint, v.push_endpoint);
end $$;

-- Who to call now (server only). Marks before sending: a repeated round never calls twice.
-- Each moment is worth 2 hours; nobody is called on a day whose Foco already started.
create or replace function public.volta_avisos_pegar(p_agora timestamptz default now())
returns table (user_id uuid, endpoint text) language plpgsql security definer set search_path to 'public' as $$
declare v_dia date := (p_agora at time zone 'America/Sao_Paulo')::date;
begin
  return query
  with gente as materialized (
    select p.user_id, coalesce(v.push_endpoint, c.push_endpoint) as endpoint, public._volta_ultima_venda(p.user_id) as ultima,
           v.pausa, v.parada, v.volta_dia, v.volta_hora, v.chamou_3, v.chamou_7, v.chamou_volta
      from public.profiles p
      left join public.volta_avisos v on v.user_id = p.user_id
      left join public.comeco_combinados c on c.user_id = p.user_id
     where coalesce(v.push_endpoint, c.push_endpoint) is not null and coalesce(v.ligado, true) and public._volta_vale(p.user_id)
       and not exists (select 1 from public.challenge_sessions s where s.user_id = p.user_id and s.date = v_dia)
  ), devidos as (
    select g.user_id, g.endpoint, g.ultima, m.tipo
      from gente g cross join lateral (select g.pausa is not distinct from g.ultima as minha) x
      cross join lateral (
        select 'volta' as tipo, g.volta_hora::int as hora
         where x.minha and not g.parada and g.volta_dia = v_dia and g.chamou_volta is null
        union all
        select n.tipo, public._volta_hora(g.user_id, g.ultima)
          from (values ('3', 3, g.chamou_3), ('7', 7, g.chamou_7)) n(tipo, qual, chamou)
         where not (x.minha and (g.parada or coalesce(g.volta_dia >= v_dia, false) or n.chamou is not null))
           and public._volta_dia_util(g.user_id, g.ultima, n.qual) = v_dia
      ) m
     where g.ultima < v_dia
       and p_agora >= (v_dia + make_interval(hours => m.hora)) at time zone 'America/Sao_Paulo'
       and p_agora < (v_dia + make_interval(hours => m.hora + 2)) at time zone 'America/Sao_Paulo'
  ), marcou as (
    insert into public.volta_avisos as v (user_id, pausa, chamou_3, chamou_7, chamou_volta)
    select d.user_id, d.ultima, case when d.tipo = '3' then p_agora end, case when d.tipo = '7' then p_agora end, case when d.tipo = 'volta' then p_agora end from devidos d
    on conflict on constraint volta_avisos_pkey do update set
      chamou_3 = coalesce(excluded.chamou_3, case when v.pausa = excluded.pausa then v.chamou_3 end),
      chamou_7 = coalesce(excluded.chamou_7, case when v.pausa = excluded.pausa then v.chamou_7 end),
      chamou_volta = coalesce(excluded.chamou_volta, case when v.pausa = excluded.pausa then v.chamou_volta end),
      parada = v.parada and v.pausa = excluded.pausa,
      volta_dia = case when v.pausa = excluded.pausa then v.volta_dia end, volta_hora = case when v.pausa = excluded.pausa then v.volta_hora end,
      pausa = excluded.pausa
      -- two rounds at the same moment: the second finds the mark of the first and calls nobody
      where v.pausa is distinct from excluded.pausa or (excluded.chamou_3 is not null and v.chamou_3 is null)
         or (excluded.chamou_7 is not null and v.chamou_7 is null) or (excluded.chamou_volta is not null and v.chamou_volta is null)
    returning v.user_id)
  select d.user_id, d.endpoint from devidos d join marcou k on k.user_id = d.user_id;
end $$;

-- A phone that turned the notice off leaves both lists (same function the start already uses).
create or replace function public.comeco_aviso_morto(p_user uuid)
returns void language sql security definer set search_path to 'public' as $$
  update public.comeco_combinados set push_endpoint = null where user_id = p_user;
  update public.volta_avisos set push_endpoint = null where user_id = p_user $$;

revoke all on function public._volta_ultima_venda(uuid), public._volta_dia_util(uuid, date, integer), public._volta_hora(uuid, date), public._volta_vale(uuid),
  public.volta_estado(), public.volta_responder(text, date, integer), public.volta_ligar(boolean, text), public.volta_avisos_pegar(timestamptz),
  public.comeco_aviso_morto(uuid) from public, anon, authenticated;
grant execute on function public.volta_estado(), public.volta_responder(text, date, integer), public.volta_ligar(boolean, text) to authenticated;
grant execute on function public.volta_avisos_pegar(timestamptz), public.comeco_aviso_morto(uuid) to service_role;
