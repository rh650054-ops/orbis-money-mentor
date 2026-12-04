-- FAT-01: payment of an older sale (Rick, 04/12/2026).
-- Rule: revenue belongs to the day of the sale; the receipt to the day the money came in; a payment
-- of an older sale lowers what was still to receive for THAT sale and never creates new revenue; the
-- bank keeps the real date of the entry.
-- Evidence (never time or value alone): the payer of the Pix is the customer the seller wrote down
-- as "vai pagar no Pix" (defcon_clients) on an earlier day, by name (every word of the customer's
-- name, at least two, appears in the payer's name), within 30 days, and the payment fits in what that
-- customer still owed (each customer is consumed once). Without that evidence nothing is linked: the
-- entry stays a bank entry of the day it arrived, classified as today.
-- Only entries from faturamento_regra_desde() (04/12/2026) on are linked: no closed ranking or
-- historical record changes.
-- One link function used by: the bank reading of the day (banco_entradas_detalhe -> ranking, Raio-X,
-- Resumo, reports), the reconciliation (daily_sales of the sale day) and the Financial Core calote
-- reading (calote_banco_de / relatorio_calote_banco).
-- Rollback: re-run the four functions from 20261102040000, 20261129260000, 20261109200000 and
-- 20261204160000; drop banco_recebimentos_vinculados and banco_nome_chave.

create or replace function public.banco_nome_chave(p text) returns text[]
language sql immutable parallel safe set search_path = '' as $$
  select coalesce(array_agg(distinct w) filter (where length(w) >= 2 and w not in ('de', 'da', 'do', 'das', 'dos', 'e')), '{}')
    from regexp_split_to_table(
           lower(translate(coalesce(p, ''), 'ÁÀÂÃÄáàâãäÉÈÊËéèêëÍÌÎÏíìîïÓÒÔÕÖóòôõöÚÙÛÜúùûüÇçÑñ',
                                            'AAAAAaaaaaEEEEeeeeIIIIiiiiOOOOOoooooUUUUuuuuCcNn')),
           '[^a-z]+') w
$$;

create or replace function public.banco_recebimentos_vinculados(p_user uuid, p_de date, p_ate date)
returns table(transaction_id text, dia_entrada date, dia_venda date, valor numeric, cliente_id uuid)
language plpgsql stable security definer set search_path = public as $$
-- 04/12 (Rick): link ONLY when there is exactly one possible association.
--  * one candidate sale holds the payment (partial allowed)            -> linked to it;
--  * several hold it, but exactly one owes exactly that amount           -> linked to that one;
--  * none holds it alone, the candidates are ONE customer (same name) and
--    the payment is exactly what all of them still owe                   -> split over them (one
--    transfer paying several sales);
--  * anything else (homonyms, similar names, a partial amount that fits
--    several sales)                                                      -> NOT linked: the entry stays
--    a bank entry of the day it arrived, preserved, until there is evidence.
-- What a sale still owes is consumed as payments are linked, so no transaction settles the same
-- debt twice. The same entry read through two connections (same value, day and description) is
-- one entry, as in banco_entradas_detalhe.
declare
  v_desde date := greatest(p_de, public.faturamento_regra_desde());
  resto jsonb := '{}'::jsonb;
  e record; k record;
  cands jsonb; escolha jsonb; n_cabe int; n_exato int; n_nomes int; v_soma numeric;
begin
  if p_user is null or p_ate < v_desde then return; end if;
  -- entries are matched in order from 30 days before the window, so a customer paid before it is
  -- already consumed and the result is the same whatever window is asked
  for e in
    with c as (
      select c.transaction_id as tid, c.transaction_date as dia, c.amount, c.bank_connection_id,
             coalesce(c.transacted_at, c.created_at) as quando, lower(coalesce(c.description, '')) as chave_desc,
             public.banco_nome_chave(c.pagador) as nome
        from public.banco_entradas_classificadas(p_user, greatest(v_desde - 30, public.faturamento_regra_desde()), p_ate) c
       where c.motivo is null and c.transaction_date >= public.faturamento_regra_desde() and coalesce(c.pagador, '') <> ''
    ), r as (
      select c.*, row_number() over (partition by c.bank_connection_id, c.amount, c.dia, c.chave_desc order by c.quando, c.tid) as rn from c
    ), p as (
      select r.*, row_number() over (partition by r.amount, r.dia, r.chave_desc, r.rn order by r.bank_connection_id) as pos from r
    )
    select p.tid, p.dia, p.amount, p.nome from p where p.pos = 1 order by p.quando, p.tid
  loop
    select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'dia', x.date, 'falta', x.falta) order by x.date, x.created_at), '[]'::jsonb),
           count(distinct x.nk), coalesce(sum(x.falta), 0)
      into cands, n_nomes, v_soma
      from (select dc.id, dc.date, dc.created_at, public.banco_nome_chave(dc.customer_name) as nk,
                   coalesce((resto ->> dc.id::text)::numeric, dc.amount) as falta
              from public.defcon_clients dc
             where dc.user_id = p_user and dc.method = 'pix'
               and dc.date < e.dia and dc.date >= e.dia - 30
               and cardinality(public.banco_nome_chave(dc.customer_name)) >= 2
               and public.banco_nome_chave(dc.customer_name) <@ e.nome) x
     where x.falta > 0.005;

    select count(*) filter (where (j ->> 'falta')::numeric >= e.amount - 0.005),
           count(*) filter (where abs((j ->> 'falta')::numeric - e.amount) < 0.005)
      into n_cabe, n_exato from jsonb_array_elements(cands) j;

    escolha := null;
    if n_cabe = 1 then
      select jsonb_agg(j || jsonb_build_object('valor', e.amount)) into escolha
        from jsonb_array_elements(cands) j where (j ->> 'falta')::numeric >= e.amount - 0.005;
    elsif n_cabe > 1 and n_exato = 1 then
      select jsonb_agg(j || jsonb_build_object('valor', e.amount)) into escolha
        from jsonb_array_elements(cands) j where abs((j ->> 'falta')::numeric - e.amount) < 0.005;
    elsif n_cabe = 0 and jsonb_array_length(cands) >= 2 and n_nomes = 1 and abs(v_soma - e.amount) < 0.005 then
      select jsonb_agg(j || jsonb_build_object('valor', (j ->> 'falta')::numeric)) into escolha from jsonb_array_elements(cands) j;
    end if;

    if escolha is not null then
      for k in select (j ->> 'id')::uuid as id, (j ->> 'dia')::date as dia, (j ->> 'falta')::numeric as falta, (j ->> 'valor')::numeric as valor
                 from jsonb_array_elements(escolha) j loop
        resto := resto || jsonb_build_object(k.id::text, round(k.falta - k.valor, 2));
        if e.dia between p_de and p_ate then
          transaction_id := e.tid; dia_entrada := e.dia; dia_venda := k.dia; valor := k.valor; cliente_id := k.id;
          return next;
        end if;
      end loop;
    end if;
  end loop;
