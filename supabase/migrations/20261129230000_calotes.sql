-- ============================================================================================
-- VANT Financial Core, E7 (Rick, 29/11/2026): calotes. Pending, received and confirmed loss are
-- three different things. Released accounts only (financeiro_core_contas).
--
-- The amount of a day that did not come in (daily_sales.total_debt, what the DEFCON close finds
-- between sold and received) stays as the original and is never changed. The seller settles it
-- with events, each undoable (soft: the row is kept with desfeito_em):
--   recebido  money that came in later, on its date: cash moves on that date, revenue never again
--             (the sale was already "Vendeu" on its day)
--   perda     "Não vai pagar": the loss enters the profit once, on the date it is confirmed (closed
--             months never change)
-- A receipt after a confirmed loss reverses it: the reversal enters the profit on the receipt date
-- as "recuperado". Per day: received <= original; effective loss = min(confirmed, original − received);
-- pending = original − received − effective loss.
-- Ready for the future "VANT Anticalote": each event can name the customer.
-- Rollback: drop function financeiro_periodo_de(uuid,date,date); alter function financeiro_periodo_e6_de rename to financeiro_periodo_de.
-- ============================================================================================

alter function public.financeiro_periodo_de(uuid, date, date) rename to financeiro_periodo_e6_de;
revoke all on function public.financeiro_periodo_e6_de(uuid, date, date) from public, anon, authenticated;

create table if not exists public.calote_baixas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dia_origem date not null,
  tipo text not null check (tipo in ('recebido', 'perda')),
  valor numeric not null check (valor > 0),
  data date not null,
  cliente text,
  criado_em timestamptz not null default clock_timestamp(),  -- the exact moment: two answers in one transaction keep their order
  desfeito_em timestamptz
);
create index if not exists calote_baixas_user on public.calote_baixas (user_id, dia_origem);
alter table public.calote_baixas enable row level security;
drop policy if exists "dono le baixas de calote" on public.calote_baixas;
create policy "dono le baixas de calote" on public.calote_baixas for select using (user_id = auth.uid());
revoke all on public.calote_baixas from public, anon, authenticated;
grant select on public.calote_baixas to authenticated;

-- every origin day with something not received, and how it stands today
create or replace function public.calotes_dias_de(p_user uuid) returns table (dia date, original numeric, recebido numeric, perda numeric, pendente numeric)
language sql stable security definer set search_path to 'public' as $$
  with b as (
    select dia_origem, coalesce(sum(valor) filter (where tipo = 'recebido'), 0) as r, coalesce(sum(valor) filter (where tipo = 'perda'), 0) as l
      from public.calote_baixas where user_id = p_user and desfeito_em is null group by 1),
  d as (select ds.date, round(coalesce(ds.total_debt, 0), 2) as o from public.daily_sales ds where ds.user_id = p_user and coalesce(ds.total_debt, 0) > 0)
  select d.date, d.o, least(coalesce(b.r, 0), d.o),
         greatest(0, least(coalesce(b.l, 0), d.o - least(coalesce(b.r, 0), d.o))),
         greatest(0, d.o - least(coalesce(b.r, 0), d.o) - greatest(0, least(coalesce(b.l, 0), d.o - least(coalesce(b.r, 0), d.o))))
    from d left join b on b.dia_origem = d.date
$$;

-- what the settlements do to a period, by the date of each event: losses, reversals and money in
create or replace function public.calotes_periodo_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare e record; v_dia date; v_o numeric; v_r numeric; v_l numeric; v_le numeric; v_le_novo numeric; v_rr numeric;
        v_perdas numeric := 0; v_recup numeric := 0; v_receb numeric := 0;
begin
  for e in
    select b.*, coalesce(ds.total_debt, 0) as original from public.calote_baixas b
      left join public.daily_sales ds on ds.user_id = b.user_id and ds.date = b.dia_origem
     where b.user_id = p_user and b.desfeito_em is null and b.data <= p_ate
     order by b.dia_origem, b.data, b.criado_em, b.id
  loop
    if v_dia is distinct from e.dia_origem then v_dia := e.dia_origem; v_o := e.original; v_r := 0; v_l := 0; v_le := 0; end if;
    v_rr := v_r;
    if e.tipo = 'recebido' then v_r := least(v_o, v_r + e.valor); else v_l := v_l + e.valor; end if;
    v_le_novo := greatest(0, least(v_l, v_o - v_r));
    if e.data >= p_de then
      if v_le_novo > v_le then v_perdas := v_perdas + (v_le_novo - v_le); else v_recup := v_recup + (v_le - v_le_novo); end if;
      v_receb := v_receb + (v_r - v_rr);
    end if;
    v_le := v_le_novo;
  end loop;
  return jsonb_build_object('perdas', round(v_perdas, 2), 'recuperado', round(v_recup, 2), 'recebido', round(v_receb, 2),
    'pendente', coalesce((select round(sum(pendente), 2) from public.calotes_dias_de(p_user) where dia <= p_ate), 0),
    'pendente_do_periodo', coalesce((select round(sum(pendente), 2) from public.calotes_dias_de(p_user) where dia between p_de and p_ate), 0),
    -- what the DEFCON counted as sold by Pix/cash/card but did not come in at the close of the period's days
    'nao_recebido_no_dia', coalesce((select round(sum(original), 2) from public.calotes_dias_de(p_user) where dia between p_de and p_ate), 0));
