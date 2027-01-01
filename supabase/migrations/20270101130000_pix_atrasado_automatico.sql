-- Late Pix go back to the day of the sale, automatically (Rick, 01/01/2027).
--
-- "o usuario nao tem como saber se o pix e de ontem ou nao por isso temos que ter um sistema
-- automatico que faca tudo": nothing is asked to the seller.
--
-- Before: from 06:00 on, a day with sales kept every Pix that arrived on it (20261102040000). A Pix of
-- yesterday's sale that arrived this morning was counted as a NEW sale of today, and yesterday kept
-- showing the same money as missing. The only way back was the payer's name (FAT-01).
--
-- The rule. A Pix of day D belongs to the day before (P = D - 1) when ALL of these hold:
--   1. it arrived from 06:00 on and BEFORE the seller started D (session, first tap, or the first of
--      three Pix within one hour, which means he was already selling);
--   2. it is left over on D: the bank money of D already covers everything tapped on D without it;
--   3. it fits in what was still missing on P;
--   4. P and D are closed, were read by the bank after their midnight and were not edited by hand.
-- What does not prove anything was left out on purpose (measured on Nov/Dec 2026, read-only): the
-- exact value (most sellers have one price), a Pix after the sales started, and a gap of 2+ days.
-- It is a strong deduction, not proof: the payer's name (FAT-01) still comes first.
--
-- Why it never loses or repeats money: every entry has exactly one day. banco_entradas_base is the old
-- banco_entradas_detalhe (same body); banco_entradas_detalhe only swaps the day of the entries decided
-- here, so ranking, Raio-X, reports, calote and reconciliation read the same answer.
-- Condition 2 means D is never left short to fix P.
--
-- Limits: nothing before banco_pix_atrasado_desde(); no homologated period (ranking_congelado_ate());
-- decisions are only reviewed inside the days the reconciliation rebuilds.
-- Rollback: supabase/rollback/rollback_20270101130000_pix_atrasado_automatico.sql

create or replace function public.banco_pix_atrasado_desde() returns date
language sql immutable set search_path = '' as $$ select date '2027-01-01' $$;
revoke all on function public.banco_pix_atrasado_desde() from public, anon, authenticated;

create table if not exists public.banco_pix_atrasado (
  user_id uuid not null references auth.users (id) on delete cascade,
  transaction_id text not null,
  dia_entrada date not null,
  dia_venda date not null check (dia_venda = dia_entrada - 1),
  valor numeric not null check (valor > 0),
  faltava numeric not null,   -- what was missing on dia_venda when it was decided
  sobrava numeric not null,   -- what was left over on dia_entrada when it was decided
  decidido_em timestamptz not null default now(),
  primary key (user_id, transaction_id)
);
create index if not exists banco_pix_atrasado_dia_venda on public.banco_pix_atrasado (user_id, dia_venda);
alter table public.banco_pix_atrasado enable row level security;
revoke all on public.banco_pix_atrasado from public, anon, authenticated;
grant select, insert, update, delete on public.banco_pix_atrasado to service_role;