end $$;
revoke all on function public.banco_recebimentos_vinculados(uuid, date, date) from public, anon, authenticated;

create or replace function public.banco_entradas_detalhe(p_user uuid, p_de date, p_ate date)
 returns table(dia date, amount numeric, maq boolean, quando timestamp with time zone, visto_em timestamp with time zone)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with sess as (
    select cs.date as d, min(cs.started_at) as ini
    from public.challenge_sessions cs
    where cs.user_id = p_user and cs.started_at is not null
      and cs.date between p_de - 3 and p_ate + 3
    group by cs.date
  ),
  vendeu as (
    select ds.date as d from public.daily_sales ds
     where ds.user_id = p_user and ds.date between p_de - 3 and p_ate + 3
       and coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0) > 0
  ),
  cand as (
    select a.amount, a.transaction_date, a.transaction_id, a.bank_connection_id, a.created_at as visto,
           a.transacted_at, lower(coalesce(a.description, '')) as chave_desc,
           public.banco_eh_maquininha(a.description) and not coalesce(a.is_pix, false) as maq,
           row_number() over (partition by a.bank_connection_id, a.amount, a.transaction_date, lower(coalesce(a.description, ''))
                              order by a.transacted_at nulls last, a.transaction_id) as rn
    from public.banco_entradas_classificadas(p_user, p_de, p_ate + 1) a
    where a.motivo is null
      -- FAT-01 (04/12): a proven payment of an older sale is not a sale of the day it arrived
      and not exists (select 1 from public.banco_recebimentos_vinculados(p_user, p_de, p_ate + 1) v where v.transaction_id = a.transaction_id)
  ),
  pareado as (
    select c.*,
           row_number() over (partition by c.amount, c.transaction_date, c.chave_desc, c.rn
                              order by (c.transacted_at is null), c.bank_connection_id) as pos
    from cand c
  ),
  base as (
    select p.amount, p.transaction_date, p.visto, p.maq,
           case
             when p.transacted_at is not null
                  and (p.transacted_at at time zone 'America/Sao_Paulo')::time = time '00:00' then null
             else coalesce(p.transacted_at,
               case when (p.visto at time zone 'America/Sao_Paulo')::date <= p.transaction_date + 1 then p.visto end)
           end as quando
    from pareado p
    where p.pos = 1
  ),
  tx as (
    select x.amount, x.maq, x.quando, x.visto,
           (x.quando at time zone 'America/Sao_Paulo')::date as dia_cal,
           (x.quando at time zone 'America/Sao_Paulo')::time as hora,
           (select s.d from sess s
             where x.quando is not null and s.ini <= x.quando
               and x.quando < (((s.d + 2)::timestamp) at time zone 'America/Sao_Paulo')
             order by s.ini desc limit 1) as dia_defcon,
           x.transaction_date
    from base x
  ),
  atribuido as (
    select t.amount, t.maq, t.quando, t.visto,
           case
             when t.quando is null then t.transaction_date
             when t.dia_defcon = t.dia_cal then t.dia_cal
             -- 02/11: from 06:00 on, a day he sold / opened the Foco keeps its own Pix
             when t.hora >= time '06:00'
                  and (exists (select 1 from sess s where s.d = t.dia_cal) or exists (select 1 from vendeu v where v.d = t.dia_cal))
               then t.dia_cal
             when exists (select 1 from sess s where s.d = t.dia_cal)
               then coalesce(t.dia_defcon, t.dia_cal - 1)
             when t.dia_defcon is not null then t.dia_defcon
             else t.dia_cal
           end as dia
    from tx t
  )
  select a.dia, a.amount, a.maq, a.quando, a.visto
    from atribuido a
   where a.dia between p_de and p_ate;
