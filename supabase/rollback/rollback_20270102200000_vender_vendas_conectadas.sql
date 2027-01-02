-- Undo of 20270102200000: the definition production had on 02/01/2027 (20261018170000). The site reads the new fields as optional, so
-- this can be run alone.
create or replace function public.vender_conciliacao(p_dias integer default 7)
returns jsonb
language plpgsql stable security definer set search_path to 'public'
as $function$
declare
  u uuid := auth.uid();
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  de date := hoje - greatest(1, least(coalesce(p_dias, 7), 31)) + 1;
  tem_banco boolean;
  resultado jsonb;
begin
  if u is null then return null; end if;
  tem_banco := (public.orbis_pro_ativo(u) or public.open_finance_teste(u))
    and exists (select 1 from public.bank_connections bc where bc.user_id = u and coalesce(bc.status, '') <> 'deleted');

  with v as (
    select ds.date as d,
           round(coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0), 2) as fez,
           round(coalesce(ds.cash_sales, 0), 2) as din
      from public.daily_sales ds where ds.user_id = u and ds.date between de and hoje
  ),
  foco as (  -- during the Foco daily_sales can lag behind the session
    select cs.date as d, round(sum(coalesce(cs.total_sold, 0)), 2) as vendido
      from public.challenge_sessions cs where cs.user_id = u and cs.date between hoje - 1 and hoje
     group by cs.date
  ),
  det as (select * from public.banco_entradas_detalhe(u, de, hoje) where tem_banco),
  b as (
    select d.dia as d, round(sum(d.amount), 2) as caiu, count(*)::int as qtd,
           round(coalesce(sum(d.amount) filter (
             where d.visto_em >= ((d.dia + 1)::timestamp at time zone 'America/Sao_Paulo')), 0), 2) as depois
      from det d group by d.dia
  ),
  p as (
    select c.transaction_date as d, round(sum(c.amount), 2) as pessoal
      from public.banco_entradas_classificadas(u, de, hoje) c
     where tem_banco and c.motivo = 'conta_pessoal' and c.transaction_date between de and hoje
     group by c.transaction_date
  ),
  dias as (
    select coalesce(v.d, f.d, b.d) as dia,
           greatest(coalesce(v.fez, 0), coalesce(f.vendido, 0)) as fez,
           coalesce(v.din, 0) as dinheiro,
           case when tem_banco then coalesce(b.caiu, 0) end as caiu,
           coalesce(b.depois, 0) as depois,
           coalesce(b.qtd, 0) as qtd
      from v full join foco f on f.d = v.d full join b on b.d = coalesce(v.d, f.d)
  )
  select jsonb_build_object(
    'hoje', hoje,
    'tem_banco', tem_banco,
    'ultima_leitura', (select max(last_synced_at) from public.bank_connections
                        where user_id = u and coalesce(status, '') <> 'deleted'),
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object(
               'dia', x.dia, 'fez', x.fez, 'dinheiro', x.dinheiro, 'caiu', x.caiu,
               'depois', x.depois, 'qtd', x.qtd, 'pessoal', coalesce(p.pessoal, 0),
               'conferido', x.dia < hoje and x.dia >= public.ranking_banco_desde())
             order by x.dia desc)
        from dias x left join p on p.d = x.dia
       where x.fez > 0 or x.dia >= hoje - 1), '[]'::jsonb)
  ) into resultado;
  return resultado;
end $function$;
revoke all on function public.vender_conciliacao(integer) from public, anon;
grant execute on function public.vender_conciliacao(integer) to authenticated;
