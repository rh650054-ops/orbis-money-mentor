-- X1 de times (Rick, 19/12/2026): a Sala ganha o modo "Por times" — ex.: SP x RJ x MG, 2 em cada.
-- Rules he set: the team scores the SUM of what its members sold in the day's DEFCON; the team name
-- can be edited. Who builds the teams: the owner creates them and calls each person already into a
-- team; whoever enters by the link picks a team with a free spot.
-- Same limits as any Sala: VANT Pro only (trigger x1_exigir_pro), 2 to 8 people in all, opens and
-- takes entries until 18h, at most 3 rooms a day, points only (team rooms never take a stake).
-- Nothing is removed: "cada um por si" rooms (modo 'solo', the default) and the 1x1 X1 are unchanged.
-- Rollback: supabase/rollback/rollback_20261219140000_x1_sala_times.sql

alter table public.x1_salas add column if not exists modo text not null default 'solo';
alter table public.x1_salas drop constraint if exists x1_salas_modo_check;
alter table public.x1_salas add constraint x1_salas_modo_check check (modo in ('solo', 'times'));
alter table public.x1_salas add column if not exists por_time integer;

create table if not exists public.x1_sala_times (
  id uuid primary key default gen_random_uuid(),
  sala_id uuid not null references public.x1_salas(id) on delete cascade,
  nome text not null,
  ordem integer not null,
  total numeric,
  posicao integer,
  created_at timestamptz not null default now(),
  unique (sala_id, ordem)
);
alter table public.x1_sala_times enable row level security;
revoke all on public.x1_sala_times from anon, authenticated;

alter table public.x1_sala_participantes add column if not exists time_id uuid references public.x1_sala_times(id) on delete set null;
create index if not exists x1_sala_participantes_time_idx on public.x1_sala_participantes (time_id);

-- ---------------------------------------------------------------- open a team room
-- p_times: the team names (2 to 4). p_meu_time: the owner's team (1-based). p_convites: [{"user_id": uuid, "time": 1-based}]
create or replace function public.x1_sala_criar_times(p_nome text, p_times text[], p_por_time integer, p_meu_time integer default 1, p_convites jsonb default '[]'::jsonb)
returns uuid language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; n int := coalesce(array_length(p_times, 1), 0);
        nid uuid; ids uuid[] := '{}'; tid uuid; i int; c jsonb; u uuid; t int; usados int[];
begin
  if me is null then raise exception 'sem login'; end if;
  if n < 2 or n > 4 then raise exception 'times: de 2 a 4 times'; end if;
  if p_por_time is null or p_por_time < 1 or p_por_time > 4 then raise exception 'times: de 1 a 4 pessoas por time'; end if;
  if n * p_por_time > 8 then raise exception 'times: a sala vai até 8 pessoas (% times de % = %)', n, p_por_time, n * p_por_time; end if;
  if p_meu_time is null or p_meu_time < 1 or p_meu_time > n then raise exception 'times: escolha o seu time'; end if;
  if extract(hour from public.x1_sala_agora_brt()) >= 18 then raise exception 'horario: sala só abre até 18h. Amanhã cedo você abre outra.'; end if;
  if (select count(*) from public.x1_sala_participantes p join public.x1_salas s on s.id = p.sala_id
      where p.user_id = me and p.status = 'dentro' and s.scheduled_date = hoje and s.status = 'open') >= 3 then
    raise exception 'limite: você já está em 3 salas hoje.'; end if;

  insert into public.x1_salas (dono, nome, scheduled_date, stakes_amount, vagas, modo, por_time)
  values (me, coalesce(nullif(left(trim(p_nome), 40), ''), 'X1 de times'), hoje, 0, n * p_por_time, 'times', p_por_time)
  returning id into nid;
  for i in 1..n loop
    insert into public.x1_sala_times (sala_id, nome, ordem)
    values (nid, coalesce(nullif(left(trim(p_times[i]), 24), ''), 'Time ' || i), i) returning id into tid;
    ids := ids || tid;
  end loop;

  usados := array_fill(0, array[n]);
  usados[p_meu_time] := 1;
  insert into public.x1_sala_participantes (sala_id, user_id, status, entrou_em, time_id) values (nid, me, 'dentro', now(), ids[p_meu_time]);

  for c in select * from jsonb_array_elements(coalesce(p_convites, '[]'::jsonb)) loop
    u := nullif(c ->> 'user_id', '')::uuid;
    t := nullif(c ->> 'time', '')::int;
    if u is null or u = me then continue; end if;
    if t is null or t < 1 or t > n then raise exception 'times: convite sem time'; end if;
    if usados[t] >= p_por_time then
      raise exception 'time cheio: o time % tem % %', t, p_por_time, case when p_por_time = 1 then 'vaga' else 'vagas' end;
    end if;
    insert into public.x1_sala_participantes (sala_id, user_id, status, convidado_por, time_id)
    values (nid, u, 'convidado', me, ids[t]) on conflict do nothing;
    if found then usados[t] := usados[t] + 1; end if;
  end loop;
  return nid;
