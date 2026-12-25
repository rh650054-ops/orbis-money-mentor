-- Clã, step 1 (Rick, 25/12/2026: "Pode programar"): create a clan with a crest, invite, the weekly
-- pact, the live week, the MONTHLY clan ranking and the clan strip in the Foco.
-- His rules: 2 to 8 members (with 2 it already exists); the captain creates it; the clan decides how
-- many and which days it works; what counts is sold money, not points; every clan in ONE ranking,
-- biggest total first.
-- Sales come from the same place as the seller ranking (ranking_dia_cache for past days, today live),
-- so a day the bank corrected counts the corrected value in both.
-- Privacy: nobody can read how much another member sold; the server only returns the clan total,
-- the caller's own number and WHICH days each one sold.
-- Gate: app_settings.cla = off (default) | teste (only cla_liberados can create) | on.
-- Nothing existing is changed or removed. Rollback: supabase/rollback/rollback_20261225120000_cla_comeco.sql

create table if not exists public.clas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  brasao jsonb not null,
  capitao uuid,
  codigo text not null unique default substr(replace(gen_random_uuid()::text, '-', ''), 1, 10),
  criado_em timestamptz not null default now(),
  encerrado_em timestamptz
);
create unique index if not exists clas_nome_vivo_idx on public.clas (lower(nome)) where encerrado_em is null;

-- one row per stay: leaving closes the row, so past days keep counting for the clan they were sold in
create table if not exists public.cla_membros (
  id uuid primary key default gen_random_uuid(),
  cla_id uuid not null references public.clas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  entrou_em date not null default (now() at time zone 'America/Sao_Paulo')::date,
  saiu_em date,
  criado_em timestamptz not null default now()
);
create unique index if not exists cla_membros_um_cla_idx on public.cla_membros (user_id) where saiu_em is null;
create index if not exists cla_membros_cla_idx on public.cla_membros (cla_id);

create table if not exists public.cla_convites (
  id uuid primary key default gen_random_uuid(),
  cla_id uuid not null references public.clas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  por uuid references auth.users(id) on delete set null,
  status text not null default 'pendente' check (status in ('pendente', 'aceito', 'recusado', 'cancelado')),
  criado_em timestamptz not null default now(),
  respondido_em timestamptz
);
create unique index if not exists cla_convites_pendente_idx on public.cla_convites (cla_id, user_id) where status = 'pendente';
create index if not exists cla_convites_user_idx on public.cla_convites (user_id) where status = 'pendente';

-- the pact: which weekdays (1 = Monday .. 5 = Friday) each member votes for in that week
create table if not exists public.cla_votos (
  cla_id uuid not null references public.clas(id) on delete cascade,
  semana date not null check (extract(isodow from semana) = 1),
  user_id uuid not null references auth.users(id) on delete cascade,
  dias smallint[] not null default '{}',
  votado_em timestamptz not null default now(),
  primary key (cla_id, semana, user_id)
);

create table if not exists public.cla_semanas (
  cla_id uuid not null references public.clas(id) on delete cascade,
  semana date not null,
  cumprida boolean not null,
  fechada_em timestamptz not null default now(),
  primary key (cla_id, semana)
);

-- "o clã sentiu sua falta": at most one a day per person
create table if not exists public.cla_avisos (
  cla_id uuid not null references public.clas(id) on delete cascade,
  para uuid not null references auth.users(id) on delete cascade,
  de uuid references auth.users(id) on delete set null,
  dia date not null default (now() at time zone 'America/Sao_Paulo')::date,
  visto_em timestamptz,
  primary key (cla_id, para, dia)
);

create table if not exists public.cla_liberados (
  user_id uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);

