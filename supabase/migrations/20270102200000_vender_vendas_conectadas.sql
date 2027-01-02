-- Vender tab "Vendas Conectadas" (Rick, 02/01/2027): the numbers of a day must add up on the screen.
-- Same function, same fields as before (installed apps keep reading them), plus:
--   lancado    what the seller sold, from his taps. 'fez' of a past day is rewritten by the bank at midnight
--              (banco_reconciliar), so "fez x caiu" compared the bank with itself
--   sem_forma  VANT Quick sales whose form is still open (0 before #507)
--   maq/maq_qtd  the part of 'caiu' that came from the card machine
--   ultimas    the last 3 entries of today and of yesterday, first name only, the seller's own account
-- Reads only. Undo: supabase/rollback/rollback_20270102200000_vender_vendas_conectadas.sql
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
           round(coalesce(ds.cash_sales, 0), 2) as din,
           coalesce(ds.pix_manual, false) as manual, ds.dinheiro_informado is not null as informou,
           public.banco_lancado_dia(u, ds.date) as tocado
      from public.daily_sales ds where ds.user_id = u and ds.date between de and hoje
  ),
  foco as (  -- during the Foco daily_sales can lag behind the session
    select cs.date as d, round(sum(coalesce(cs.total_sold, 0)), 2) as vendido
      from public.challenge_sessions cs where cs.user_id = u and cs.date between hoje - 1 and hoje
     group by cs.date
  ),
  -- sales of VANT Quick stored with the form still open: closed by the same three answers as quick_sem_forma
  -- (20270102190000). to_jsonb: works before that column exists
  aberta as (
    select cs.date as d, round(sum(s.amount), 2) as valor
      from public.challenge_sessions cs
      join public.defcon_sales s on s.session_id = cs.id and not coalesce(s.late, false)
     where cs.user_id = u and cs.date between de and hoje and coalesce((to_jsonb(s) ->> 'forma_aberta')::boolean, false)
       and not exists (select 1 from public.defcon_ajustes j where j.session_id = cs.id and j.tipo = 'redistribuicao')
     group by cs.date
  ),
  det as (select * from public.banco_entradas_detalhe(u, de, hoje) where tem_banco),
  b as (
    select d.dia as d, round(sum(d.amount), 2) as caiu, count(*)::int as qtd,
           round(coalesce(sum(d.amount) filter (where d.maq), 0), 2) as maq, (count(*) filter (where d.maq))::int as maq_qtd,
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
           -- what he typed or tapped. After midnight banco_reconciliar rewrites daily_sales with the bank, so a
           -- past day comes from the taps, unless he corrected the day by hand or never tapped (then fez is his own number)
           case when coalesce(v.d, f.d, b.d) < hoje and coalesce(v.tocado, 0) > 0 and not v.manual then v.tocado
                else greatest(coalesce(v.fez, 0), coalesce(f.vendido, 0)) end as lancado,
           case when coalesce(v.informou or v.manual, false) then 0 else coalesce(a.valor, 0) end as sem_forma,
           coalesce(b.maq, 0) as maq, coalesce(b.maq_qtd, 0) as maq_qtd,
           coalesce(v.din, 0) as dinheiro,
           case when tem_banco then coalesce(b.caiu, 0) end as caiu,
           coalesce(b.depois, 0) as depois,
           coalesce(b.qtd, 0) as qtd
      from v full join foco f on f.d = v.d full join b on b.d = coalesce(v.d, f.d)
           left join aberta a on a.d = coalesce(v.d, f.d, b.d)
  ),
  -- the last 3 entries of today and of yesterday (the hero may still be showing yesterday)
  ult as (
    select x.* from (
      select e.dia, e.quando, e.amount, e.maq,
             substring(public.banco_pagador(a.pagador_nome, a.description) from '^([[:alpha:]]{2,})(?:[[:space:]]|$)') as nome,
             row_number() over (partition by e.dia order by e.quando desc nulls last, e.transaction_id) as n
        from public.banco_entradas_base(u, hoje - 1, hoje) e
        join public.auto_detected_sales a on a.user_id = u and a.transaction_id = e.transaction_id
       where tem_banco
         and not exists (select 1 from public.banco_pix_atrasado l
                          where l.user_id = u and l.transaction_id = e.transaction_id and l.dia_entrada = e.dia)) x
     where x.n <= 3
  )
  select jsonb_build_object(
    'hoje', hoje,
    'tem_banco', tem_banco,
    'ultima_leitura', (select max(last_synced_at) from public.bank_connections
                        where user_id = u and coalesce(status, '') <> 'deleted'),
    'ultimas', coalesce((
      select jsonb_agg(jsonb_build_object('dia', l.dia, 'quando', l.quando, 'valor', l.amount, 'maq', l.maq,
                                          'nome', case when l.maq then null else initcap(l.nome) end)
             order by l.dia desc, l.n) from ult l), '[]'::jsonb),
    'dias', coalesce((
      select jsonb_agg(jsonb_build_object(
               'dia', x.dia, 'fez', x.fez, 'dinheiro', x.dinheiro, 'caiu', x.caiu,
               'lancado', x.lancado, 'sem_forma', x.sem_forma, 'maq', x.maq, 'maq_qtd', x.maq_qtd,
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
