-- One revenue rule for every writer (Rick, 04/12/2026 — Phase 3, docs/fontes-faturamento.md).
--
-- A day: vendido = caiu + faltou. Only a SALE raises vendido — a sale tapped in DEFCON, typed by the
-- seller, or FOUND BY THE BANK (a bank sale is a sale even if it was never tapped). Not sales:
--   * a receipt of an older sale -> lowers that older day's "faltou" (never a new sale);
--   * the cash the seller moved from Pix ("Ajustar dinheiro") -> the bank still shows it as Pix, but
--     it is the same sale, already counted as cash;
--   * bank money above the usual R$ 500 tolerance -> waits in banco_excedente_dia until the seller
--     confirms it was sales (banco_excesso_ok); visible, never lost.
--
-- Changes:
--   1. banco_reconciliar: removes the cash double count; above the tolerance is kept pending instead
--      of silently dropped. Bank sales within the tolerance count exactly as before. Only days from
--      faturamento_regra_desde() (04/12/2026) on: no past day is recalculated.
--   2. cobranca_registrar_paga: a paid charge lowers the sale day's "faltou" up to what was missing;
--      it no longer adds revenue above it, and no longer creates a day out of nothing.
-- pix_dia_manual writes no money (only the manual flag); the "Ajustar dia" modal and the late Pix are
-- fixed in the app; all covered by tests.
-- Rollback: re-run banco_reconciliar from 20261117230000_mp_liberacao_de_dinheiro.sql and
-- cobranca_registrar_paga from supabase/producao-recuperado/sql/funcoes-integracoes-diretas.sql.

create or replace function public.faturamento_regra_desde() returns date
language sql immutable set search_path = '' as $$ select date '2026-12-04' $$;

create table if not exists public.banco_excedente_dia (
  user_id uuid not null,
  dia date not null,
  valor numeric not null check (valor > 0),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.banco_excedente_dia enable row level security;
revoke all on public.banco_excedente_dia from public, anon, authenticated;
grant select on public.banco_excedente_dia to authenticated;
drop policy if exists banco_excedente_dia_dono on public.banco_excedente_dia;
create policy banco_excedente_dia_dono on public.banco_excedente_dia for select to authenticated using (user_id = auth.uid());

create or replace function public.banco_reconciliar(p_user uuid, p_desde date)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  r record; e record;
  v_lanc numeric; v_teto numeric; v_exced numeric;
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

create or replace function public.cobranca_registrar_paga(p_id uuid, p_valor numeric default null::numeric, p_pago_em timestamp with time zone default now(), p_payment_id text default null::text)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare
  v_cob public.cobrancas%rowtype;
  v_valor numeric;
  v_ds record;
  v_abate numeric;
begin
  if auth.jwt() ->> 'role' is distinct from 'service_role' then
    raise exception 'so o servidor pode confirmar pagamento';
  end if;

  select * into v_cob from public.cobrancas where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'motivo', 'nao_encontrada');
  end if;
  if v_cob.lancada then
    return jsonb_build_object('ok', true, 'motivo', 'ja_lancada');
  end if;

  v_valor := round(coalesce(p_valor, v_cob.valor)::numeric, 2);

  update public.cobrancas
     set status = 'paga',
         paga_em = coalesce(p_pago_em, now()),
         valor_pago = v_valor,
         provider_payment_id = coalesce(p_payment_id, provider_payment_id),
         lancada = true
   where id = p_id;

  -- born together with the sale: the value is ALREADY in the day, only confirm
  if not v_cob.abate_calote then
    return jsonb_build_object('ok', true, 'valor', v_valor, 'abateu', false, 'user_id', v_cob.user_id);
  end if;

  select * into v_ds from public.daily_sales
   where user_id = v_cob.user_id and date = v_cob.data
   limit 1 for update;

  -- 04/12: a payment of an older sale lowers that day's "faltou" up to what was missing.
  -- It never adds revenue above what was sold, and never creates a day out of nothing.
  if not found then
    return jsonb_build_object('ok', true, 'valor', v_valor, 'abateu', false, 'motivo', 'sem_dia', 'user_id', v_cob.user_id);
  end if;
  v_abate := round(least(v_valor, greatest(coalesce(v_ds.total_debt, 0), 0)), 2);
  if v_abate > 0 then
    update public.daily_sales
       set total_profit = coalesce(total_profit, 0) + v_abate,
           pix_sales    = coalesce(pix_sales, 0) + v_abate,
           total_debt   = greatest(0, coalesce(total_debt, 0) - v_abate),
           unpaid_sales = case when greatest(0, coalesce(total_debt, 0) - v_abate) > 0 then 1 else 0 end,
           updated_at   = now()
     where id = v_ds.id;
  end if;

  return jsonb_build_object('ok', true, 'valor', v_valor, 'abateu', v_abate > 0, 'abatido', v_abate,
                            'acima_do_que_faltava', round(v_valor - v_abate, 2), 'user_id', v_cob.user_id);
end;
$function$;
revoke all on function public.cobranca_registrar_paga(uuid, numeric, timestamp with time zone, text) from public, anon;
