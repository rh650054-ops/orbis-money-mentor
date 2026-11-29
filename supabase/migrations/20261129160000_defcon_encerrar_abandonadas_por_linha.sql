-- ============================================================================================
-- DEFCON: closing abandoned sessions works again (P1, found 29/11/2026).
--
-- The nightly job defcon-encerra-abandonadas (07:10 UTC) closed every past session still 'active'
-- in ONE update. Since 31/10 one old session (30/10, total_sold R$ 15.117, above the R$ 5.000
-- CHECK added NOT VALID on 22/09) makes that update fail, so no session of any account has been
-- closed for a month (127 past sessions still 'active' on 29/11).
--
-- Now each session is closed on its own: a row the database refuses is skipped and reported as a
-- warning; every other session is closed exactly as before (same status, same ended_at rule,
-- same worked_minutes rule, same blocks closing).
-- Preserved (Rick, 29/11): no sale, stock, revenue or ranking moves. The session total is not
-- changed either: closing used to raise total_sold to the sum of its sales (total floor trigger);
-- the nightly job now skips that floor, so a closed session keeps exactly the total it had.
-- Never closes a session really in progress: any activity (sale, block, update) in the last 3 hours
-- keeps it open until the next night.
-- ============================================================================================

create or replace function public.defcon_encerrar_abandonadas() returns integer
language plpgsql security definer set search_path to 'public' as $$
declare n int := 0; r record; v_pulou int := 0;
begin
  for r in
    with alvo as (
      select s.id, s.started_at, s.updated_at,
        (s.started_at at time zone 'America/Sao_Paulo')::date as dia,
        (select max(greatest(coalesce(b.ended_at, b.started_at), coalesce(b.updated_at, b.started_at)))
           from challenge_blocks b where b.session_id = s.id) as ultimo_bloco
      from challenge_sessions s
      where s.status = 'active'
        and (s.started_at at time zone 'America/Sao_Paulo')::date < (now() at time zone 'America/Sao_Paulo')::date
        and s.updated_at < now() - interval '3 hours'
        and not exists (select 1 from defcon_sales v where v.session_id = s.id and v.created_at > now() - interval '3 hours')
        and not exists (select 1 from challenge_blocks b where b.session_id = s.id and coalesce(b.updated_at, b.started_at) > now() - interval '3 hours')
    )
    select id, started_at,
      least(greatest(coalesce(ultimo_bloco, updated_at, started_at), started_at),
            ((dia + 1)::timestamp at time zone 'America/Sao_Paulo') - interval '1 minute') as ended_at
    from alvo
  loop
    begin
      perform set_config('vant.encerrar_sem_piso', '1', true);
      update challenge_sessions s
         set status = 'abandoned', ended_at = r.ended_at, updated_at = now(),
             worked_minutes = coalesce(s.worked_minutes, greatest(0, least(720, extract(epoch from (r.ended_at - r.started_at))/60))::int)
       where s.id = r.id;
      update challenge_blocks b set status = 'done', ended_at = coalesce(b.ended_at, r.ended_at), updated_at = now()
       where b.session_id = r.id and b.ended_at is null;
      perform set_config('vant.encerrar_sem_piso', '0', true);
      n := n + 1;
    exception when others then
      perform set_config('vant.encerrar_sem_piso', '0', true);
      v_pulou := v_pulou + 1;
      raise warning 'defcon_encerrar_abandonadas: sessao % ficou como estava (%)', r.id, sqlerrm;
    end;
  end loop;
  if v_pulou > 0 then raise warning 'defcon_encerrar_abandonadas: % encerradas, % puladas', n, v_pulou; end if;
  return n;
end $$;

revoke all on function public.defcon_encerrar_abandonadas() from public, anon, authenticated;

-- The total floor stays as it was for every other closing (app "Encerrar", offline day); only the
-- nightly job of abandoned sessions skips it.
create or replace function public.challenge_sessions_total_piso() returns trigger
language plpgsql set search_path to 'public' as $$
declare soma numeric;
begin
  if coalesce(current_setting('vant.encerrar_sem_piso', true), '') = '1' then return new; end if;
  if new.status in ('completed', 'abandoned') and coalesce(old.status, '') = 'active' then
    select coalesce(sum(amount), 0) into soma from public.defcon_sales where session_id = new.id;
    if coalesce(new.total_sold, 0) < soma then new.total_sold := soma; end if;
  end if;
  return new;
end $$;