end $$;

-- the Financial Core: profit − confirmed losses + reversals; cash + money received later
create or replace function public.financeiro_periodo_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare f jsonb := public.financeiro_periodo_e6_de(p_user, p_de, p_ate); c jsonb := public.calotes_periodo_de(p_user, p_de, p_ate);
        r jsonb := f -> 'resultados'; v_aj numeric; v_est jsonb; v_cx jsonb;
begin
  v_aj := (c ->> 'recuperado')::numeric - (c ->> 'perdas')::numeric;
  v_est := r -> 'estimado';
  if v_est ->> 'valor' is not null then
    v_est := v_est || jsonb_build_object('valor', round((v_est ->> 'valor')::numeric + v_aj, 2), 'minimo', round((v_est ->> 'minimo')::numeric + v_aj, 2));
  end if;
  v_cx := r -> 'caixa';
  -- cash = what really came in: the sales taps minus what did not come in at the close, plus what was
  -- received later (on its date). Counting the taps AND the later receipt would take the same money twice.
  v_cx := v_cx || jsonb_build_object(
    'recebido', round((v_cx ->> 'recebido')::numeric - (c ->> 'nao_recebido_no_dia')::numeric + (c ->> 'recebido')::numeric, 2),
    'valor', round((v_cx ->> 'valor')::numeric - (c ->> 'nao_recebido_no_dia')::numeric + (c ->> 'recebido')::numeric, 2),
    'recebido_depois', (c ->> 'recebido')::numeric);
  return f || jsonb_build_object(
    'a_receber', (c ->> 'pendente_do_periodo')::numeric,
    'lucro_operacional', round((f ->> 'lucro_operacional')::numeric + v_aj, 2),
    'calotes', c,
    'resultados', r || jsonb_build_object(
      'apurado', case when r ->> 'apurado' is not null then round((r ->> 'apurado')::numeric + v_aj, 2) end,
      'estimado', v_est, 'caixa', v_cx));
end $$;

-- 2. the app ----------------------------------------------------------------------------------
create or replace function public.calotes_pendentes(p_de date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null or not exists (select 1 from public.financeiro_core_contas c where c.user_id = auth.uid()) then return null; end if;
  -- with the Pix the bank shows arriving after that day's DEFCON (the report's own reading): a hint, never automatic
  if to_regprocedure('public.relatorio_calote_banco(date,date)') is not null then
    return coalesce((select jsonb_agg(jsonb_build_object('dia', c.dia, 'original', c.original, 'recebido', c.recebido, 'perda', c.perda, 'pendente', c.pendente,
                                                         'banco_depois', least(coalesce(b.recuperado, 0), c.pendente)) order by c.dia desc)
                       from public.calotes_dias_de(auth.uid()) c
                       left join public.relatorio_calote_banco(p_de, (now() at time zone 'America/Sao_Paulo')::date) b on b.dia = c.dia
                      where c.dia >= p_de and c.pendente > 0), '[]'::jsonb);
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'original', original, 'recebido', recebido, 'perda', perda, 'pendente', pendente, 'banco_depois', 0) order by dia desc)
                     from public.calotes_dias_de(auth.uid()) where dia >= p_de and pendente > 0), '[]'::jsonb);
end $$;

create or replace function public.calote_baixar(p_dia date, p_tipo text, p_valor numeric, p_data date default null, p_cliente text default null) returns uuid
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); v record; v_id uuid; v_data date := coalesce(p_data, (now() at time zone 'America/Sao_Paulo')::date);
begin
  if u is null or not exists (select 1 from public.financeiro_core_contas c where c.user_id = u) then raise exception 'nao_liberado' using errcode = '42501'; end if;
  if p_tipo not in ('recebido', 'perda') then raise exception 'tipo_invalido'; end if;
  select * into v from public.calotes_dias_de(u) where dia = p_dia;
  if not found then raise exception 'dia_sem_calote'; end if;
  if v_data < p_dia or v_data > (now() at time zone 'America/Sao_Paulo')::date then raise exception 'data_invalida'; end if;
  -- a receipt may also reverse a confirmed loss; a loss only of what is still pending
  if coalesce(p_valor, 0) <= 0 or p_valor > (case when p_tipo = 'recebido' then v.original - v.recebido else v.pendente end) + 0.005 then
    raise exception 'valor_invalido';
  end if;
  insert into public.calote_baixas (user_id, dia_origem, tipo, valor, data, cliente)
  values (u, p_dia, p_tipo, round(p_valor, 2), v_data, nullif(trim(p_cliente), '')) returning id into v_id;
  return v_id;
end $$;

create or replace function public.calote_desfazer(p_id uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.calote_baixas set desfeito_em = now() where id = p_id and user_id = auth.uid() and desfeito_em is null;
  return found;
end $$;

revoke all on function public.calotes_dias_de(uuid), public.calotes_periodo_de(uuid, date, date) from public, anon, authenticated;
revoke all on function public.financeiro_periodo_de(uuid, date, date) from public, anon, authenticated;
revoke all on function public.calotes_pendentes(date), public.calote_baixar(date, text, numeric, date, text), public.calote_desfazer(uuid) from public, anon;
grant execute on function public.calotes_pendentes(date), public.calote_baixar(date, text, numeric, date, text), public.calote_desfazer(uuid) to authenticated;