do $$ declare t text; begin
  foreach t in array array['clas', 'cla_membros', 'cla_convites', 'cla_votos', 'cla_semanas', 'cla_avisos', 'cla_liberados'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- small helpers (server only)
create or replace function public.cla_hoje() returns date language sql stable set search_path to 'public' as $$
  select (now() at time zone 'America/Sao_Paulo')::date $$;

create or replace function public.cla_modo() returns text language sql stable security definer set search_path to 'public' as $$
  select coalesce((select value from public.app_settings where key = 'cla' and value in ('off', 'teste', 'on')), 'off') $$;

create or replace function public.cla_pode_criar(p_user uuid) returns boolean language sql stable security definer set search_path to 'public' as $$
  select case public.cla_modo() when 'on' then true when 'teste' then exists (select 1 from public.cla_liberados where user_id = p_user) else false end $$;

create or replace function public.cla_de(p_user uuid) returns uuid language sql stable security definer set search_path to 'public' as $$
  select cla_id from public.cla_membros where user_id = p_user and saiu_em is null $$;

create or replace function public.cla_brasao_ok(b jsonb) returns boolean language sql immutable set search_path to 'public' as $$
  select coalesce(jsonb_typeof(b) = 'object'
     and (select count(*) from jsonb_object_keys(b)) = 4
     and b ->> 'forma' in ('0', '1', '2', '3')
     and b ->> 'simb' = any (array['aguia','leao','lobo','touro','tubarao','pantera','notas','moeda','saco','diamante','raio','sol','fogo','foguete','punho','alvo','estrela','avante','asas','medalha','trofeu','louros','farol','caramelo'])
     and b ->> 'cor' = any (array['verde','azul','vermelho','roxo','laranja','turquesa','rosa','noite','areia','grafite'])
     and b ->> 'campo' = any (array['metade','faixa','raios','listras','ponta','quadros']), false) $$;

create or replace function public.cla_nome_ok(p_nome text, p_menos uuid default null) returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v text := regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 3 then raise exception 'nome: use pelo menos 3 letras'; end if;
  if char_length(v) > 18 then raise exception 'nome: use até 18 letras'; end if;
  if v !~ '^[[:alnum:]À-ÿ ]+$' then raise exception 'nome: use só letras, números e espaço'; end if;
  if exists (select 1 from public.clas where lower(nome) = lower(v) and encerrado_em is null and id is distinct from p_menos) then
    raise exception 'nome: já existe um clã com esse nome'; end if;
  return v;
end $$;

-- how much each person sold per day: same value as the seller ranking; today is live
create or replace function public.cla_vendas(p_users uuid[], p_de date, p_ate date)
returns table(user_id uuid, dia date, valor numeric) language sql stable security definer set search_path to 'public' as $$
  with alvo as (select x.u from unnest(p_users) x(u) left join public.profiles p on p.user_id = x.u where not coalesce(p.ranking_hidden, false)),
  ds as (
    select d.user_id, d.date::date as dia, sum(coalesce(d.total_profit, 0))::numeric as v from public.daily_sales d
     where d.user_id = any (p_users) and d.date between p_de and least(p_ate, public.cla_hoje()) group by 1, 2
  ), passado as (
    select coalesce(c.user_id, ds.user_id) as user_id, coalesce(c.dia, ds.dia) as dia, coalesce(c.valor, ds.v) as v
      from (select * from public.ranking_dia_cache where ranking_dia_cache.user_id = any (p_users) and ranking_dia_cache.dia between p_de and least(p_ate, public.cla_hoje() - 1)) c
      full join (select * from ds where ds.dia < public.cla_hoje()) ds on ds.user_id = c.user_id and ds.dia = c.dia
  ), agora as (
    select a.u as user_id, public.cla_hoje() as dia,
           greatest(coalesce((select sum(cs.total_sold) from public.challenge_sessions cs where cs.user_id = a.u and cs.date = public.cla_hoje()), 0),
                    coalesce((select ds.v from ds where ds.user_id = a.u and ds.dia = public.cla_hoje()), 0))::numeric as v
      from alvo a where public.cla_hoje() between p_de and p_ate
  )
  select t.user_id, t.dia, round(t.v, 2) from (select * from passado union all select * from agora) t join alvo on alvo.u = t.user_id where t.v > 0 $$;

-- weekday by weekday: votes, members on that day, and whether it entered the pact (more than half)
create or replace function public.cla_pacto_dias(p_cla uuid, p_semana date)
returns table(dia date, votos integer, membros integer, no_pacto boolean) language sql stable security definer set search_path to 'public' as $$
  select x.dia, x.votos, x.membros, x.votos * 2 > x.membros and x.membros >= 2 from (
    select p_semana + n - 1 as dia,
           count(*) filter (where n::smallint = any (v.dias))::int as votos, count(m.user_id)::int as membros
      from generate_series(1, 5) n
      left join public.cla_membros m on m.cla_id = p_cla and m.entrou_em <= p_semana + n - 1 and (m.saiu_em is null or m.saiu_em > p_semana + n - 1)
      left join public.cla_votos v on v.cla_id = p_cla and v.semana = p_semana and v.user_id = m.user_id
     group by n) x order by x.dia $$;

-- the week was kept when everybody worked at least as many weekdays as the pact asked of them
-- (an extra day makes up for a missed one). No pact = not kept.
create or replace function public.cla_semana_cumprida(p_cla uuid, p_semana date) returns boolean language sql stable security definer set search_path to 'public' as $$
  with p as (select dia from public.cla_pacto_dias(p_cla, p_semana) where no_pacto),
  m as (select user_id, entrou_em from public.cla_membros where cla_id = p_cla and entrou_em <= p_semana + 4 and (saiu_em is null or saiu_em > p_semana + 4)),
  v as (select user_id, dia from public.cla_vendas((select array_agg(user_id) from m), p_semana, p_semana + 4))
  select (select count(*) from m) >= 2 and exists (select 1 from p) and not exists (
    select 1 from m where (select count(*) from v where v.user_id = m.user_id and v.dia >= m.entrou_em) < (select count(*) from p where p.dia >= m.entrou_em)) $$;

create or replace function public.cla_fechar_semanas() returns integer language plpgsql security definer set search_path to 'public' as $$
declare v_sem date := date_trunc('week', public.cla_hoje())::date - 7; n integer;
begin
  insert into public.cla_semanas (cla_id, semana, cumprida)
  select c.id, v_sem, public.cla_semana_cumprida(c.id, v_sem) from public.clas c where c.encerrado_em is null
  on conflict (cla_id, semana) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- the frame of the crest grows with 4, 8 and 12 kept weeks and never goes back
create or replace function public.cla_nivel(p_cla uuid) returns integer language sql stable security definer set search_path to 'public' as $$
  select case when n >= 12 then 4 when n >= 8 then 3 when n >= 4 then 2 else 1 end
    from (select count(*) n from public.cla_semanas where cla_id = p_cla and cumprida) x $$;

-- captain left (or deleted the account): the oldest member takes over; nobody left: the clan ends
create or replace function public.cla_ajustar_capitao() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_cla uuid := coalesce(new.cla_id, old.cla_id); v_novo uuid;
begin
  if exists (select 1 from public.clas c join public.cla_membros m on m.cla_id = c.id and m.user_id = c.capitao and m.saiu_em is null where c.id = v_cla) then return null; end if;
  select user_id into v_novo from public.cla_membros where cla_id = v_cla and saiu_em is null order by entrou_em, criado_em limit 1;
  update public.clas set capitao = v_novo, encerrado_em = case when v_novo is null then now() else null end where id = v_cla;
  if v_novo is null then update public.cla_convites set status = 'cancelado', respondido_em = now() where cla_id = v_cla and status = 'pendente'; end if;
  return null;
end $$;
drop trigger if exists trg_cla_capitao on public.cla_membros;
create trigger trg_cla_capitao after insert or update or delete on public.cla_membros for each row execute function public.cla_ajustar_capitao();

create or replace function public.cla_por_dentro(p_cla uuid, p_user uuid) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  perform 1 from public.clas where id = p_cla and encerrado_em is null for update;
  if not found then raise exception 'clã: esse clã não existe mais'; end if;
  if public.cla_de(p_user) = p_cla then return; end if;
  if public.cla_de(p_user) is not null then raise exception 'clã: você já está em um clã. Saia dele antes de entrar em outro.'; end if;
  if (select count(*) from public.cla_membros where cla_id = p_cla and saiu_em is null) >= 8 then raise exception 'clã: esse clã já tem 8 pessoas'; end if;
  insert into public.cla_membros (cla_id, user_id) values (p_cla, p_user);
  update public.cla_convites set status = case when cla_id = p_cla then 'aceito' else 'cancelado' end, respondido_em = now() where user_id = p_user and status = 'pendente';
end $$;

-- ---------------------------------------------------------------- what the app calls
create or replace function public.cla_criar(p_nome text, p_brasao jsonb) returns uuid language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_nome text; nid uuid;
begin
  if me is null then raise exception 'sem login'; end if;
  if not public.cla_pode_criar(me) then raise exception 'clã: ainda não está aberto pra você criar'; end if;
  if public.cla_de(me) is not null then raise exception 'clã: você já está em um clã'; end if;
  if not public.cla_brasao_ok(p_brasao) then raise exception 'brasão: escolha de novo'; end if;
  v_nome := public.cla_nome_ok(p_nome);
  insert into public.clas (nome, brasao, capitao) values (v_nome, p_brasao, me) returning id into nid;
  perform public.cla_por_dentro(nid, me);
  return nid;
end $$;

create or replace function public.cla_editar(p_nome text, p_brasao jsonb) returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_cla uuid := public.cla_de(auth.uid());
begin
  if not exists (select 1 from public.clas where id = v_cla and capitao = me) then raise exception 'clã: só o capitão muda o nome e o brasão'; end if;
  if not public.cla_brasao_ok(p_brasao) then raise exception 'brasão: escolha de novo'; end if;
  update public.clas set nome = public.cla_nome_ok(p_nome, v_cla), brasao = p_brasao where id = v_cla;
end $$;

create or replace function public.cla_convidar(p_user uuid) returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_cla uuid := public.cla_de(auth.uid());
begin
  if me is null or v_cla is null then raise exception 'clã: você não está em um clã'; end if;
  if public.cla_modo() = 'off' then raise exception 'clã: ainda não está aberto'; end if;
  if p_user is null or p_user = me or not exists (select 1 from public.profiles where user_id = p_user) then raise exception 'convite: escolha outra pessoa'; end if;
  if public.cla_de(p_user) is not null then raise exception 'convite: essa pessoa já está em um clã'; end if;
  if (select count(*) from public.cla_membros where cla_id = v_cla and saiu_em is null) >= 8 then raise exception 'convite: o clã já tem 8 pessoas'; end if;
  if (select count(*) from public.cla_convites where por = me and criado_em > now() - interval '1 day') >= 20 then raise exception 'convite: você já chamou 20 pessoas hoje'; end if;
  if exists (select 1 from public.community_bloqueios where quem = p_user and bloqueado = me) then return; end if; -- blocked: silent, as in the community
  insert into public.cla_convites (cla_id, user_id, por) values (v_cla, p_user, me) on conflict do nothing;
end $$;

create or replace function public.cla_responder(p_convite uuid, p_aceita boolean) returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_cla uuid;
begin
  select cla_id into v_cla from public.cla_convites where id = p_convite and user_id = me and status = 'pendente' for update;
  if not found then raise exception 'convite: esse convite não vale mais'; end if;
  if p_aceita then perform public.cla_por_dentro(v_cla, me);
  else update public.cla_convites set status = 'recusado', respondido_em = now() where id = p_convite; end if;
end $$;

create or replace function public.cla_por_codigo(p_codigo text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('id', c.id, 'nome', c.nome, 'brasao', c.brasao, 'nivel', public.cla_nivel(c.id),
           'membros', (select count(*) from public.cla_membros m where m.cla_id = c.id and m.saiu_em is null),
           'capitao', (select coalesce(nickname, 'Vendedor') from public.profiles where user_id = c.capitao))
    from public.clas c where c.codigo = p_codigo and c.encerrado_em is null and auth.uid() is not null and public.cla_modo() <> 'off' $$;

create or replace function public.cla_entrar_codigo(p_codigo text) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_cla uuid;
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  if public.cla_modo() = 'off' then raise exception 'clã: ainda não está aberto'; end if;
  select id into v_cla from public.clas where codigo = p_codigo and encerrado_em is null;
  if not found then raise exception 'convite: esse link não vale mais'; end if;
  perform public.cla_por_dentro(v_cla, auth.uid());
end $$;

create or replace function public.cla_sair() returns void language sql security definer set search_path to 'public' as $$
  update public.cla_membros set saiu_em = public.cla_hoje() where user_id = auth.uid() and saiu_em is null $$;

create or replace function public.cla_remover(p_user uuid) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_cla uuid := public.cla_de(auth.uid());
begin
  if p_user = auth.uid() or not exists (select 1 from public.clas where id = v_cla and capitao = auth.uid()) then raise exception 'clã: só o capitão tira alguém'; end if;
  update public.cla_membros set saiu_em = public.cla_hoje() where user_id = p_user and cla_id = v_cla and saiu_em is null;
end $$;

-- vote: this week or the next one. A day that already started keeps the vote it had.
create or replace function public.cla_votar(p_semana date, p_dias smallint[]) returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_cla uuid := public.cla_de(auth.uid()); hoje date := public.cla_hoje(); seg date := date_trunc('week', public.cla_hoje())::date; antes smallint[]; novo smallint[];
begin
  if v_cla is null then raise exception 'pacto: você não está em um clã'; end if;
  if p_semana is null or p_semana not in (seg, seg + 7) then raise exception 'pacto: só dá pra combinar esta semana e a próxima'; end if;
  if exists (select 1 from unnest(coalesce(p_dias, '{}')) d where d is null or d not between 1 and 5) then raise exception 'pacto: escolha dias de segunda a sexta'; end if;
  select dias into antes from public.cla_votos where cla_id = v_cla and semana = p_semana and user_id = me;
  select coalesce(array_agg(n::smallint order by n), '{}') into novo from generate_series(1, 5) n
   where case when p_semana + n - 1 <= hoje then n::smallint = any (coalesce(antes, '{}')) else n::smallint = any (coalesce(p_dias, '{}')) end;
  insert into public.cla_votos (cla_id, semana, user_id, dias) values (v_cla, p_semana, me, novo)
  on conflict (cla_id, semana, user_id) do update set dias = excluded.dias, votado_em = now();
end $$;

create or replace function public.cla_cutucar(p_user uuid) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_cla uuid := public.cla_de(auth.uid());
begin
  if v_cla is null or p_user = auth.uid() or public.cla_de(p_user) is distinct from v_cla then raise exception 'clã: essa pessoa não é do seu clã'; end if;
  insert into public.cla_avisos (cla_id, para, de) values (v_cla, p_user, auth.uid()) on conflict do nothing;
end $$;

create or replace function public.cla_aviso_visto() returns void language sql security definer set search_path to 'public' as $$
  update public.cla_avisos set visto_em = now() where para = auth.uid() and visto_em is null $$;

-- what the Home needs: am I allowed, my clan, who called me
create or replace function public.cla_estado() returns jsonb language sql stable security definer set search_path to 'public' as $$
  with eu as (select auth.uid() u, public.cla_de(auth.uid()) c)
  select case when eu.u is null or public.cla_modo() = 'off' then null else jsonb_build_object(
    'pode_criar', public.cla_pode_criar(eu.u),
    'cla', (select jsonb_build_object('id', c.id, 'nome', c.nome, 'brasao', c.brasao, 'nivel', public.cla_nivel(c.id), 'sou_capitao', c.capitao = eu.u,
              'membros', (select count(*) from public.cla_membros m where m.cla_id = c.id and m.saiu_em is null),
              'na_rua', (select count(*) from public.cla_membros m join public.challenge_sessions s on s.user_id = m.user_id and s.date = public.cla_hoje() and s.status = 'active' where m.cla_id = c.id and m.saiu_em is null))
            from public.clas c where c.id = eu.c),
    'aviso', (select jsonb_build_object('de', coalesce(p.nickname, 'Seu clã')) from public.cla_avisos a left join public.profiles p on p.user_id = a.de
               where a.para = eu.u and a.cla_id = eu.c and a.visto_em is null and a.dia >= public.cla_hoje() - 1 order by a.dia desc limit 1),
    'convites', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'nome', c.nome, 'brasao', c.brasao, 'nivel', public.cla_nivel(c.id), 'por', coalesce(p.nickname, 'Um vendedor'),
              'membros', (select count(*) from public.cla_membros m where m.cla_id = c.id and m.saiu_em is null)) order by i.criado_em desc)
              from public.cla_convites i join public.clas c on c.id = i.cla_id and c.encerrado_em is null left join public.profiles p on p.user_id = i.por
             where i.user_id = eu.u and i.status = 'pendente' and eu.c is null), '[]'::jsonb)) end from eu $$;