$function$;

create or replace function public.calote_banco_de(p_user uuid, p_de date, p_ate date)
returns table(dia date, recuperado numeric, n integer)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
  with dias as (
    select r.dia from public.ranking_valor_dias(p_de, p_ate, p_user) r
     where r.pelo_banco and p_user is not null and p_ate >= p_de and p_ate - p_de <= 400
       and r.dia >= coalesce(public.banco_ligou_em(p_user), 'infinity'::date)
  ),
  fim as (
    select cs.date as d, max(cs.ended_at) as fim from public.challenge_sessions cs
     where cs.user_id = p_user and cs.date between p_de and p_ate and cs.ended_at is not null
     group by cs.date
  ),
  e as (
    select x.dia, x.amount, x.quando > f.fim as depois
      from public.banco_entradas_detalhe(p_user, p_de, p_ate) x
      join fim f on f.d = x.dia
     where x.dia in (select dias.dia from dias)
    union all
    -- FAT-01 (04/12): a proven payment of an older sale completes the day of that sale
    select v.dia_venda, v.valor, true
      from public.banco_recebimentos_vinculados(p_user, p_de, (now() at time zone 'America/Sao_Paulo')::date) v
     where v.dia_venda between p_de and p_ate and v.dia_venda in (select dias.dia from dias)
  ),
  t as (
    select e.dia,
           coalesce(sum(e.amount) filter (where not coalesce(e.depois, false)), 0) as antes,
           coalesce(sum(e.amount) filter (where e.depois), 0) as depois,
           count(*) filter (where e.depois)::int as n
      from e group by e.dia
  )
  select t.dia,
         round(least(t.depois, greatest(
           coalesce(nullif(public.banco_lancado_dia(p_user, t.dia), 0),
                    (select coalesce(s.total_profit, 0) + coalesce(s.total_debt, 0) from public.daily_sales s
                      where s.user_id = p_user and s.date = t.dia))
           - coalesce((select s.cash_sales from public.daily_sales s where s.user_id = p_user and s.date = t.dia), 0)
           - t.antes, 0)), 2),
         t.n
    from t
   where t.depois > 0;
end $$;