end $$;

-- ---------------------------------------------------------------- enter a team room
-- p_time null = the team the person was called into.
create or replace function public.x1_sala_entrar_time(p_id uuid, p_time uuid default null)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s public.x1_salas; hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_time uuid; dentro int; no_time int;
begin
  if me is null then raise exception 'sem login'; end if;
  select * into s from public.x1_salas where id = p_id for update;
  if not found or s.status <> 'open' then raise exception 'sala fechada'; end if;
  if s.modo <> 'times' then raise exception 'essa sala não é de times'; end if;
  if s.scheduled_date <> hoje then raise exception 'essa sala era de outro dia'; end if;
  if extract(hour from public.x1_sala_agora_brt()) >= 18 then raise exception 'horario: entrada só até 18h.'; end if;
  if exists (select 1 from public.x1_sala_participantes where sala_id = p_id and user_id = me and status = 'dentro') then return; end if;
  v_time := coalesce(p_time, (select time_id from public.x1_sala_participantes where sala_id = p_id and user_id = me));
  if v_time is null then raise exception 'time: escolha um time pra entrar'; end if;
  if not exists (select 1 from public.x1_sala_times where id = v_time and sala_id = p_id) then raise exception 'time: esse time não é dessa sala'; end if;
  select count(*) into dentro from public.x1_sala_participantes where sala_id = p_id and status = 'dentro';
  if dentro >= s.vagas then raise exception 'sala cheia'; end if;
  select count(*) into no_time from public.x1_sala_participantes where sala_id = p_id and status = 'dentro' and time_id = v_time;
  if no_time >= coalesce(s.por_time, 1) then raise exception 'time cheio: escolha outro time'; end if;
  if (select count(*) from public.x1_sala_participantes p join public.x1_salas x on x.id = p.sala_id
      where p.user_id = me and p.status = 'dentro' and x.scheduled_date = hoje and x.status = 'open') >= 3 then
    raise exception 'limite: você já está em 3 salas hoje.'; end if;
  insert into public.x1_sala_participantes (sala_id, user_id, status, entrou_em, time_id) values (p_id, me, 'dentro', now(), v_time)
  on conflict (sala_id, user_id) do update set status = 'dentro', entrou_em = now(), time_id = v_time;
end $$;

-- ---------------------------------------------------------------- rename a team (owner or a member of that team, room open)
create or replace function public.x1_sala_time_renomear(p_time uuid, p_nome text)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_sala uuid; v_dono uuid; v_status text; v_nome text := left(trim(coalesce(p_nome, '')), 24);
begin
  if me is null then raise exception 'sem login'; end if;
  if v_nome = '' then raise exception 'time: o nome não pode ficar vazio'; end if;
  select t.sala_id, s.dono, s.status into v_sala, v_dono, v_status from public.x1_sala_times t join public.x1_salas s on s.id = t.sala_id where t.id = p_time;
  if not found then raise exception 'time não existe'; end if;
  if v_status <> 'open' then raise exception 'sala já fechou'; end if;
  if me <> v_dono and not exists (select 1 from public.x1_sala_participantes where sala_id = v_sala and user_id = me and time_id = p_time and status = 'dentro') then
    raise exception 'time: só o dono da sala ou quem está no time muda o nome'; end if;
  update public.x1_sala_times set nome = v_nome where id = p_time;
end $$;

