-- Rollback of 20261219140000_x1_sala_times.sql. WARNING: drops the team rooms' teams (the rooms and
-- people stay; team rooms become plain rooms). Restores x1_sala_entrar and x1_sala_settle_due as of 19/12 morning.
create or replace function public.x1_sala_entrar(p_id uuid)
returns void language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); s public.x1_salas; hoje date := (now() at time zone 'America/Sao_Paulo')::date; dentro int; bal numeric; ver boolean; lim numeric;
begin
  if me is null then raise exception 'sem login'; end if;
  select * into s from public.x1_salas where id = p_id for update;
  if not found or s.status <> 'open' then raise exception 'sala fechada'; end if;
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

create or replace function public.x1_sala_settle_due()
returns integer language plpgsql security definer set search_path to 'public' as $$
declare s record; hoje date := (now() at time zone 'America/Sao_Paulo')::date; n int := 0; dentro int; v_pote numeric; v_taxa numeric; liquido numeric;
        parte1 numeric; parte2 numeric; emp1 int; emp2 int; r record;;
begin
  for s in select * from public.x1_salas where status = 'open' and scheduled_date < hoje for update skip locked loop
    select count(*) into dentro from public.x1_sala_participantes where sala_id = s.id and status = 'dentro';
    if dentro < 2 then
      if s.stakes_amount > 0 then
        for r in select user_id from public.x1_sala_participantes where sala_id = s.id and status = 'dentro' loop
          perform public.x1_wallet_apply(r.user_id, s.stakes_amount, 'devolucao', null, 'Sala não fechou (menos de 2) ' || s.id::text, null);
        end loop;
      end if;
      update public.x1_salas set status = 'cancelled', result_notes = 'Menos de 2 lutadores', reviewed_at = now() where id = s.id;
      n := n + 1; continue;
    end if;
    update public.x1_sala_participantes p set total = coalesce((select sum(cs.total_sold) from public.challenge_sessions cs where cs.user_id = p.user_id and cs.date = s.scheduled_date),0)
    where p.sala_id = s.id and p.status = 'dentro';
    update public.x1_sala_participantes p set posicao = q.pos from (
      select x.user_id, rank() over (order by x.total desc) pos from public.x1_sala_participantes x where x.sala_id = s.id and x.status = 'dentro') q
    where p.sala_id = s.id and p.user_id = q.user_id;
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

drop function if exists public.x1_sala_times(uuid);
drop function if exists public.x1_sala_time_renomear(uuid, text);
drop function if exists public.x1_sala_entrar_time(uuid, uuid);
drop function if exists public.x1_sala_criar_times(text, text[], integer, integer, jsonb);
alter table public.x1_sala_participantes drop column if exists time_id;
drop table if exists public.x1_sala_times;
alter table public.x1_salas drop constraint if exists x1_salas_modo_check;
alter table public.x1_salas drop column if exists por_time;
alter table public.x1_salas drop column if exists modo;