create or replace function public.relatorio_calote_banco(p_de date, p_ate date)
returns table(dia date, recuperado numeric, n integer)
language sql stable security definer set search_path = public as $$
  with u as (select auth.uid() as id),
  dias as (
    select r.dia from public.ranking_valor_dias(p_de, p_ate, (select id from u)) r
     where r.pelo_banco and (select id from u) is not null and p_ate >= p_de and p_ate - p_de <= 400
       and r.dia >= coalesce(public.banco_ligou_em((select id from u)), 'infinity'::date)  -- 09/11
  ),
  fim as (
    select cs.date as d, max(cs.ended_at) as fim from public.challenge_sessions cs
     where cs.user_id = (select id from u) and cs.date between p_de and p_ate and cs.ended_at is not null
     group by cs.date
  ),
  e as (
    select x.dia, x.amount, x.quando > f.fim as depois
      from public.banco_entradas_detalhe((select id from u), p_de, p_ate) x
      join fim f on f.d = x.dia
     where x.dia in (select dia from dias)
    union all
    -- FAT-01 (04/12): a proven payment of an older sale completes the day of that sale
    select v.dia_venda, v.valor, true
      from public.banco_recebimentos_vinculados((select id from u), p_de, (now() at time zone 'America/Sao_Paulo')::date) v
     where v.dia_venda between p_de and p_ate and v.dia_venda in (select dia from dias)
  ),
  t as (
    select e.dia,
           coalesce(sum(e.amount) filter (where not coalesce(e.depois, false)), 0) as antes,
           coalesce(sum(e.amount) filter (where e.depois), 0) as depois,
           count(*) filter (where e.depois)::int as n
      from e group by e.dia
  )
  select t.dia,
         round(least(t.depois, greatest(
           coalesce(nullif(public.banco_lancado_dia((select id from u), t.dia), 0),
                    (select coalesce(s.total_profit, 0) + coalesce(s.total_debt, 0) from public.daily_sales s
                      where s.user_id = (select id from u) and s.date = t.dia))
           - coalesce((select s.cash_sales from public.daily_sales s where s.user_id = (select id from u) and s.date = t.dia), 0)
           - t.antes, 0)), 2),
         t.n
    from t
   where t.depois > 0;
$$;

create or replace function public.banco_reconciliar(p_user uuid, p_desde date)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r record; e record;
  v_lanc numeric; v_teto numeric; v_exced numeric; v_rec numeric;
  v_base numeric; v_excesso numeric; v_dtap numeric; v_duplicado numeric; v_extra numeric; v_ok boolean;
  v_card numeric; v_pix numeric; v_debt numeric;
  v_plan uuid; v_tot numeric;
  v_ligou date;
  n integer := 0; meses text[] := '{}'; m text;
