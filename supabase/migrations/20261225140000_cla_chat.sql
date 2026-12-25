-- Clã chat (Rick, 25/12/2026: "acho legal no clã ter um chat por mensagem", then "Sim, com os avisos").
-- Only members read and write. Game notices (who went out, who hit the goal, who joined, week kept) are
-- worked out when the chat is read, from data that already exists: nothing is stored and no amount is shown.
-- Store rules (Apple 1.2, Google UGC): the community's word filter, report, block and team queue now also
-- cover clan messages and clan NAMES. Messages are deleted after 30 days (kept while a report is open).
-- Changes one existing function: cla_nome_ok also refuses offensive names.
-- Gate: app_settings.cla_chat = 'on' opens the chat; anything else keeps it closed. The report of a clan NAME and
-- the team queue work with the chat closed.
-- Rollback: supabase/rollback/rollback_20261225140000_cla_chat.sql

create table if not exists public.cla_mensagens (
  id bigint generated always as identity primary key,
  cla_id uuid not null references public.clas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  texto text not null check (char_length(texto) between 1 and 200),
  escondida boolean not null default false,
  criado_em timestamptz not null default now()
);
create index if not exists cla_mensagens_cla_idx on public.cla_mensagens (cla_id, id desc);
create index if not exists cla_mensagens_user_idx on public.cla_mensagens (user_id, criado_em desc);

create table if not exists public.cla_chat_vistos (
  cla_id uuid not null references public.clas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  ate bigint not null default 0,
  primary key (cla_id, user_id)
);

-- a report is about ONE thing: a message, or the name of a clan (then mensagem_id is null)
create table if not exists public.cla_denuncias (
  id bigint generated always as identity primary key,
  denunciante uuid not null references auth.users(id) on delete cascade,
  cla_id uuid not null references public.clas(id) on delete cascade,
  mensagem_id bigint references public.cla_mensagens(id) on delete cascade,
  motivo text not null check (motivo in ('ofensivo', 'golpe', 'spam', 'sexual', 'outro')),
  status text not null default 'aberta' check (status in ('aberta', 'removida', 'mantida')),
  criado_em timestamptz not null default now()
);
create unique index if not exists cla_denuncias_mensagem_idx on public.cla_denuncias (mensagem_id, denunciante) where mensagem_id is not null;
create unique index if not exists cla_denuncias_nome_idx on public.cla_denuncias (cla_id, denunciante) where mensagem_id is null and status = 'aberta';

do $$ declare t text; begin
  foreach t in array array['cla_mensagens', 'cla_chat_vistos', 'cla_denuncias'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

create or replace function public.cla_chat_aberto() returns boolean language sql stable security definer set search_path to 'public' as $$
  select public.cla_modo() <> 'off' and exists (select 1 from public.app_settings where key = 'cla_chat' and value = 'on') $$;

-- when my stay in the clan started (nothing while the chat is closed): what was said before I joined is not mine to read
create or replace function public.cla_estadia(p_user uuid) returns table(cla_id uuid, desde timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select m.cla_id, m.criado_em from public.cla_membros m where m.user_id = p_user and m.saiu_em is null and public.cla_chat_aberto() $$;

create or replace function public.cla_chat() returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_cla uuid; v_desde timestamptz; hoje date := public.cla_hoje(); r jsonb;
begin
  select e.cla_id, e.desde into v_cla, v_desde from public.cla_estadia(me) e;
  if v_cla is null then return null; end if;
  with bloq as (select b.bloqueado from public.community_bloqueios b where b.quem = me),
  msg as (select g.* from public.cla_mensagens g where g.cla_id = v_cla and g.criado_em >= v_desde and not g.escondida
             and g.user_id not in (select bloqueado from bloq) order by g.id desc limit 100),
  gente as (select m.user_id, m.entrou_em, m.criado_em, coalesce(p.nickname, 'Vendedor') nome from public.cla_membros m left join public.profiles p on p.user_id = m.user_id
             where m.cla_id = v_cla and m.saiu_em is null and not coalesce(p.ranking_hidden, false) and m.user_id not in (select bloqueado from bloq)),
  dia as (select g.nome, g.user_id, s.id, s.date, s.started_at, s.daily_goal > 0 and s.total_sold >= s.daily_goal as bateu,
                 coalesce((select min(x.em) from (select ds.created_at em, sum(ds.amount) over (order by ds.created_at, ds.id) ate from public.defcon_sales ds where ds.session_id = s.id) x where x.ate >= s.daily_goal), s.ended_at, s.updated_at) quando
            from gente g join public.challenge_sessions s on s.user_id = g.user_id and s.date > hoje - 7 and s.date <= hoje and s.date >= g.entrou_em),
  avisos as (
    select 'saiu' tipo, d.nome, d.started_at em, 'saiu:' || d.id id from dia d where d.date = hoje
    union all select 'meta', d.nome, d.quando, 'meta:' || d.id from dia d where d.bateu
    union all select 'entrou', g.nome, g.criado_em, 'entrou:' || g.user_id from gente g join public.clas c on c.id = v_cla where g.criado_em > now() - interval '7 days' and g.criado_em > c.criado_em
    union all select 'semana', null, w.fechada_em, 'semana:' || w.semana from public.cla_semanas w where w.cla_id = v_cla and w.cumprida and w.fechada_em > now() - interval '7 days')
  select jsonb_build_object(
    'mensagens', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'user_id', g.user_id, 'nome', coalesce(p.nickname, 'Vendedor'), 'avatar', p.avatar_url, 'eu', g.user_id = me,
        'denunciada', d.id is not null, 'texto', case when d.id is null then g.texto else '' end, 'em', g.criado_em) order by g.id)
        from msg g left join public.profiles p on p.user_id = g.user_id left join public.cla_denuncias d on d.mensagem_id = g.id and d.denunciante = me), '[]'::jsonb),
    'avisos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'tipo', a.tipo, 'nome', a.nome, 'em', a.em) order by a.em) from avisos a where a.em >= v_desde), '[]'::jsonb),
    'bloqueados', coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'nome', coalesce(p.nickname, 'Vendedor')) order by m.criado_em)
        from public.cla_membros m left join public.profiles p on p.user_id = m.user_id where m.cla_id = v_cla and m.saiu_em is null and m.user_id in (select bloqueado from bloq)), '[]'::jsonb)) into r;
  return r;