-- ---------------------------------------------------------------- team scoreboard (live sum while open, stored once closed)
create or replace function public.x1_sala_times(p_id uuid)
returns table(time_id uuid, nome text, ordem integer, por_time integer, total numeric, posicao integer, dentro uuid[], convidados uuid[])
language sql stable security definer set search_path to 'public' as $$
  with base as (
    select t.id, t.nome, t.ordem, s.por_time, s.status, s.scheduled_date, t.total t_total, t.posicao t_pos
      from public.x1_sala_times t join public.x1_salas s on s.id = t.sala_id
     where t.sala_id = p_id and auth.uid() is not null
  ), soma as (
    select b.*, case when b.status = 'open' then coalesce((
             select sum(cs.total_sold) from public.x1_sala_participantes p
               join public.challenge_sessions cs on cs.user_id = p.user_id and cs.date = b.scheduled_date
              where p.sala_id = p_id and p.time_id = b.id and p.status = 'dentro'), 0)::numeric
           else coalesce(b.t_total, 0) end as tot
      from base b
  )
  select s.id, s.nome, s.ordem, s.por_time, s.tot,
         case when s.status = 'open' then (rank() over (order by s.tot desc))::int else s.t_pos end,
         coalesce((select array_agg(p.user_id order by p.entrou_em) from public.x1_sala_participantes p where p.sala_id = p_id and p.time_id = s.id and p.status = 'dentro'), '{}'),
         coalesce((select array_agg(p.user_id) from public.x1_sala_participantes p where p.sala_id = p_id and p.time_id = s.id and p.status = 'convidado'), '{}')
    from soma s order by s.ordem;
$$;

revoke all on function public.x1_sala_criar_times(text, text[], integer, integer, jsonb) from public, anon;
revoke all on function public.x1_sala_entrar_time(uuid, uuid) from public, anon;
revoke all on function public.x1_sala_time_renomear(uuid, text) from public, anon;
revoke all on function public.x1_sala_times(uuid) from public, anon;
grant execute on function public.x1_sala_criar_times(text, text[], integer, integer, jsonb) to authenticated;
grant execute on function public.x1_sala_entrar_time(uuid, uuid) to authenticated;
grant execute on function public.x1_sala_time_renomear(uuid, text) to authenticated;
grant execute on function public.x1_sala_times(uuid) to authenticated;

