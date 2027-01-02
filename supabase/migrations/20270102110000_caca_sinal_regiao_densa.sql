-- Caça-Sinal answers in regions with many traffic lights (02/01/2027). Speed only: same columns, same
-- rows, same order, same "3 or more sellers" rule, same limit of 40.
--
-- caca_sinais_quentes_todos joined the crossings of the region to themselves four times (density, sales,
-- hours, red light). The planner expects 1 crossing and finds hundreds, so it compared all against all,
-- once per crossing: the work grew with the CUBE of the region. In central São Paulo, 2 km took 1.2 s and
-- 5 km passed 30 s, over the 8 s the API allows: the search was cancelled for everyone there.
-- Proof of "same answer": supabase/tests/casos/112 compares old and new.
-- Rollback: supabase/rollback/rollback_20270102110000_caca_sinal_regiao_densa.sql

create or replace function public.caca_sinais_quentes_todos(p_lat double precision, p_lng double precision, p_raio_km double precision default 5)
returns table(osm_id bigint, lat double precision, lng double precision, vias text, distancia_km numeric, densidade integer, vendedores integer, sessoes integer, total numeric, minutos integer, rs_hora numeric, horas integer[], bom integer, medio integer, ruim integer, duracao text, duracao_votos integer, score numeric)
language sql stable security definer set search_path to 'public' as $function$
-- 02/01/2027: every crossing is read ONCE. Before, the crossings were joined to themselves once per
-- column group, and the planner (which expects 1 crossing and finds hundreds) compared all of them
-- against all of them, again and again: 5 km around a big city centre took more than 30 seconds (8 are allowed).
-- Never join "cruzamento" to itself here: add what is missing to the list below.
with perto as materialized (          -- traffic lights inside the radius
  select b.* from (
    select s.osm_id, s.lat, s.lng, s.vias,
      (6371 * acos(least(1, cos(radians(p_lat)) * cos(radians(s.lat)) * cos(radians(s.lng) - radians(p_lng)) + sin(radians(p_lat)) * sin(radians(s.lat))))) as dist_km
    from public.caca_sinais s
    where s.lat between p_lat - p_raio_km/111.0 and p_lat + p_raio_km/111.0
      and s.lng between p_lng - p_raio_km/(111.0*cos(radians(p_lat))) and p_lng + p_raio_km/(111.0*cos(radians(p_lat)))
  ) b where b.dist_km <= p_raio_km
),
cel as materialized (                 -- each one in its ~200 m cell
  select p.*, round(p.lat / 0.0018) as cy, round(p.lng / (0.0018 / cos(radians(p_lat)))) as cx,
    (select count(*) from public.challenge_sessions cs where cs.sinal_osm_id = p.osm_id) as n_sess
  from perto p
),
cruzamento as materialized (          -- one traffic light per cell
  select distinct on (c.cy, c.cx) c.* from cel c order by c.cy, c.cx, c.n_sess desc, (c.vias is null), c.osm_id
),
sess as materialized (                -- days sold there and shared, last 90 days
  select c.cy, c.cx, cs.id, cs.user_id, cs.total_sold, coalesce(cs.worked_minutes, 0) as worked_minutes, cs.sinal_rating
  from public.challenge_sessions cs
  join cel c on c.osm_id = cs.sinal_osm_id
  where cs.sinal_compartilha = true
    and cs.date >= current_date - 90
    and cs.status in ('completed','abandoned')
),
venda as materialized (
  select s.cy, s.cx,
    count(distinct s.user_id)::int as vendedores,
    count(*)::int as sessoes,
    coalesce(sum(s.total_sold), 0)::numeric as total,
    coalesce(sum(s.worked_minutes), 0)::int as minutos,
    count(*) filter (where s.sinal_rating = 'bom')::int as bom,
    count(*) filter (where s.sinal_rating = 'medio')::int as medio,
    count(*) filter (where s.sinal_rating = 'ruim')::int as ruim
  from sess s group by s.cy, s.cx
),
tempo as materialized (               -- most reported duration of the red light (a tie goes to the first name)
  select distinct on (v.cy, v.cx) v.cy, v.cx, v.duracao, v.votos
  from (
    select x.cy, x.cx, x.duracao, count(*)::int as votos from (
      select c.cy, c.cx, cs.sinal_duracao as duracao from public.challenge_sessions cs join cel c on c.osm_id = cs.sinal_osm_id where cs.sinal_duracao is not null
      union all
      select c.cy, c.cx, cd.duracao from public.caca_sinal_duracoes cd join cel c on c.osm_id = cd.osm_id
    ) x group by x.cy, x.cx, x.duracao
  ) v order by v.cy, v.cx, v.votos desc, v.duracao
),
conta as materialized (
  select r.osm_id, r.lat, r.lng, r.vias, r.cy, r.cx, r.dist_km,
    dn.densidade,
    coalesce(a.vendedores, 0) as vendedores, coalesce(a.sessoes, 0) as sessoes,
    coalesce(a.total, 0) as total, coalesce(a.minutos, 0) as minutos,
    coalesce(a.bom, 0) as bom, coalesce(a.medio, 0) as medio, coalesce(a.ruim, 0) as ruim,
    t.duracao, coalesce(t.votos, 0) as votos
  from cruzamento r
  -- traffic lights within 300 m, by the (lat, lng) index; 0.0028 degrees = 311 m, a margin over 300
  cross join lateral (
    select count(*)::int as densidade
    from public.caca_sinais q
    where q.lat between r.lat - 0.0028 and r.lat + 0.0028
      and q.lng between r.lng - 0.0028 / cos(radians(r.lat)) and r.lng + 0.0028 / cos(radians(r.lat))
      and (6371 * acos(least(1, cos(radians(r.lat)) * cos(radians(q.lat)) * cos(radians(q.lng) - radians(r.lng)) + sin(radians(r.lat)) * sin(radians(q.lat))))) <= 0.3
      -- same radius as "perto": what is outside the search does not count
      and q.lat between p_lat - p_raio_km/111.0 and p_lat + p_raio_km/111.0
      and q.lng between p_lng - p_raio_km/(111.0*cos(radians(p_lat))) and p_lng + p_raio_km/(111.0*cos(radians(p_lat)))
      and (6371 * acos(least(1, cos(radians(p_lat)) * cos(radians(q.lat)) * cos(radians(q.lng) - radians(p_lng)) + sin(radians(p_lat)) * sin(radians(q.lat))))) <= p_raio_km
  ) dn
  left join venda a on a.cy = r.cy and a.cx = r.cx
  left join tempo t on t.cy = r.cy and t.cx = r.cx
  where r.osm_id is not null
),
melhores as materialized (
  select c.*,
    round(
      least(6, 2 + c.densidade * 0.25)
      + case when c.vendedores >= 3 and c.minutos > 0 then least(4, (c.total / (c.minutos / 60.0)) / 15.0) else least(1, c.vendedores * 0.5) end
      + (c.bom - c.ruim) * 0.5
    , 1) as score
  from conta c
  order by score desc, c.dist_km asc, c.osm_id
  limit 40
)
select m.osm_id, m.lat, m.lng, m.vias,
  round(m.dist_km::numeric, 1) as distancia_km,
  m.densidade, m.vendedores, m.sessoes,
  -- money and hours only with 3 or more sellers: nobody's sales are shown alone
  case when m.vendedores >= 3 then round(m.total, 0) end as total,
  case when m.vendedores >= 3 then m.minutos end as minutos,
  case when m.vendedores >= 3 and m.minutos > 0 then round(m.total / (m.minutos / 60.0), 0) end as rs_hora,
  case when m.vendedores >= 3 then array(
    select coalesce(v.valor, 0)::int
    from generate_series(0, 23) h(h)
    left join (
      select extract(hour from ds.created_at at time zone 'America/Sao_Paulo') as hora, sum(ds.amount) as valor
      from sess s join public.defcon_sales ds on ds.session_id = s.id
      where s.cy = m.cy and s.cx = m.cx
      group by 1
    ) v on v.hora = h.h
    order by h.h) end as horas,
  m.bom, m.medio, m.ruim,
  m.duracao, m.votos as duracao_votos, m.score
from melhores m
order by m.score desc, m.dist_km asc, m.osm_id;
$function$;
revoke all on function public.caca_sinais_quentes_todos(double precision, double precision, double precision) from public, anon, authenticated;
grant execute on function public.caca_sinais_quentes_todos(double precision, double precision, double precision) to service_role;