-- the clan page: one week, day by day. Other members' amounts are never returned.
create or replace function public.cla_painel(p_semana date default null) returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_cla uuid := public.cla_de(auth.uid()); hoje date := public.cla_hoje(); seg date := date_trunc('week', coalesce(p_semana, public.cla_hoje()))::date; r jsonb;
begin
  if v_cla is null or public.cla_modo() = 'off' then return null; end if;
  with m as (select x.user_id, x.entrou_em, x.criado_em from public.cla_membros x where x.cla_id = v_cla and x.saiu_em is null),
  hist as (select x.user_id, x.entrou_em, x.saiu_em from public.cla_membros x where x.cla_id = v_cla and (x.saiu_em is null or x.saiu_em > seg)),
  v as (select w.user_id, w.dia, w.valor from public.cla_vendas((select array_agg(distinct user_id) from hist), seg, seg + 5) w
         where exists (select 1 from hist h where h.user_id = w.user_id and w.dia >= h.entrou_em and (h.saiu_em is null or w.dia < h.saiu_em)))
  select jsonb_build_object(
    'hoje', hoje, 'semana', seg,
    'cla', jsonb_build_object('id', c.id, 'nome', c.nome, 'brasao', c.brasao, 'codigo', c.codigo, 'sou_capitao', c.capitao = me, 'nivel', public.cla_nivel(c.id),
             'semanas', (select count(*) from public.cla_semanas s where s.cla_id = c.id and s.cumprida)),
    'total', coalesce((select sum(valor) from v), 0),
    'meu_hoje', coalesce((select sum(valor) from v where user_id = me and dia = hoje), 0),
    'dias', (select jsonb_agg(jsonb_build_object('dia', d.dia, 'votos', d.votos, 'membros', d.membros, 'no_pacto', d.no_pacto) order by d.dia) from public.cla_pacto_dias(v_cla, seg) d),
    'membros', (select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'nome', coalesce(p.nickname, 'Vendedor'), 'avatar', p.avatar_url, 'eu', m.user_id = me, 'capitao', m.user_id = c.capitao,
             'entrou_em', m.entrou_em, 'votou', (select to_jsonb(vt.dias) from public.cla_votos vt where vt.cla_id = v_cla and vt.semana = seg and vt.user_id = m.user_id),
             'vendeu', coalesce((select jsonb_agg(v.dia order by v.dia) from v where v.user_id = m.user_id), '[]'::jsonb),
             'na_rua', coalesce(s.status = 'active', false), 'desde', s.started_at,
             'ultima_venda', (select max(ds.created_at) from public.defcon_sales ds where ds.session_id = s.id),
             'avisado', exists (select 1 from public.cla_avisos a where a.cla_id = v_cla and a.para = m.user_id and a.dia = hoje)) order by (m.user_id = me) desc, m.criado_em)
             from m left join public.profiles p on p.user_id = m.user_id left join public.challenge_sessions s on s.user_id = m.user_id and s.date = hoje),
    'chamados', coalesce((select jsonb_agg(jsonb_build_object('user_id', i.user_id, 'nome', coalesce(p.nickname, 'Vendedor'), 'avatar', p.avatar_url) order by i.criado_em)
             from public.cla_convites i left join public.profiles p on p.user_id = i.user_id where i.cla_id = v_cla and i.status = 'pendente'), '[]'::jsonb))
    into r from public.clas c where c.id = v_cla;
  return r;
