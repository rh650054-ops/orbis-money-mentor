-- Rollback of 20261129160000: the production definition of defcon_encerrar_abandonadas() on 29/11/2026
-- (one single update; fails as a whole when one row is refused).
CREATE OR REPLACE FUNCTION public.defcon_encerrar_abandonadas()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n int := 0;
begin
  with alvo as (
    select s.id, s.started_at, s.updated_at,
      (s.started_at at time zone 'America/Sao_Paulo')::date as dia,
      (select max(greatest(coalesce(b.ended_at, b.started_at), coalesce(b.updated_at, b.started_at)))
         from challenge_blocks b where b.session_id = s.id) as ultimo_bloco
    from challenge_sessions s
    where s.status = 'active'
      and (s.started_at at time zone 'America/Sao_Paulo')::date < (now() at time zone 'America/Sao_Paulo')::date
  ), fim as (
    select id, started_at,
      least(greatest(coalesce(ultimo_bloco, updated_at, started_at), started_at),
            ((dia + 1)::timestamp at time zone 'America/Sao_Paulo') - interval '1 minute') as ended_at
    from alvo
  ), upd as (
    update challenge_sessions s
       set status = 'abandoned', ended_at = f.ended_at, updated_at = now(),
           worked_minutes = coalesce(s.worked_minutes, greatest(0, least(720, extract(epoch from (f.ended_at - f.started_at))/60))::int)
      from fim f where s.id = f.id
    returning s.id
  )
  select count(*) into n from upd;
  update challenge_blocks b set status = 'done', ended_at = coalesce(b.ended_at, s.ended_at), updated_at = now()
    from challenge_sessions s
   where b.session_id = s.id and s.status = 'abandoned' and b.ended_at is null and s.ended_at is not null;
  return n;
end $function$;

-- and the total floor as it was (without the nightly-job bypass)
CREATE OR REPLACE FUNCTION public.challenge_sessions_total_piso()
 RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $function$
declare soma numeric;
begin
  if new.status in ('completed', 'abandoned') and coalesce(old.status, '') = 'active' then
    select coalesce(sum(amount), 0) into soma from public.defcon_sales where session_id = new.id;
    if coalesce(new.total_sold, 0) < soma then new.total_sold := soma; end if;
  end if;
  return new;
end $function$;
