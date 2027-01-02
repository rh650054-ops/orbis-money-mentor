-- Back to caca_sinais_quentes_todos exactly as production ran it on 02/01/2027 (same answers, slower).
CREATE OR REPLACE FUNCTION public.caca_sinais_quentes_todos(p_lat double precision, p_lng double precision, p_raio_km double precision DEFAULT 5)
 RETURNS TABLE(osm_id bigint, lat double precision, lng double precision, vias text, distancia_km numeric, densidade integer, vendedores integer, sessoes integer, total numeric, minutos integer, rs_hora numeric, horas integer[], bom integer, medio integer, ruim integer, duracao text, duracao_votos integer, score numeric)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
with base as (
  select s.osm_id, s.lat, s.lng, s.vias,
    (6371 * acos(least(1, cos(radians(p_lat)) * cos(radians(s.lat)) * cos(radians(s.lng) - radians(p_lng)) + sin(radians(p_lat)) * sin(radians(s.lat))))) as dist_km
  from public.caca_sinais s
  where s.lat between p_lat - p_raio_km/111.0 and p_lat + p_raio_km/111.0
    and s.lng between p_lng - p_raio_km/(111.0*cos(radians(p_lat))) and p_lng + p_raio_km/(111.0*cos(radians(p_lat)))
),
perto as (select * from base where dist_km <= p_raio_km),
cel as (
  select p.*, round(p.lat / 0.0018) as cy, round(p.lng / (0.0018 / cos(radians(p_lat)))) as cx,
    (select count(*) from public.challenge_sessions cs where cs.sinal_osm_id = p.osm_id) as n_sess
  from perto p
),
rep as (
  select distinct on (cy, cx) * from cel order by cy, cx, n_sess desc, (vias is null), osm_id
),
dens as (
  select r.osm_id, (select count(*) from perto q
     where (6371 * acos(least(1, cos(radians(r.lat)) * cos(radians(q.lat)) * cos(radians(q.lng) - radians(r.lng)) + sin(radians(r.lat)) * sin(radians(q.lat))))) <= 0.3) as densidade
  from rep r
),
sess as (
  select c.cy, c.cx, cs.id, cs.user_id, cs.total_sold, coalesce(cs.worked_minutes, 0) as worked_minutes, cs.sinal_rating
  from public.challenge_sessions cs
  join cel c on c.osm_id = cs.sinal_osm_id
  where cs.sinal_compartilha = true
    and cs.date >= current_date - 90
    and cs.status in ('completed','abandoned')
),
agg as (
  select r.osm_id,
    count(distinct s.user_id)::int as vendedores,
    count(s.id)::int as sessoes,
    coalesce(sum(s.total_sold), 0)::numeric as total,
    coalesce(sum(s.worked_minutes), 0)::int as minutos,
    count(*) filter (where s.sinal_rating = 'bom')::int as bom,
    count(*) filter (where s.sinal_rating = 'medio')::int as medio,
    count(*) filter (where s.sinal_rating = 'ruim')::int as ruim
  from rep r left join sess s on s.cy = r.cy and s.cx = r.cx
  group by r.osm_id
),
horas as (
  select r.osm_id,
    array(select coalesce(sum(ds.amount) filter (where extract(hour from ds.created_at at time zone 'America/Sao_Paulo') = h.h), 0)::int
          from generate_series(0, 23) h(h)
          left join public.defcon_sales ds on ds.session_id in (select id from sess s where s.cy = r.cy and s.cx = r.cx)
          group by h.h order by h.h) as horas
  from rep r
),
dur as (
  select r.osm_id, d.duracao, d.votos
  from rep r
  left join lateral (
    select x.duracao, count(*)::int as votos from (
      select cs.sinal_duracao as duracao from public.challenge_sessions cs join cel c2 on c2.osm_id = cs.sinal_osm_id where c2.cy = r.cy and c2.cx = r.cx and cs.sinal_duracao is not null
      union all
      select cd.duracao from public.caca_sinal_duracoes cd join cel c3 on c3.osm_id = cd.osm_id where c3.cy = r.cy and c3.cx = r.cx
    ) x group by x.duracao order by votos desc limit 1
  ) d on true
)
select r.osm_id, r.lat, r.lng, r.vias,
  round(r.dist_km::numeric, 1) as distancia_km,
  dn.densidade::int,
  a.vendedores, a.sessoes,
  case when a.vendedores >= 3 then round(a.total, 0) else null end as total,
  case when a.vendedores >= 3 then a.minutos else null end as minutos,
  case when a.vendedores >= 3 and a.minutos > 0 then round(a.total / (a.minutos / 60.0), 0) else null end as rs_hora,
  case when a.vendedores >= 3 then h.horas else null end as horas,
  a.bom, a.medio, a.ruim,
  du.duracao, coalesce(du.votos, 0) as duracao_votos,
  round(
    least(6, 2 + dn.densidade * 0.25)
    + case when a.vendedores >= 3 and a.minutos > 0 then least(4, (a.total / (a.minutos / 60.0)) / 15.0) else least(1, a.vendedores * 0.5) end
    + (a.bom - a.ruim) * 0.5
  , 1) as score
from rep r
join dens dn on dn.osm_id = r.osm_id
join agg a on a.osm_id = r.osm_id
join horas h on h.osm_id = r.osm_id
join dur du on du.osm_id = r.osm_id
order by score desc, r.dist_km asc
limit 40;
$function$
;
revoke all on function public.caca_sinais_quentes_todos(double precision, double precision, double precision) from public, anon, authenticated;
grant execute on function public.caca_sinais_quentes_todos(double precision, double precision, double precision) to service_role;