end $$;

-- who to call: sellers without a clan, most active first (days sold in the last 30), or by name
create or replace function public.cla_sugestoes(p_busca text default null) returns table(user_id uuid, nome text, avatar text, dias integer)
language sql stable security definer set search_path to 'public' as $$
  with d as (select c.user_id, count(*)::int n from public.ranking_dia_cache c where c.dia > public.cla_hoje() - 31 and c.valor > 0 group by 1)
  select p.user_id, p.nickname, p.avatar_url, coalesce(d.n, 0)
    from public.profiles p left join d on d.user_id = p.user_id
   where auth.uid() is not null and public.cla_de(auth.uid()) is not null and p.user_id <> auth.uid() and coalesce(trim(p.nickname), '') <> ''
     and not coalesce(p.ranking_hidden, false) and public.cla_de(p.user_id) is null
     and case when char_length(trim(coalesce(p_busca, ''))) >= 2 then position(lower(trim(p_busca)) in lower(p.nickname)) > 0
              else d.n > 0 and not coalesce(p.ranking_oculto, false) end
   order by coalesce(d.n, 0) desc, p.nickname limit 20 $$;

-- the month: every clan with 2+ people, one ranking, biggest total first. `ontem` = place without today's sales.
create or replace function public.cla_ranking(p_mes date default null)
returns table(cla_id uuid, nome text, brasao jsonb, nivel integer, membros integer, total numeric, hoje numeric, posicao integer, ontem integer, meu boolean)
language sql stable security definer set search_path to 'public' as $$
  with lim as (select date_trunc('month', coalesce(p_mes, public.cla_hoje()))::date de),
  mes as (select de, least((de + interval '1 month' - interval '1 day')::date, public.cla_hoje()) ate from lim),
  fica as (select x.*, mes.de, mes.ate from public.cla_membros x, mes where x.entrou_em <= mes.ate and (x.saiu_em is null or x.saiu_em > mes.de)),
  vivos as (select f.cla_id, count(*)::int n from fica f where f.saiu_em is null or f.saiu_em > f.ate group by 1 having count(*) >= 2),
  v as (select w.* from mes, public.cla_vendas((select array_agg(distinct f.user_id) from fica f join vivos using (cla_id)), mes.de, mes.ate) w),
  soma as (
    select k.cla_id, k.n, coalesce(sum(v.valor), 0) total, coalesce(sum(v.valor) filter (where v.dia = public.cla_hoje()), 0) hoje
      from vivos k left join fica f on f.cla_id = k.cla_id
      left join v on v.user_id = f.user_id and v.dia >= f.entrou_em and (f.saiu_em is null or v.dia < f.saiu_em)
     group by 1, 2
  )
  select c.id, c.nome, c.brasao, public.cla_nivel(c.id), s.n, s.total, s.hoje,
         (row_number() over (order by s.total desc, c.criado_em))::int, (row_number() over (order by s.total - s.hoje desc, c.criado_em))::int,
         c.id is not distinct from public.cla_de(auth.uid())
    from soma s join public.clas c on c.id = s.cla_id
   where auth.uid() is not null and public.cla_modo() <> 'off' order by s.total desc, c.criado_em $$;