-- The old banco_entradas_detalhe, unchanged in what it decides; it also returns the transaction id and
-- whether the bank gave a real time.
create or replace function public.banco_entradas_base(p_user uuid, p_de date, p_ate date)
 returns table(transaction_id text, dia date, amount numeric, maq boolean, quando timestamp with time zone, visto_em timestamp with time zone, hora_real boolean)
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
      -- (asked once for the whole window, not once per entry)
      and a.transaction_id not in (select v.transaction_id from public.banco_recebimentos_vinculados(p_user, p_de, p_ate + 1) v)
  ),
  pareado as (
    select c.*,
           row_number() over (partition by c.amount, c.transaction_date, c.chave_desc, c.rn
                              order by (c.transacted_at is null), c.bank_connection_id) as pos
    from cand c
  ),
  base as (
    select p.transaction_id, p.amount, p.transaction_date, p.visto, p.maq, p.transacted_at is not null as hora_real,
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
    select x.transaction_id, x.hora_real, x.amount, x.maq, x.quando, x.visto,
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
    select t.transaction_id, t.hora_real, t.amount, t.maq, t.quando, t.visto,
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
  select a.transaction_id, a.dia, a.amount, a.maq, a.quando, a.visto, a.hora_real
    from atribuido a
   where a.dia between p_de and p_ate;
$function$;
revoke all on function public.banco_entradas_base(uuid, date, date) from public, anon, authenticated;

-- Same signature and grants as before. Each entry keeps the day of the base, except the late ones.
create or replace function public.banco_entradas_detalhe(p_user uuid, p_de date, p_ate date)
 returns table(dia date, amount numeric, maq boolean, quando timestamp with time zone, visto_em timestamp with time zone)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with b as (
    select x.* from public.banco_entradas_base(p_user, p_de, p_ate) x
    union all
    -- the day after the window is read only when one of its Pix belongs to the last day of the window
    select x.* from public.banco_entradas_base(p_user, p_ate + 1, p_ate + 1) x
     where exists (select 1 from public.banco_pix_atrasado l where l.user_id = p_user and l.dia_venda = p_ate)
  ),
  f as (
    select coalesce(l.dia_venda, b.dia) as dia, b.amount, b.maq, b.quando, b.visto_em
      from b
      left join public.banco_pix_atrasado l
        on l.user_id = p_user and l.transaction_id = b.transaction_id and l.dia_entrada = b.dia
  )
  select f.dia, f.amount, f.maq, f.quando, f.visto_em from f where f.dia between p_de and p_ate;
$function$;
revoke all on function public.banco_entradas_detalhe(uuid, date, date) from public, anon, authenticated;
grant execute on function public.banco_entradas_detalhe(uuid, date, date) to service_role;

-- Decides the late Pix of the days the reconciliation is about to rebuild. Runs at each bank read; the
-- same data always gives the same answer, and a decision that stopped being true is taken back.
create or replace function public.banco_pix_atrasado_decidir(p_user uuid, p_desde date default null)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_de date;   -- first day that may receive a late Pix
  n integer;
begin
  v_de := greatest(coalesce(p_desde, hoje - 6), public.banco_pix_atrasado_desde(), public.ranking_banco_desde(),
                   public.banco_ligou_em(p_user), public.ranking_congelado_ate() + 1);
  if p_user is null or v_de > hoje - 2 then return 0; end if;

  with b as materialized (
    select * from public.banco_entradas_base(p_user, v_de, hoje - 1)
  ),
  ses as (
    select cs.date as d, min(cs.started_at) as ini
      from public.challenge_sessions cs
     where cs.user_id = p_user and cs.date between v_de and hoje - 1
     group by cs.date
    having bool_or(cs.ended_at is not null)
  ),
  taps as (
    select cs.date as d, min(s.created_at) filter (where s.method <> 'gorjeta') as primeira,
           coalesce(sum(s.amount) filter (where s.method = 'dinheiro'), 0) as dinheiro
      from public.challenge_sessions cs join public.defcon_sales s on s.session_id = cs.id and not coalesce(s.late, false)
     where cs.user_id = p_user and cs.date between v_de and hoje - 1
     group by cs.date
  ),
  -- three Pix within one hour: he was already selling, even without opening the day
  movimento as (
    select x.dia as d, min(x.quando) as ini
      from (select b.dia, b.quando, lead(b.quando, 2) over (partition by b.dia order by b.quando) as terceiro
              from b where not b.maq and b.quando >= ((b.dia::timestamp + time '06:00') at time zone 'America/Sao_Paulo')) x
     where x.terceiro - x.quando <= interval '1 hour'
     group by x.dia
  ),
  banco as (select b.dia as d, sum(b.amount) as total from b group by b.dia),
  dias as (
    select ds.date as d, least(ses.ini, taps.primeira, movimento.ini) as ini,
           public.banco_lancado_dia(p_user, ds.date) as lancado,
           coalesce(ds.cash_sales, 0) as din, coalesce(taps.dinheiro, 0) as din_tocado,
           coalesce(banco.total, 0) as caiu
      from public.daily_sales ds
      join ses on ses.d = ds.date
      left join taps on taps.d = ds.date
      left join movimento on movimento.d = ds.date
      left join banco on banco.d = ds.date
     where ds.user_id = p_user and ds.date between v_de and hoje - 1 and not ds.pix_manual
       and exists (select 1 from public.bank_connections c
                    where c.user_id = p_user and coalesce(c.status, '') <> 'deleted'
                      and c.leitura_ok_em >= (((ds.date + 1)::timestamp) at time zone 'America/Sao_Paulo'))
  ),
  pares as (
    select e.d as entrada, v.d as venda, e.ini,
           round(v.lancado - v.din - v.caiu - coalesce((
             select sum(r.valor) from public.banco_recebimentos_vinculados(p_user, v.d + 1, hoje) r where r.dia_venda = v.d), 0), 2) as falta,
           -- cash the seller moved from Pix is the same sale the bank shows: it is not left over
           round(e.caiu - (e.lancado - least(e.din, e.din_tocado)), 2) as sobra
      from dias e join dias v on v.d = e.d - 1
     where e.lancado > 0 and v.lancado > 0
       and v.lancado - v.din - v.caiu > 0.005
       and e.caiu - (e.lancado - least(e.din, e.din_tocado)) > 0.005
  ),
  candidatos as (
    select b.transaction_id, b.amount, p.entrada, p.venda, p.falta, p.sobra,
           sum(b.amount) over (partition by p.entrada order by b.quando, b.transaction_id) as acumulado
      from pares p
      join b on b.dia = p.entrada
     where not b.maq and b.hora_real
       and b.quando >= ((p.entrada::timestamp + time '06:00') at time zone 'America/Sao_Paulo')
       and b.quando < p.ini
       and b.amount <= least(p.falta, p.sobra) + 0.005
  ),
  novo as materialized (
    select * from candidatos c where c.acumulado <= least(c.falta, c.sobra) + 0.005
  ),
  desfeito as (
    delete from public.banco_pix_atrasado l
     where l.user_id = p_user and l.dia_venda between v_de and hoje - 2
       and not exists (select 1 from novo where novo.transaction_id = l.transaction_id)
  )
  insert into public.banco_pix_atrasado as l (user_id, transaction_id, dia_entrada, dia_venda, valor, faltava, sobrava)
  select p_user, novo.transaction_id, novo.entrada, novo.venda, novo.amount, novo.falta, novo.sobra from novo
  on conflict (user_id, transaction_id) do update
    set dia_entrada = excluded.dia_entrada, dia_venda = excluded.dia_venda, valor = excluded.valor,
        faltava = excluded.faltava, sobrava = excluded.sobrava, decidido_em = now()
    where (l.dia_entrada, l.valor) is distinct from (excluded.dia_entrada, excluded.valor);
  get diagnostics n = row_count;
  return n;
end $function$;
revoke all on function public.banco_pix_atrasado_decidir(uuid, date) from public, anon, authenticated;
grant execute on function public.banco_pix_atrasado_decidir(uuid, date) to service_role;

-- banco_reconciliar: only the "perform banco_pix_atrasado_decidir" line is new.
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

  -- 01/01/2027 (Rick): late Pix go back to the day of the sale before the days are rebuilt
  perform public.banco_pix_atrasado_decidir(p_user, p_desde);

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