end $$;

-- the number on the balloon: messages of others that I have not opened yet. -1 = the chat is closed.
create or replace function public.cla_chat_novas() returns integer language sql stable security definer set search_path to 'public' as $$
  select case when public.cla_chat_aberto() then count(*)::int else -1 end from public.cla_estadia(auth.uid()) e join public.cla_mensagens g on g.cla_id = e.cla_id and g.criado_em >= e.desde
   where not g.escondida and g.user_id <> auth.uid()
     and g.id > coalesce((select v.ate from public.cla_chat_vistos v where v.cla_id = e.cla_id and v.user_id = auth.uid()), 0)
     and not exists (select 1 from public.community_bloqueios b where b.quem = auth.uid() and b.bloqueado = g.user_id) $$;

create or replace function public.cla_chat_visto(p_ate bigint) returns void language sql security definer set search_path to 'public' as $$
  insert into public.cla_chat_vistos (cla_id, user_id, ate)
  select e.cla_id, auth.uid(), least(p_ate, (select max(g.id) from public.cla_mensagens g where g.cla_id = e.cla_id)) from public.cla_estadia(auth.uid()) e
   where p_ate is not null and exists (select 1 from public.cla_mensagens g where g.cla_id = e.cla_id)
  on conflict (cla_id, user_id) do update set ate = greatest(cla_chat_vistos.ate, excluded.ate) $$;

create or replace function public.cla_chat_enviar(p_texto text) returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_cla uuid; v text := btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g'));
begin
  select e.cla_id into v_cla from public.cla_estadia(me) e;
  if v_cla is null then raise exception 'chat: você não está em um clã'; end if;
  if v = '' then raise exception 'chat: escreva alguma coisa'; end if;
  if char_length(v) > 200 then raise exception 'chat: use até 200 letras'; end if;
  perform pg_advisory_xact_lock(hashtext('cla_chat:' || me));
  if (select count(*) from public.cla_mensagens where user_id = me and criado_em > now() - interval '1 minute') >= 15 then raise exception 'chat: calma, espere um minuto pra mandar mais'; end if;
  insert into public.cla_mensagens (cla_id, user_id, texto) values (v_cla, me, public.filter_profanity(v));
end $$;

-- same rule as the community: 3 different people hide it until the team decides. In a small clan the team is the way.
create or replace function public.cla_chat_denunciar(p_mensagem bigint, p_motivo text) returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_autor uuid; v_cla uuid;
begin
  select g.user_id, g.cla_id into v_autor, v_cla from public.cla_estadia(me) e join public.cla_mensagens g on g.cla_id = e.cla_id and g.criado_em >= e.desde where g.id = p_mensagem;
  if v_autor is null then raise exception 'chat: essa mensagem não existe mais'; end if;
  if v_autor = me then raise exception 'chat: não dá pra denunciar a própria mensagem'; end if;
  insert into public.cla_denuncias (denunciante, cla_id, mensagem_id, motivo) values (me, v_cla, p_mensagem, coalesce(nullif(p_motivo, ''), 'outro')) on conflict do nothing;
  if (select count(*) from public.cla_denuncias where mensagem_id = p_mensagem and status = 'aberta') >= 3 then update public.cla_mensagens set escondida = true where id = p_mensagem; end if;
end $$;