-- ---------------------------------------------------------------- the old "enter" sends team rooms to the team path
create or replace function public.x1_sala_entrar(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s public.x1_salas; hoje date := (now() at time zone 'America/Sao_Paulo')::date; dentro int; bal numeric; ver boolean; lim numeric;
begin
  if me is null then raise exception 'sem login'; end if;
  select * into s from public.x1_salas where id = p_id for update;
  if not found or s.status <> 'open' then raise exception 'sala fechada'; end if;
  if s.modo = 'times' then perform public.x1_sala_entrar_time(p_id, null); return; end if;
  if s.scheduled_date <> hoje then raise exception 'essa sala era de outro dia'; end if;
  if extract(hour from public.x1_sala_agora_brt()) >= 18 then raise exception 'horario: entrada só até 18h.'; end if;
  if exists (select 1 from public.x1_sala_participantes where sala_id = p_id and user_id = me and status = 'dentro') then return; end if;
  select count(*) into dentro from public.x1_sala_participantes where sala_id = p_id and status = 'dentro';
  if dentro >= s.vagas then raise exception 'sala cheia'; end if;
  if (select count(*) from public.x1_sala_participantes p join public.x1_salas x on x.id = p.sala_id
      where p.user_id = me and p.status = 'dentro' and x.scheduled_date = hoje and x.status = 'open') >= 3 then
    raise exception 'limite: você já está em 3 salas hoje.'; end if;
  if s.stakes_amount > 0 then
    select coalesce(verificado,false) into ver from public.profiles where user_id = me;
    if not coalesce(ver,false) then raise exception 'verificado: pra apostar dinheiro você precisa conectar onde recebe.'; end if;
    select aposta_max into lim from public.x1_recorde(me);
    if s.stakes_amount > lim then raise exception 'patente: sua patente libera aposta até R$ %.', lim; end if;
    select coalesce(balance,0) into bal from public.x1_wallets where user_id = me;
    if coalesce(bal,0) < s.stakes_amount then raise exception 'saldo_insuficiente: você tem R$ % e a aposta é R$ %.', coalesce(bal,0), s.stakes_amount; end if;
    perform public.x1_wallet_apply(me, -s.stakes_amount, 'aposta', null, 'Aposta na sala ' || p_id::text, me);
  end if;
  insert into public.x1_sala_participantes (sala_id, user_id, status, entrou_em) values (p_id, me, 'dentro', now())
  on conflict (sala_id, user_id) do update set status = 'dentro', entrou_em = now();
end $$;

-- ---------------------------------------------------------------- closing: team rooms also store each team's sum and place
create or replace function public.x1_sala_settle_due()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare s record; hoje date := (now() at time zone 'America/Sao_Paulo')::date; n int := 0; dentro int; v_pote numeric; v_taxa numeric; liquido numeric;
        parte1 numeric; parte2 numeric; emp1 int; emp2 int; r record; times_com_gente int;
begin
  for s in select * from public.x1_salas where status = 'open' and scheduled_date < hoje for update skip locked loop
    select count(*) into dentro from public.x1_sala_participantes where sala_id = s.id and status = 'dentro';
    select count(distinct time_id) into times_com_gente from public.x1_sala_participantes where sala_id = s.id and status = 'dentro' and time_id is not null;
    if dentro < 2 or (s.modo = 'times' and times_com_gente < 2) then
      if s.stakes_amount > 0 then
        for r in select user_id from public.x1_sala_participantes where sala_id = s.id and status = 'dentro' loop
          perform public.x1_wallet_apply(r.user_id, s.stakes_amount, 'devolucao', null, 'Sala não fechou (menos de 2) ' || s.id::text, null);
        end loop;
      end if;
      update public.x1_salas set status = 'cancelled', result_notes = case when dentro < 2 then 'Menos de 2 lutadores' else 'Menos de 2 times' end, reviewed_at = now() where id = s.id;
      n := n + 1; continue;
    end if;
    update public.x1_sala_participantes p set total = coalesce((select sum(cs.total_sold) from public.challenge_sessions cs where cs.user_id = p.user_id and cs.date = s.scheduled_date),0)
    where p.sala_id = s.id and p.status = 'dentro';
    update public.x1_sala_participantes p set posicao = q.pos from (
      select x.user_id, rank() over (order by x.total desc) pos from public.x1_sala_participantes x where x.sala_id = s.id and x.status = 'dentro') q
    where p.sala_id = s.id and p.user_id = q.user_id;
    if s.modo = 'times' then
      update public.x1_sala_times t set total = coalesce((select sum(p.total) from public.x1_sala_participantes p where p.time_id = t.id and p.status = 'dentro'), 0)
      where t.sala_id = s.id;
      update public.x1_sala_times t set posicao = q.pos from (
        select x.id, rank() over (order by x.total desc) pos from public.x1_sala_times x where x.sala_id = s.id) q
      where t.id = q.id;
    end if;
    v_pote := s.stakes_amount * dentro; v_taxa := round(v_pote * 0.10, 2); liquido := v_pote - v_taxa;
    if liquido > 0 then
      select count(*) into emp1 from public.x1_sala_participantes where sala_id = s.id and status = 'dentro' and posicao = 1;
      select count(*) into emp2 from public.x1_sala_participantes where sala_id = s.id and status = 'dentro' and posicao = 2;
      if dentro = 2 or emp2 = 0 then parte1 := liquido; parte2 := 0; else parte1 := round(liquido * 0.70, 2); parte2 := liquido - parte1; end if;
      for r in select user_id, posicao from public.x1_sala_participantes where sala_id = s.id and status = 'dentro' and posicao <= 2 loop
        if r.posicao = 1 then
          update public.x1_sala_participantes set premio = round(parte1 / emp1, 2) where sala_id = s.id and user_id = r.user_id;
          perform public.x1_wallet_apply(r.user_id, round(parte1 / emp1, 2), 'premio', null, 'Prêmio da sala (1º) ' || s.id::text, null);
        elsif parte2 > 0 then
          update public.x1_sala_participantes set premio = round(parte2 / emp2, 2) where sala_id = s.id and user_id = r.user_id;
          perform public.x1_wallet_apply(r.user_id, round(parte2 / emp2, 2), 'premio', null, 'Prêmio da sala (2º) ' || s.id::text, null);
        end if;
      end loop;
    end if;
    update public.x1_salas set status = 'finished', pote = v_pote, fee_amount = v_taxa, result_notes = 'Liquidada pelo DEFCON', reviewed_at = now() where id = s.id;
    n := n + 1;
  end loop;
  return n;
end $$;