begin
  if not (public.orbis_pro_ativo(p_user) or public.open_finance_teste(p_user)) then return 0; end if;
  select min((bc.created_at at time zone 'America/Sao_Paulo')::date) into v_ligou
    from public.bank_connections bc where bc.user_id = p_user;
  if v_ligou is null then return 0; end if;

  for r in
    select ds.id, ds.date,
           coalesce(ds.cash_sales, 0) as din, coalesce(ds.card_sales, 0) as card,
           coalesce(ds.pix_sales, 0) as pix, coalesce(ds.total_debt, 0) as debt,
           coalesce(ds.total_profit, 0) + coalesce(ds.total_debt, 0) as vend
      from public.daily_sales ds
     where ds.user_id = p_user
       and ds.date between greatest(coalesce(p_desde, hoje - 6), public.ranking_banco_desde(), v_ligou) and hoje - 1
       and not ds.pix_manual
       and exists (select 1 from public.challenge_sessions cs where cs.user_id = p_user and cs.date = ds.date and cs.ended_at is not null)
       and exists (select 1 from public.bank_connections c
                    where c.user_id = p_user and coalesce(c.status, '') <> 'deleted'
                      and c.leitura_ok_em >= (((ds.date + 1)::timestamp) at time zone 'America/Sao_Paulo'))
  loop
    select coalesce(sum(x.pix), 0) as pix, coalesce(sum(x.maquininha), 0) as maq
      into e from public.banco_entradas_por_dia(p_user, r.date, r.date) x;

    v_lanc := public.banco_lancado_dia(p_user, r.date);
    if v_lanc <= 0 then v_lanc := r.vend; end if;
    v_ok := exists (select 1 from public.banco_excesso_ok o where o.user_id = p_user and o.dia = r.date);
    if r.date >= public.faturamento_regra_desde() then
      -- 04/12 (Rick): a sale the bank found counts, even if it was never tapped. What does NOT count:
      --  * the money the seller moved from Pix/card to cash ("Ajustar dinheiro"): the bank still shows
      --    it as Pix, but it is the same sale already counted as cash (it inflated 37 days);
      --  * bank money above the usual tolerance (R$ 500) until the seller confirms it was sales:
      --    it waits in banco_excedente_dia (visible, never lost). Confirming never re-counts the
      --    moved cash.
      v_base := greatest(v_lanc - r.din, 0);
      v_excesso := greatest(e.pix + e.maq - v_base, 0);
      select coalesce(sum(ds.amount), 0) into v_dtap
        from public.challenge_sessions cs join public.defcon_sales ds on ds.session_id = cs.id and not coalesce(ds.late, false) and ds.method = 'dinheiro'
       where cs.user_id = p_user and cs.date = r.date;
      v_duplicado := least(v_excesso, greatest(r.din - v_dtap, 0));
      v_extra := case when v_ok then v_excesso - v_duplicado else least(v_excesso - v_duplicado, 500) end;
      v_teto := v_base + v_extra;
    else
      v_teto := case when v_ok then null else greatest(v_lanc - r.din, 0) + 500 end;
    end if;
    v_card := round(case when v_teto is null then e.maq else least(e.maq, v_teto) end, 2);
    v_pix  := round(case when v_teto is null then e.pix else least(e.pix, greatest(v_teto - v_card, 0)) end, 2);
    v_debt := round(greatest(v_lanc - r.din - v_card - v_pix, 0), 2);
    -- FAT-01 (04/12): a proven payment of this day's sale that arrived later lowers what was missing
    -- (it is not a sale of the day it arrived: banco_entradas_detalhe leaves it out there)
    select coalesce(sum(v.valor), 0) into v_rec
      from public.banco_recebimentos_vinculados(p_user, r.date + 1, hoje) v where v.dia_venda = r.date;
    if v_rec > 0 and v_debt > 0 then
      v_pix := round(v_pix + least(v_rec, v_debt), 2);
      v_debt := round(v_debt - least(v_rec, v_debt), 2);
    end if;

    if r.date >= public.faturamento_regra_desde() then
      v_exced := round(greatest(v_excesso - v_duplicado - v_extra, 0), 2);
      if v_exced > 0 then
        insert into public.banco_excedente_dia (user_id, dia, valor, atualizado_em) values (p_user, r.date, v_exced, now())
        on conflict (user_id, dia) do update set valor = excluded.valor, atualizado_em = now()
        where banco_excedente_dia.valor is distinct from excluded.valor;
      else
        delete from public.banco_excedente_dia where user_id = p_user and dia = r.date;
      end if;
    end if;

    if abs(v_card - r.card) < 0.005 and abs(v_pix - r.pix) < 0.005 and abs(v_debt - r.debt) < 0.005 then
      continue;
    end if;

    update public.daily_sales
       set card_sales = v_card, pix_sales = v_pix, total_debt = v_debt,
           total_profit = round(r.din + v_card + v_pix, 2),
           unpaid_sales = case when v_debt > 0 then 1 else 0 end,
           updated_at = now()
     where id = r.id;

    select p.id into v_plan from public.daily_goal_plans p where p.user_id = p_user and p.date = r.date limit 1;
    if v_plan is not null then
      select sum(coalesce(b.valor_dinheiro, 0) + coalesce(b.valor_cartao, 0) + coalesce(b.valor_pix, 0) + coalesce(b.valor_calote, 0))
        into v_tot from public.hourly_goal_blocks b where b.plan_id = v_plan;
      if coalesce(v_tot, 0) > 0 then
        update public.hourly_goal_blocks b
           set valor_dinheiro = round(r.din * s.parte, 2),
               valor_cartao   = round(v_card * s.parte, 2),
               valor_pix      = round(v_pix * s.parte, 2),
               valor_calote   = round(v_debt * s.parte, 2),
               achieved_amount = round((r.din + v_card + v_pix + v_debt) * s.parte, 2)
          from (select hb.id,
                       (coalesce(hb.valor_dinheiro, 0) + coalesce(hb.valor_cartao, 0) + coalesce(hb.valor_pix, 0) + coalesce(hb.valor_calote, 0)) / v_tot as parte
                  from public.hourly_goal_blocks hb where hb.plan_id = v_plan) s
         where b.id = s.id;
      end if;
    end if;

    n := n + 1;
    m := to_char(r.date, 'YYYY-MM');
    if not (m = any(meses)) then meses := meses || m; end if;
  end loop;

  foreach m in array meses loop
    perform public.ranking_atualizar(p_user, m);
    perform public.recalculate_ranking_positions(m);
  end loop;
  return n;
end $function$;

revoke all on function public.banco_reconciliar(uuid, date) from public, anon, authenticated;