-- the name of any clan. It never disappears by itself (rivals could abuse that): the team decides.
create or replace function public.cla_denunciar_nome(p_cla uuid, p_motivo text) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or public.cla_modo() = 'off' or not exists (select 1 from public.clas where id = p_cla and encerrado_em is null) then raise exception 'clã: esse clã não existe mais'; end if;
  if public.cla_de(auth.uid()) = p_cla then raise exception 'clã: esse é o seu clã. Peça pro capitão mudar o nome.'; end if;
  if (select count(*) from public.cla_denuncias where denunciante = auth.uid() and criado_em > now() - interval '1 day') >= 20 then raise exception 'denúncia: você já mandou 20 hoje'; end if;
  insert into public.cla_denuncias (denunciante, cla_id, motivo) values (auth.uid(), p_cla, coalesce(nullif(p_motivo, ''), 'outro')) on conflict do nothing;
end $$;

-- the same list of blocked people as the community, so blocking counts in both places
create or replace function public.cla_chat_bloquear(p_user uuid, p_bloquear boolean default true) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or p_user is null or p_user = auth.uid() then raise exception 'chat: escolha outra pessoa'; end if;
  if not p_bloquear then delete from public.community_bloqueios where quem = auth.uid() and bloqueado = p_user; return; end if;
  if public.cla_de(auth.uid()) is null or not exists (select 1 from public.cla_membros where cla_id = public.cla_de(auth.uid()) and user_id = p_user) then raise exception 'chat: essa pessoa não é do seu clã'; end if;
  insert into public.community_bloqueios (quem, bloqueado) values (auth.uid(), p_user) on conflict do nothing;
end $$;

create or replace function public.cla_chat_limpar() returns integer language plpgsql security definer set search_path to 'public' as $$
declare n integer;
begin
  delete from public.cla_mensagens g where g.criado_em < now() - interval '30 days' and not exists (select 1 from public.cla_denuncias d where d.mensagem_id = g.id and d.status = 'aberta');
  get diagnostics n = row_count;
  return n;
end $$;

-- offensive names stop at the door too (same list of words as the community)
create or replace function public.cla_nome_ok(p_nome text, p_menos uuid default null) returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v text := regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 3 then raise exception 'nome: use pelo menos 3 letras'; end if;
  if char_length(v) > 18 then raise exception 'nome: use até 18 letras'; end if;
  if v !~ '^[[:alnum:]À-ÿ ]+$' then raise exception 'nome: use só letras, números e espaço'; end if;
  if public.filter_profanity(v) <> v then raise exception 'nome: esse nome não pode. Escolha outro.'; end if;
  if exists (select 1 from public.clas where lower(nome) = lower(v) and encerrado_em is null and id is distinct from p_menos) then
    raise exception 'nome: já existe um clã com esse nome'; end if;
  return v;
end $$;

-- ---------------------------------------------------------------- team (CRM › Admin › Denúncias)
create or replace function public.admin_cla_denuncias() returns table(mensagem_id bigint, cla_id uuid, cla text, autor text, texto text, motivos text, denuncias integer, escondido boolean, primeira timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select d.mensagem_id, d.cla_id, c.nome, coalesce(p.nickname, 'Vendedor'), g.texto, string_agg(distinct d.motivo, ', '), count(*)::int, coalesce(g.escondida, false), min(d.criado_em)
    from public.cla_denuncias d join public.clas c on c.id = d.cla_id
    left join public.cla_mensagens g on g.id = d.mensagem_id left join public.profiles p on p.user_id = coalesce(g.user_id, c.capitao)
   where d.status = 'aberta' and public.is_orbis_admin()
   group by d.mensagem_id, d.cla_id, c.nome, p.nickname, g.texto, g.escondida order by min(d.criado_em) $$;

-- remove: the message stays hidden; an offensive name becomes "Clã" + a code until the captain picks another
create or replace function public.admin_cla_denuncia_resolver(p_mensagem bigint, p_cla uuid, p_remover boolean) returns void language plpgsql security definer set search_path to 'public' as $$
begin
  if not public.is_orbis_admin() then raise exception 'apenas admin'; end if;
  if p_mensagem is not null then update public.cla_mensagens set escondida = p_remover where id = p_mensagem;
  elsif p_remover then update public.clas set nome = 'Clã ' || upper(substr(codigo, 1, 8)) where id = p_cla; end if;
  update public.cla_denuncias set status = case when p_remover then 'removida' else 'mantida' end
   where status = 'aberta' and case when p_mensagem is not null then mensagem_id = p_mensagem else mensagem_id is null and cla_id = p_cla end;
end $$;

do $$ declare f text; begin
  foreach f in array array['cla_chat_aberto()', 'cla_estadia(uuid)', 'cla_chat_limpar()', 'cla_nome_ok(text,uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
  end loop;
  foreach f in array array['cla_chat()', 'cla_chat_novas()', 'cla_chat_visto(bigint)', 'cla_chat_enviar(text)', 'cla_chat_denunciar(bigint,text)', 'cla_denunciar_nome(uuid,text)', 'cla_chat_bloquear(uuid,boolean)',
    'admin_cla_denuncias()', 'admin_cla_denuncia_resolver(bigint,uuid,boolean)'] loop
    execute 'revoke all on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

-- every day 04h20 (Brasília)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('cla-chat-limpar', '20 7 * * *', $c$ select public.cla_chat_limpar(); $c$);
  end if;
end $$;