-- the month's 3 missions of my clan
create or replace function public.cla_missoes() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare v_cla uuid := public.cla_de(auth.uid()); hoje date := public.cla_hoje(); ini date := date_trunc('month', public.cla_hoje())::date; r jsonb;
begin
  if v_cla is null or public.cla_modo() = 'off' then return null; end if;
  with m as (select user_id, entrou_em, saiu_em from public.cla_membros where cla_id = v_cla and (saiu_em is null or saiu_em > ini)),
  v as (select w.user_id, w.dia from public.cla_vendas((select array_agg(distinct user_id) from m), ini, hoje) w
         where exists (select 1 from m where m.user_id = w.user_id and w.dia >= m.entrou_em and (m.saiu_em is null or w.dia < m.saiu_em))),
  dia as (select d.dia, (select count(*) from m where m.entrou_em <= d.dia and (m.saiu_em is null or m.saiu_em > d.dia)) gente, (select count(distinct v.user_id) from v where v.dia = d.dia) na_rua
            from (select generate_series(ini, hoje, interval '1 day')::date dia) d)
  select jsonb_build_object(
    'todos_na_rua', (select min(dia) from dia where gente >= 2 and na_rua = gente),
    'pactos', (select count(*) from public.cla_semanas s where s.cla_id = v_cla and s.cumprida and s.semana + 4 >= ini),
    'dias_rua', (select count(*) from v),
    'dias_meta', 8 * (select count(*) from m where saiu_em is null)) into r;
  return r;
end $$;

-- the small crest beside a seller's name (ranking and profile); nothing for who has no clan
create or replace function public.cla_brasoes(p_users uuid[]) returns table(user_id uuid, nome text, brasao jsonb, nivel integer)
language sql stable security definer set search_path to 'public' as $$
  select m.user_id, c.nome, c.brasao, public.cla_nivel(c.id) from public.cla_membros m join public.clas c on c.id = m.cla_id
   where auth.uid() is not null and public.cla_modo() <> 'off' and m.saiu_em is null and m.user_id = any (p_users[1:400]) $$;

do $$ declare f text; begin
  -- server only
  foreach f in array array['cla_hoje()', 'cla_modo()', 'cla_pode_criar(uuid)', 'cla_de(uuid)', 'cla_brasao_ok(jsonb)', 'cla_nome_ok(text,uuid)', 'cla_vendas(uuid[],date,date)',
    'cla_pacto_dias(uuid,date)', 'cla_semana_cumprida(uuid,date)', 'cla_fechar_semanas()', 'cla_nivel(uuid)', 'cla_ajustar_capitao()', 'cla_por_dentro(uuid,uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['cla_criar(text,jsonb)', 'cla_editar(text,jsonb)', 'cla_convidar(uuid)', 'cla_responder(uuid,boolean)', 'cla_por_codigo(text)', 'cla_entrar_codigo(text)', 'cla_sair()',
    'cla_remover(uuid)', 'cla_votar(date,smallint[])', 'cla_cutucar(uuid)', 'cla_aviso_visto()', 'cla_estado()', 'cla_painel(date)', 'cla_sugestoes(text)', 'cla_ranking(date)', 'cla_missoes()', 'cla_brasoes(uuid[])'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- Monday 06h (Brasília): last week's pact becomes kept / not kept
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('cla-fechar-semanas', '0 9 * * 1', $c$ select public.cla_fechar_semanas(); $c$);
  end if;
end $$;
