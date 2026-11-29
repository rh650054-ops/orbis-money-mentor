-- ============================================================================================
-- VANT Financial Core, E5 (Rick, 29/11/2026): an operating expense typed by the seller and the
-- same expense read from the bank are two sources of ONE expense. Released accounts only
-- (financeiro_core_contas); nothing changes for the others.
--
--   Uber only in the bank ........ R$ 9      Uber typed and in the bank (same ride) ... R$ 9
--   Uber only typed .............. R$ 9      two different rides of R$ 9 ............... R$ 18
--   a personal Uber is never a business expense.
--
-- Everything is computed when read, from the originals (daily_sales, personal_expenses,
-- extrato_lancamentos, mercado_compras, compras_mercadoria), which are never changed: the result
-- does not depend on what arrived first (a bank import two days late gives the same answer), each
-- expense is counted once, and the seller's decisions (it was work / it was personal / they are
-- different / they are the same) live apart and can be undone.
--
-- Matching never uses the value alone (Rick, 29/11): same group (transport, food, other), same value
-- (1 cent), same or next day, at most 3 h apart when both sides have a time. That only SUGGESTS the
-- same expense: it is counted once (the larger side) and shown to the seller as a possible duplicate
-- ("Mesmo gasto" / "Gastos diferentes"). It is joined for sure only by the seller's word, or when the
-- typed name matches the bank merchant and there is no other candidate.
--
-- A bank expense in a personal category (Uber, restaurant, delivery) counts as work when the seller
-- marked it, typed it too, or it happened during the street day (from 2 h before the DEFCON started
-- to 2 h after it ended; a session past midnight covers the next morning). The DEFCON hours are
-- evidence, never a condition: anything else waits for the seller ("Trabalho" / "Pessoal") and is
-- not counted until then; it is never made personal by itself. Fuel, bus and taxes classified as
-- "corre" count by themselves.
--
-- Purchases of merchandise (Mercado, Mercadorias screen, quick "Mercadoria" cost, bank; not
-- daily_sales.cost, which holds the CMV the DEFCON writes) are deduplicated the same way and reported as cash out; they never
-- enter the profit (the CMV of E4 does).
-- ============================================================================================

-- 1. each typed transport/food amount gets its own row with the time it was typed ---------------
create table if not exists public.despesa_manuais (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  grupo text not null check (grupo in ('transporte', 'alimentacao')),
  valor numeric not null check (valor > 0),
  criado_em timestamptz not null default now()
);
create index if not exists despesa_manuais_user_dia on public.despesa_manuais (user_id, dia);
alter table public.despesa_manuais enable row level security;
drop policy if exists "dono le despesas digitadas" on public.despesa_manuais;
create policy "dono le despesas digitadas" on public.despesa_manuais for select using (user_id = auth.uid());
revoke all on public.despesa_manuais from public, anon, authenticated;
grant select on public.despesa_manuais to authenticated;

-- keeps the rows of one day and group equal to the typed total: an increase is a new row (typed
-- now), a decrease removes the most recent rows first
create or replace function public.despesa_manual_ajustar(p_user uuid, p_dia date, p_grupo text, p_antes numeric, p_depois numeric)
returns void language plpgsql security definer set search_path to 'public' as $$
declare v_sobra numeric; r record;
begin
  if coalesce(p_depois, 0) > coalesce(p_antes, 0) + 0.004 then
    insert into public.despesa_manuais (user_id, dia, grupo, valor) values (p_user, p_dia, p_grupo, round(p_depois - coalesce(p_antes, 0), 2));
  end if;
  select coalesce(sum(valor), 0) - greatest(coalesce(p_depois, 0), 0) into v_sobra
    from public.despesa_manuais where user_id = p_user and dia = p_dia and grupo = p_grupo;
  for r in select id, valor from public.despesa_manuais where user_id = p_user and dia = p_dia and grupo = p_grupo
            order by criado_em desc, id desc loop
    exit when v_sobra <= 0.004;
    if r.valor <= v_sobra + 0.004 then
      delete from public.despesa_manuais where id = r.id; v_sobra := v_sobra - r.valor;
    else
      update public.despesa_manuais set valor = round(valor - v_sobra, 2) where id = r.id; v_sobra := 0;
    end if;
  end loop;
end $$;

create or replace function public.despesa_manuais_do_dia() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_user uuid := coalesce(new.user_id, old.user_id);
begin
  if not exists (select 1 from public.financeiro_core_contas c where c.user_id = v_user) then return null; end if;
  if tg_op in ('UPDATE', 'DELETE') and (tg_op = 'DELETE' or old.date is distinct from new.date) then
    perform public.despesa_manual_ajustar(old.user_id, old.date, 'transporte', coalesce(old.transport_cost, 0), 0);
    perform public.despesa_manual_ajustar(old.user_id, old.date, 'alimentacao', coalesce(old.food_cost, 0), 0);
  end if;
  if tg_op = 'DELETE' then return null; end if;
  perform public.despesa_manual_ajustar(new.user_id, new.date, 'transporte',
    case when tg_op = 'UPDATE' and old.date = new.date then coalesce(old.transport_cost, 0) else 0 end, coalesce(new.transport_cost, 0));
  perform public.despesa_manual_ajustar(new.user_id, new.date, 'alimentacao',
    case when tg_op = 'UPDATE' and old.date = new.date then coalesce(old.food_cost, 0) else 0 end, coalesce(new.food_cost, 0));
  return null;
end $$;
drop trigger if exists daily_sales_despesa_manuais on public.daily_sales;
create trigger daily_sales_despesa_manuais after insert or delete or update of transport_cost, food_cost, date on public.daily_sales
  for each row execute function public.despesa_manuais_do_dia();

-- 2. the seller's answers about a bank entry, in two independent parts (undo = clear that part):
--    natureza: trabalho | pessoal          par: mesma (with which typed/registered entry) | diferentes
create table if not exists public.despesa_decisoes (
  user_id uuid not null references auth.users(id) on delete cascade,
  banco_id uuid not null,
  natureza text check (natureza in ('trabalho', 'pessoal')),
  par text check (par in ('mesma', 'diferentes')),
  manual_ref text,
  atualizado_em timestamptz not null default now(),
  primary key (user_id, banco_id),
  check ((par is not distinct from 'mesma') = (manual_ref is not null)),
  check (natureza is not null or par is not null)
);
alter table public.despesa_decisoes enable row level security;
drop policy if exists "dono le decisoes de despesa" on public.despesa_decisoes;
create policy "dono le decisoes de despesa" on public.despesa_decisoes for select using (user_id = auth.uid());
revoke all on public.despesa_decisoes from public, anon, authenticated;
grant select on public.despesa_decisoes to authenticated;

-- bank expense group by category (null = not an operating expense)
create or replace function public.despesa_grupo_banco(p_categoria text) returns text
language sql immutable as $$
  select case when p_categoria in ('transporte_app', 'combustivel', 'onibus') then 'transporte'
              when p_categoria in ('restaurante', 'delivery') then 'alimentacao'
              when p_categoria = 'impostos' then 'outros' end $$;

create or replace function public.despesa_grupo_manual(p_categoria text) returns text
language sql immutable as $$
  select case when lower(coalesce(p_categoria, '')) like '%mercadoria%' or lower(coalesce(p_categoria, '')) = 'merchandise' then null
              when lower(coalesce(p_categoria, '')) like 'transporte%' or lower(coalesce(p_categoria, '')) like '%combust%' then 'transporte'
              when lower(coalesce(p_categoria, '')) like 'aliment%' or lower(coalesce(p_categoria, '')) like '%almo%'
                   or lower(coalesce(p_categoria, '')) like '%lanche%' or lower(coalesce(p_categoria, '')) = 'food' then 'alimentacao'
              else 'outros' end $$;

-- evidence that a typed entry and a bank entry are the same: the name the seller typed shares a word
-- (3+ letters, not a generic one like "Transporte") with the bank merchant. Same value, category and
-- time alone are NOT enough (Rick, 29/11): they only suggest, and the seller confirms.
create or replace function public.despesa_nomes_batem(p_digitado text, p_banco text) returns boolean
language sql immutable as $$
  select coalesce(bool_or(position(w in lower(coalesce(p_banco, ''))) > 0), false)
    from regexp_split_to_table(lower(coalesce(p_digitado, '')), '[^a-z0-9à-ú]+') w
   where length(w) >= 3 and w not in ('transporte', 'alimentação', 'alimentacao', 'mercadoria', 'outros', 'gasto', 'custo', 'almoço',
                                       'almoco', 'lanche', 'comida', 'compra', 'compras', 'pagamento', 'outro', 'dia') $$;

-- bank outflows that may be an expense or a purchase (same filters as the report: from the day
-- the first bank was connected, no transfers between own accounts, no refunded outflow, no bank
-- the seller marked as personal, nothing taken out of the analysis)
create or replace function public.despesa_saidas_banco(p_user uuid, p_de date, p_ate date)
returns table (id uuid, dia date, ts timestamptz, valor numeric, categoria text, esfera text, nome text, pluggy_tx_id text)
language sql stable security definer set search_path to 'public' as $$
  select e.id, e.data, case when e.hora is null or e.hora = '00:00:00' then null
                            else (e.data + e.hora) at time zone 'America/Sao_Paulo' end,
         abs(e.valor), e.categoria, e.esfera, coalesce(e.apelido, e.comerciante, left(e.descricao, 40)), e.pluggy_tx_id
    from public.extrato_lancamentos e
   where e.user_id = p_user and e.tipo = 'saida' and e.data between p_de and p_ate
     and e.data >= coalesce(public.banco_ligou_em(p_user), 'infinity'::date)
     and coalesce(e.movimento, 'normal') <> 'entre_contas' and coalesce(e.categoria, '') <> 'transferencia_propria'
     and not coalesce(e.fora_analise, false)
     and coalesce(e.banco, '') not in (
       select bc.institution_name from public.bank_connections bc
        where bc.user_id = p_user and coalesce(bc.status, '') <> 'deleted' and bc.institution_name is not null
        group by bc.institution_name having bool_and(coalesce(bc.papel, '') = 'pessoal'))
     and not exists (
       select 1 from public.extrato_lancamentos x
        where x.user_id = e.user_id and x.tipo = 'entrada' and x.categoria = 'estorno'
          and coalesce(x.banco, '') = coalesce(e.banco, '') and abs(x.valor) = abs(e.valor) and x.data between e.data and e.data + 7)
$$;

-- 3. the reconciliation of operating expenses ----------------------------------------------------
create or replace function public.despesas_conciliadas_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  m_ref text[] := '{}'; m_dia date[] := '{}'; m_grupo text[] := '{}'; m_valor numeric[] := '{}'; m_ts timestamptz[] := '{}';
  m_fonte text[] := '{}'; m_nome text[] := '{}'; m_conta numeric[] := '{}'; m_conflito boolean[] := '{}';
  b_id uuid[] := '{}'; b_dia date[] := '{}'; b_grupo text[] := '{}'; b_valor numeric[] := '{}'; b_ts timestamptz[] := '{}'; b_nome text[] := '{}';
  b_nat text[] := '{}'; b_parq text[] := '{}'; b_mref text[] := '{}'; b_evid text[] := '{}';
  b_par int[] := '{}'; b_forte boolean[] := '{}'; b_cand int[] := '{}'; b_status text[] := '{}';
  r record; i int; j int; melhor int; ncand int; dist numeric; melhor_dist numeric; soma numeric;
  v_itens jsonb := '[]'; v_pend jsonb := '[]'; v_tot jsonb; nm int; nb int;
begin
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 400 then raise exception 'periodo_invalido'; end if;

  -- typed side, rows with a time first (in time order), then the ones without
  for r in
    with dm as (
      select 'dm:' || d.id as ref, d.dia, d.grupo, d.valor,
             case when (d.criado_em at time zone 'America/Sao_Paulo')::date between d.dia and d.dia + 1 then d.criado_em end as ts,
             'fechamento' as fonte, case d.grupo when 'transporte' then 'Transporte' else 'Alimentação' end as nome
        from public.despesa_manuais d where d.user_id = p_user and d.dia between p_de and p_ate),
    resto as (
      select 'ds:' || ds.date || ':' || g.grupo as ref, ds.date as dia, g.grupo,
             round(g.total - coalesce((select sum(d.valor) from public.despesa_manuais d
                                        where d.user_id = p_user and d.dia = ds.date and d.grupo = g.grupo), 0), 2) as valor,
             null::timestamptz as ts, 'fechamento' as fonte, case g.grupo when 'transporte' then 'Transporte' else 'Alimentação' end as nome
        from public.daily_sales ds
        cross join lateral (values ('transporte', coalesce(ds.transport_cost, 0)), ('alimentacao', coalesce(ds.food_cost, 0))) g(grupo, total)
       where ds.user_id = p_user and ds.date between p_de and p_ate),
    pe as (
      select 'pe:' || p.id as ref, p.date as dia, public.despesa_grupo_manual(p.category) as grupo, p.amount as valor,
             case when (p.created_at at time zone 'America/Sao_Paulo')::date between p.date and p.date + 1 then p.created_at end as ts,
             'gasto' as fonte, coalesce(nullif(p.name, ''), p.category) as nome
        from public.personal_expenses p
       where p.user_id = p_user and p.date between p_de and p_ate and coalesce(p.amount, 0) > 0
         and public.despesa_grupo_manual(p.category) is not null)
    select * from (select * from dm union all select * from resto where valor > 0.004 union all select * from pe) x
     order by (ts is null), ts, dia, ref
  loop
    m_ref := array_append(m_ref, r.ref); m_dia := array_append(m_dia, r.dia); m_grupo := array_append(m_grupo, r.grupo);
    m_valor := array_append(m_valor, r.valor); m_ts := array_append(m_ts, r.ts); m_fonte := array_append(m_fonte, r.fonte);
    m_nome := array_append(m_nome, r.nome::text); m_conta := array_append(m_conta, r.valor); m_conflito := array_append(m_conflito, false);
  end loop;

  -- bank side (one day more, for a card that posts the next day). The DEFCON hours are evidence of
  -- work, never a condition (Rick, 29/11): outside them the entry waits for the seller, it is never
  -- made personal by itself.
  for r in
    select s.*, public.despesa_grupo_banco(s.categoria) as grupo, d.natureza, d.par, d.manual_ref,
           exists (select 1 from public.challenge_sessions cs where cs.user_id = p_user and cs.date = s.dia and cs.started_at is not null) as dia_de_rua,
           exists (select 1 from public.challenge_sessions cs
                    where cs.user_id = p_user and cs.date between s.dia - 1 and s.dia and cs.started_at is not null and s.ts is not null
                      and s.ts between cs.started_at - interval '2 hours' and coalesce(cs.ended_at, now()) + interval '2 hours') as na_hora
      from public.despesa_saidas_banco(p_user, p_de, p_ate + 1) s
      left join public.despesa_decisoes d on d.user_id = p_user and d.banco_id = s.id
     where public.despesa_grupo_banco(s.categoria) is not null
     order by s.ts nulls last, s.dia, s.id
  loop
    b_id := array_append(b_id, r.id); b_dia := array_append(b_dia, r.dia); b_grupo := array_append(b_grupo, r.grupo);
    b_valor := array_append(b_valor, r.valor); b_ts := array_append(b_ts, r.ts); b_nome := array_append(b_nome, r.nome);
    b_nat := array_append(b_nat, r.natureza); b_parq := array_append(b_parq, r.par); b_mref := array_append(b_mref, r.manual_ref);
    b_evid := array_append(b_evid, (case when r.esfera = 'corre' then 'corre'
                                          when r.na_hora or (r.ts is null and r.dia_de_rua) then 'horario' end)::text);
    b_par := array_append(b_par, 0); b_forte := array_append(b_forte, false); b_cand := array_append(b_cand, 0); b_status := array_append(b_status, ''::text);
  end loop;
  nm := coalesce(array_length(m_ref, 1), 0); nb := coalesce(array_length(b_id, 1), 0);

  -- a) "it is the same": the seller's word (several bank entries may belong to one typed day total)
  for j in 1 .. nb loop
    if b_parq[j] = 'mesma' then
      i := array_position(m_ref, b_mref[j]);
      if i is not null then b_par[j] := i; b_forte[j] := true; end if;
    end if;
  end loop;

  -- b) typed with a time: the nearest bank entry of the same group and value, at most 3 h apart.
  --    It is the same expense for sure only if the typed name matches the merchant and there is
  --    no other candidate; otherwise it is a possible duplicate the seller confirms.
  for i in 1 .. nm loop
    continue when m_ts[i] is null or i = any (b_par);
    melhor := null; melhor_dist := null; ncand := 0;
    for j in 1 .. nb loop
      continue when b_par[j] <> 0 or b_parq[j] is not null or b_nat[j] is not distinct from 'pessoal' or b_grupo[j] <> m_grupo[i]
                 or abs(b_valor[j] - m_valor[i]) > 0.01 or b_dia[j] not between m_dia[i] and m_dia[i] + 1;
      dist := case when b_ts[j] is null then 86400 else abs(extract(epoch from b_ts[j] - m_ts[i])) end;
      continue when b_ts[j] is not null and dist > 3 * 3600;
      ncand := ncand + 1;
      if melhor is null or dist < melhor_dist then melhor := j; melhor_dist := dist; end if;
    end loop;
    if melhor is not null then
      b_par[melhor] := i; b_forte[melhor] := ncand = 1 and public.despesa_nomes_batem(m_nome[i], b_nome[melhor]);
    end if;
  end loop;

  -- c) typed without a time: one bank entry of the same value that day (or the next), or, for a
  --    day total, all that day's work entries of the group when they add up to it (always to confirm)
  for i in 1 .. nm loop
    continue when i = any (b_par);
    melhor := null; ncand := 0;
    for j in 1 .. nb loop
      continue when b_par[j] <> 0 or b_parq[j] is not null or b_nat[j] is not distinct from 'pessoal' or b_grupo[j] <> m_grupo[i]
                 or abs(b_valor[j] - m_valor[i]) > 0.01 or b_dia[j] not between m_dia[i] and m_dia[i] + 1;
      if m_ts[i] is not null and b_ts[j] is not null then continue; end if;  -- both timed and > 3 h apart: two expenses
      ncand := ncand + 1;
      if melhor is null or (b_dia[j] = m_dia[i] and b_dia[melhor] <> m_dia[i]) then melhor := j; end if;
    end loop;
    if melhor is not null then
      b_par[melhor] := i; b_forte[melhor] := ncand = 1 and public.despesa_nomes_batem(m_nome[i], b_nome[melhor]); continue;
    end if;
    continue when m_ts[i] is not null or m_fonte[i] <> 'fechamento';
    select coalesce(sum(b_valor[x]), 0) into soma from generate_series(1, nb) x
     where b_par[x] = 0 and b_parq[x] is null and b_grupo[x] = m_grupo[i] and b_dia[x] = m_dia[i]
       and (b_nat[x] = 'trabalho' or (b_nat[x] is null and b_evid[x] is not null));
    continue when soma <= 0;
    for j in 1 .. nb loop
      if b_par[j] = 0 and b_parq[j] is null and b_grupo[j] = m_grupo[i] and b_dia[j] = m_dia[i]
         and (b_nat[j] = 'trabalho' or (b_nat[j] is null and b_evid[j] is not null)) then
        if abs(soma - m_valor[i]) <= 0.01 then b_par[j] := i; else b_cand[j] := i; end if;
      end if;
    end loop;
    if abs(soma - m_valor[i]) > 0.01 then
      -- cannot tell which typed amount is which bank entry: the larger side counts until the seller answers
      m_conta[i] := round(m_valor[i] - least(m_valor[i], soma), 2); m_conflito[i] := true;
    end if;
  end loop;

  -- d) a typed entry and the bank entries tied to it count once, by the larger side
  for i in 1 .. nm loop
    select coalesce(sum(b_valor[x]), 0) into soma from generate_series(1, nb) x where b_par[x] = i;
    if soma > 0 then m_conta[i] := greatest(m_valor[i], soma); end if;
  end loop;

  -- e) what each bank entry ends up being
  for j in 1 .. nb loop
    b_status[j] := case
      when b_par[j] <> 0 then case when b_forte[j] then 'juntado' else 'possivel' end
      when b_dia[j] > p_ate then 'fora'
      when b_nat[j] = 'pessoal' then 'pessoal'
      when b_cand[j] <> 0 then 'conferir'
      when b_nat[j] = 'trabalho' or b_evid[j] is not null then 'contado'
      else 'a_confirmar' end;
  end loop;

  for i in 1 .. nm loop
    v_itens := v_itens || jsonb_build_object(
      'origem', case when i = any (b_par) then 'manual_banco' else 'manual' end,
      'status', case when m_conflito[i] or exists (select 1 from generate_series(1, nb) x where b_par[x] = i and not b_forte[x]) then 'conferir' else 'contado' end,
      'grupo', m_grupo[i], 'dia', m_dia[i], 'valor', m_valor[i], 'contado', m_conta[i], 'nome', m_nome[i], 'manual_ref', m_ref[i], 'quando', m_ts[i],
      'banco_ids', (select coalesce(jsonb_agg(b_id[x]), '[]'::jsonb) from generate_series(1, nb) x where b_par[x] = i));
  end loop;
  for j in 1 .. nb loop
    continue when b_status[j] = 'fora';
    if b_status[j] in ('juntado', 'possivel', 'conferir', 'a_confirmar') and b_status[j] <> 'juntado' then
      i := case when b_par[j] <> 0 then b_par[j] when b_cand[j] <> 0 then b_cand[j] end;
      v_pend := v_pend || jsonb_build_object(
        'tipo', case when i is null then 'natureza' else 'duplicidade' end, 'grupo', b_grupo[j],
        'banco_id', b_id[j], 'nome', b_nome[j], 'valor', b_valor[j], 'dia', b_dia[j], 'quando', b_ts[j],
        'manual', case when i is not null then jsonb_build_object('ref', m_ref[i], 'nome', m_nome[i], 'valor', m_valor[i], 'dia', m_dia[i], 'quando', m_ts[i]) end);
    end if;
    continue when b_status[j] in ('juntado', 'possivel');
    v_itens := v_itens || jsonb_build_object('origem', 'banco', 'status', b_status[j], 'grupo', b_grupo[j], 'dia', b_dia[j],
      'valor', b_valor[j], 'contado', case when b_status[j] in ('contado', 'conferir') then b_valor[j] else 0 end,
      'nome', b_nome[j], 'banco_id', b_id[j], 'quando', b_ts[j],
      'motivo', case when b_nat[j] = 'trabalho' then 'você marcou como trabalho' when b_nat[j] = 'pessoal' then 'você marcou como pessoal'
                     when b_evid[j] = 'corre' then 'categoria do corre' when b_evid[j] = 'horario' then 'no horário do DEFCON'
                     else 'esperando você dizer se foi trabalho' end);
  end loop;

  select jsonb_build_object(
    'transporte', coalesce(round(sum((x ->> 'contado')::numeric) filter (where x ->> 'grupo' = 'transporte'), 2), 0),
    'alimentacao', coalesce(round(sum((x ->> 'contado')::numeric) filter (where x ->> 'grupo' = 'alimentacao'), 2), 0),
    'outros', coalesce(round(sum((x ->> 'contado')::numeric) filter (where x ->> 'grupo' = 'outros'), 2), 0),
    'total', coalesce(round(sum((x ->> 'contado')::numeric), 2), 0),
    'manual', coalesce(round(sum((x ->> 'contado')::numeric) filter (where x ->> 'origem' <> 'banco'), 2), 0),
    'banco', coalesce(round(sum((x ->> 'contado')::numeric) filter (where x ->> 'origem' = 'banco'), 2), 0),
    'juntados', count(*) filter (where x ->> 'origem' = 'manual_banco'),
    'pessoal', coalesce(round(sum((x ->> 'valor')::numeric) filter (where x ->> 'status' = 'pessoal'), 2), 0))
    into v_tot from jsonb_array_elements(v_itens) x;
  return v_tot || jsonb_build_object(
    'pendentes', jsonb_array_length(v_pend),
    'a_confirmar', coalesce((select round(sum((p ->> 'valor')::numeric), 2) from jsonb_array_elements(v_pend) p where p ->> 'tipo' = 'natureza'), 0),
    'pendencias', v_pend, 'itens', v_itens);
end $$;

-- 4. purchases of merchandise: one cash out per purchase, whatever the number of sources. A bank
--    outflow classified as merchandise is professional cash out even with nothing registered in the
--    Mercado (it never touches the stock, whose items are unknown, and never the profit).
create or replace function public.compras_conciliadas_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare
  c_ref text[] := '{}'; c_dia date[] := '{}'; c_valor numeric[] := '{}'; c_ts timestamptz[] := '{}'; c_tx text[] := '{}'; c_nome text[] := '{}';
  b_id uuid[] := '{}'; b_dia date[] := '{}'; b_valor numeric[] := '{}'; b_ts timestamptz[] := '{}'; b_tx text[] := '{}'; b_nome text[] := '{}';
  b_prof boolean[] := '{}'; b_parq text[] := '{}'; b_mref text[] := '{}'; b_par int[] := '{}'; b_forte boolean[] := '{}';
  r record; i int; j int; melhor int; dist numeric; melhor_dist numeric; nc int; nb int; v_reg numeric := 0; v_banco numeric := 0;
  v_junt int := 0; v_pend jsonb := '[]';
begin
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 400 then raise exception 'periodo_invalido'; end if;
  for r in
    select * from (
      select 'mc:' || m.id as ref, (m.criada_em at time zone 'America/Sao_Paulo')::date as dia, m.total as valor, m.criada_em as ts,
             m.banco_transacao_id as tx, 'Compra no Mercado' as nome
        from public.mercado_compras m
       where m.user_id = p_user and (m.criada_em at time zone 'America/Sao_Paulo')::date between p_de and p_ate and coalesce(m.total, 0) > 0
      union all
      select 'cm:' || c.id, c.data, c.total_pago,
             case when (c.created_at at time zone 'America/Sao_Paulo')::date = c.data then c.created_at end, null, coalesce(nullif(c.fornecedor, ''), 'Compra de mercadoria')
        from public.compras_mercadoria c
       where c.user_id = p_user and c.data between p_de and p_ate and c.mercado_compra_id is null and coalesce(c.total_pago, 0) > 0
      union all
      select 'pe:' || p.id, p.date, p.amount,
             case when (p.created_at at time zone 'America/Sao_Paulo')::date between p.date and p.date + 1 then p.created_at end, null,
             coalesce(nullif(p.name, ''), 'Mercadoria')
        from public.personal_expenses p
       where p.user_id = p_user and p.date between p_de and p_ate and coalesce(p.amount, 0) > 0 and public.despesa_grupo_manual(p.category) is null) x
     order by (ts is null), ts, dia, ref
  loop
    c_ref := array_append(c_ref, r.ref); c_dia := array_append(c_dia, r.dia); c_valor := array_append(c_valor, r.valor);
    c_ts := array_append(c_ts, r.ts); c_tx := array_append(c_tx, r.tx); c_nome := array_append(c_nome, r.nome::text);
  end loop;
  for r in
    select s.*, d.natureza, d.par, d.manual_ref from public.despesa_saidas_banco(p_user, p_de, p_ate + 1) s
      left join public.despesa_decisoes d on d.user_id = p_user and d.banco_id = s.id
     where (s.esfera = 'corre' and s.categoria in ('mercadoria', 'insumos')) or s.categoria in ('mercado', 'compras_debito')
     order by s.ts nulls last, s.dia, s.id
  loop
    continue when r.natureza is not distinct from 'pessoal';
    b_id := array_append(b_id, r.id); b_dia := array_append(b_dia, r.dia); b_valor := array_append(b_valor, r.valor);
    b_ts := array_append(b_ts, r.ts); b_tx := array_append(b_tx, r.pluggy_tx_id); b_nome := array_append(b_nome, r.nome);
    b_prof := array_append(b_prof, (r.esfera = 'corre' and r.categoria in ('mercadoria', 'insumos')) or r.natureza = 'trabalho');
    b_parq := array_append(b_parq, r.par); b_mref := array_append(b_mref, r.manual_ref);
    b_par := array_append(b_par, 0); b_forte := array_append(b_forte, false);
  end loop;
  nc := coalesce(array_length(c_ref, 1), 0); nb := coalesce(array_length(b_id, 1), 0);

  for j in 1 .. nb loop  -- the seller's word: "Mesmo gasto", or "É essa" in the Mercado
    i := case when b_parq[j] = 'mesma' then array_position(c_ref, b_mref[j]) end;
    if i is null and b_parq[j] is null then i := array_position(c_tx, b_tx[j]); end if;
    if i is not null and not (i = any (b_par)) then b_par[j] := i; b_forte[j] := true; end if;
  end loop;
  for i in 1 .. nc loop  -- same value, same or next day, 3 h when both have a time: a possible duplicate
    continue when i = any (b_par);
    melhor := null; melhor_dist := null;
    for j in 1 .. nb loop
      continue when b_par[j] <> 0 or b_parq[j] is not null or abs(b_valor[j] - c_valor[i]) > 0.01 or b_dia[j] not between c_dia[i] and c_dia[i] + 1;
      dist := case when b_ts[j] is null or c_ts[i] is null then 86400 else abs(extract(epoch from b_ts[j] - c_ts[i])) end;
      continue when b_ts[j] is not null and c_ts[i] is not null and dist > 3 * 3600;
      if melhor is null or dist < melhor_dist then melhor := j; melhor_dist := dist; end if;
    end loop;
    if melhor is not null then b_par[melhor] := i; end if;
  end loop;

  select coalesce(sum(c_valor[x]), 0) into v_reg from generate_series(1, nc) x;
  select coalesce(sum(b_valor[x]), 0) into v_banco from generate_series(1, nb) x where b_par[x] = 0 and b_prof[x] and b_dia[x] <= p_ate;
  select count(*) into v_junt from generate_series(1, nb) x where b_par[x] <> 0 and b_forte[x];
  for j in 1 .. nb loop
    continue when b_par[j] = 0 or b_forte[j];
    i := b_par[j];
    v_pend := v_pend || jsonb_build_object('tipo', 'duplicidade', 'grupo', 'compra', 'banco_id', b_id[j], 'nome', b_nome[j], 'valor', b_valor[j],
      'dia', b_dia[j], 'quando', b_ts[j],
      'manual', jsonb_build_object('ref', c_ref[i], 'nome', c_nome[i], 'valor', c_valor[i], 'dia', c_dia[i], 'quando', c_ts[i]));
  end loop;
  return jsonb_build_object('total', round(v_reg + v_banco, 2), 'registradas', round(v_reg, 2), 'banco_sem_registro', round(v_banco, 2),
                            'juntadas', v_junt, 'pendentes', jsonb_array_length(v_pend), 'pendencias', v_pend);
end $$;

-- 5. the app: read, decide, undo -----------------------------------------------------------------
create or replace function public.despesas_conciliadas(p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare d jsonb; c jsonb;
begin
  if auth.uid() is null or not exists (select 1 from public.financeiro_core_contas x where x.user_id = auth.uid()) then return null; end if;
  d := public.despesas_conciliadas_de(auth.uid(), p_de, p_ate);
  c := public.compras_conciliadas_de(auth.uid(), p_de, p_ate);
  return (d - 'itens') || jsonb_build_object('pendencias', (d -> 'pendencias') || (c -> 'pendencias'));
end $$;

create or replace function public.despesa_decidir(p_banco uuid, p_decisao text, p_manual text default null) returns void
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid();
begin
  if u is null or not exists (select 1 from public.financeiro_core_contas c where c.user_id = u) then raise exception 'nao_liberado' using errcode = '42501'; end if;
  if p_decisao not in ('trabalho', 'pessoal', 'diferentes', 'mesma') then raise exception 'decisao_invalida'; end if;
  if not exists (select 1 from public.extrato_lancamentos e where e.id = p_banco and e.user_id = u and e.tipo = 'saida') then
    raise exception 'lancamento_nao_encontrado' using errcode = '42501'; end if;
  if p_decisao = 'mesma' and not (
       (p_manual like 'dm:%' and exists (select 1 from public.despesa_manuais d where d.user_id = u and 'dm:' || d.id = p_manual))
    or (p_manual like 'pe:%' and exists (select 1 from public.personal_expenses p where p.user_id = u and 'pe:' || p.id = p_manual))
    or (p_manual like 'mc:%' and exists (select 1 from public.mercado_compras m where m.user_id = u and 'mc:' || m.id = p_manual))
    or (p_manual like 'cm:%' and exists (select 1 from public.compras_mercadoria c where c.user_id = u and 'cm:' || c.id = p_manual))
    or (p_manual ~ '^ds:\d{4}-\d{2}-\d{2}:(transporte|alimentacao)$'
        and exists (select 1 from public.daily_sales s where s.user_id = u and s.date = substr(p_manual, 4, 10)::date))) then
    raise exception 'gasto_digitado_nao_encontrado' using errcode = '42501';
  end if;
  insert into public.despesa_decisoes as d (user_id, banco_id, natureza, par, manual_ref)
  values (u, p_banco,
          case when p_decisao in ('trabalho', 'pessoal') then p_decisao end,
          case when p_decisao in ('mesma', 'diferentes') then p_decisao end,
          case when p_decisao = 'mesma' then p_manual end)
  on conflict (user_id, banco_id) do update set
    -- personal is never the same as a business expense; "the same" makes it business
    natureza = case when p_decisao in ('trabalho', 'pessoal') then p_decisao when p_decisao = 'mesma' then null else d.natureza end,
    par = case when p_decisao in ('mesma', 'diferentes') then p_decisao when p_decisao = 'pessoal' then null else d.par end,
    manual_ref = case when p_decisao = 'mesma' then p_manual when p_decisao in ('diferentes', 'pessoal') then null else d.manual_ref end,
    atualizado_em = now();
end $$;

-- undo one part (natureza or par) or the whole answer
create or replace function public.despesa_desfazer(p_banco uuid, p_parte text default null) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid();
begin
  if p_parte = 'natureza' then
    update public.despesa_decisoes set natureza = null, atualizado_em = now() where user_id = u and banco_id = p_banco and par is not null;
    if found then return true; end if;
  elsif p_parte = 'par' then
    update public.despesa_decisoes set par = null, manual_ref = null, atualizado_em = now() where user_id = u and banco_id = p_banco and natureza is not null;
    if found then return true; end if;
  end if;
  delete from public.despesa_decisoes where user_id = u and banco_id = p_banco;
  return found;
end $$;

revoke all on function public.despesa_manual_ajustar(uuid, date, text, numeric, numeric), public.despesa_manuais_do_dia(),
  public.despesa_saidas_banco(uuid, date, date), public.despesas_conciliadas_de(uuid, date, date),
  public.compras_conciliadas_de(uuid, date, date) from public, anon, authenticated;
revoke all on function public.despesas_conciliadas(date, date), public.despesa_decidir(uuid, text, text), public.despesa_desfazer(uuid, text) from public, anon;
grant execute on function public.despesas_conciliadas(date, date), public.despesa_decidir(uuid, text, text), public.despesa_desfazer(uuid, text) to authenticated;

-- 6. the Financial Core reads the reconciled expenses (same function as E4, the rest unchanged) ------
create or replace function public.financeiro_periodo_de(p_user uuid, p_de date, p_ate date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_ini date := p_de; v_fim date := p_ate;
        v jsonb; r record; a record; d record; o record; e record; b record; dv record; v_status text;
        v_lucro numeric; v_margem numeric; v_margem_coberta numeric; cj jsonb; cc jsonb;
begin
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 400 then raise exception 'periodo_invalido'; end if;
  -- sales of the period, by the DEFCON day (session date, else the Brasília date of the sale)
  with vs as (
    select s.id, s.amount, s.method, s.product_id,
           coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                    (s.created_at at time zone 'America/Sao_Paulo')::date) as dia
      from public.defcon_sales s
     where s.user_id = p_user and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
       and s.created_at >= (v_ini - 1)::timestamp at time zone 'America/Sao_Paulo'
       and s.created_at <  (v_fim + 2)::timestamp at time zone 'America/Sao_Paulo'),
  vm as (select * from vs where dia between v_ini and v_fim),
  custo as (select l.defcon_sale_id, sum(l.unit_cost * l.quantity) as cmv
              from public.product_sales_log l where l.defcon_sale_id in (select id from vm) and coalesce(l.unit_cost, 0) > 0
             group by 1)
  select count(*)::int as vendas,
         coalesce(round(sum(vm.amount), 2), 0) as fat_vendas,
         coalesce(round(sum(c.cmv), 2), 0) as cmv,
         coalesce(round(sum(vm.amount) filter (where c.cmv is not null), 2), 0) as fat_com_custo,
         coalesce(round(sum(vm.amount) filter (where c.cmv is null and vm.product_id is null), 2), 0) as fat_sem_produto,
         coalesce(round(sum(vm.amount) filter (where c.cmv is null and vm.product_id is not null), 2), 0) as fat_produto_sem_custo,
         count(distinct vm.dia)::int as dias_com_venda,
         coalesce(round(sum(vm.amount) filter (where vm.method = 'pix'), 2), 0) as pix,
         coalesce(round(sum(vm.amount) filter (where vm.method = 'dinheiro'), 2), 0) as dinheiro,
         coalesce(round(sum(vm.amount) filter (where vm.method = 'cartao'), 2), 0) as cartao
    into r from vm left join custo c on c.defcon_sale_id = vm.id;

  select coalesce(round(sum(j.dinheiro + j.cartao + j.pix + j.calote + j.extra), 2), 0) as ajustes
    into a from public.defcon_ajustes j join public.challenge_sessions cs on cs.id = j.session_id
   where j.user_id = p_user and cs.date between v_ini and v_fim;

  select coalesce(round(sum(coalesce(ds.transport_cost, 0) + coalesce(ds.food_cost, 0)), 2), 0) as transp_comida,
         coalesce(round(sum(coalesce(ds.transport_cost, 0)), 2), 0) as transporte,
         coalesce(round(sum(coalesce(ds.food_cost, 0)), 2), 0) as alimentacao,
         coalesce(round(sum(coalesce(ds.total_debt, 0)), 2), 0) as a_receber,
         coalesce(round(sum(coalesce(ds.tip_sales, 0)), 2), 0) as gorjetas
    into d from public.daily_sales ds where ds.user_id = p_user and ds.date between v_ini and v_fim;

  -- E5: typed and bank expenses reconciled (each expense once); purchases deduplicated
  cj := public.despesas_conciliadas_de(p_user, v_ini, v_fim);
  cc := public.compras_conciliadas_de(p_user, v_ini, v_fim);

  select coalesce(round(sum(greatest(coalesce(p.stock_quantity, 0), 0) * coalesce(nullif(p.custo_estoque, 0), p.cost, 0))
                  filter (where coalesce(p.controla_estoque, true) and coalesce(p.is_active, true)), 2), 0)
         + coalesce((select round(sum(greatest(coalesce(i.stock_quantity, 0), 0) * coalesce(i.cost_per_unit, 0)), 2)
                       from public.ingredients i where i.user_id = p_user), 0) as estoque,
         coalesce(round(sum(greatest(coalesce(p.stock_quantity, 0), 0) * coalesce(nullif(p.custo_estoque, 0), p.cost, 0))
                  filter (where coalesce(p.controla_estoque, true) and coalesce(p.is_active, true)
                          and (p.custo_estoque is null or p.custo_estoque_origem in ('inicial_estimado', 'producao_estimada'))), 2), 0) as estoque_estimado,
         count(*) filter (where coalesce(p.is_active, true)) as produtos,
         count(*) filter (where coalesce(p.is_active, true) and coalesce(p.cost, 0) > 0) as produtos_com_custo
    into e from public.products p where p.user_id = p_user;

  -- saved days vs DEFCON sales, shown, never corrected
  with fd as (
    select coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                    (s.created_at at time zone 'America/Sao_Paulo')::date) as dia, sum(s.amount) as v
      from public.defcon_sales s
     where s.user_id = p_user and not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta'
       and s.created_at >= (v_ini - 1)::timestamp at time zone 'America/Sao_Paulo'
       and s.created_at <  (v_fim + 2)::timestamp at time zone 'America/Sao_Paulo'
     group by 1),
  sd as (select ds.date as dia, greatest(coalesce(ds.total_profit, 0), coalesce(ds.cash_sales, 0) + coalesce(ds.pix_sales, 0) + coalesce(ds.card_sales, 0)) as v
           from public.daily_sales ds where ds.user_id = p_user and ds.date between v_ini and v_fim),
  j as (select coalesce(fd.dia, sd.dia) as dia, coalesce(fd.v, 0) as defcon, coalesce(sd.v, 0) as salvo
          from (select * from fd where dia between v_ini and v_fim) fd full join sd on sd.dia = fd.dia)
  select count(*) filter (where abs(defcon - salvo) >= 1)::int as dias,
         coalesce(round(sum(salvo), 2), 0) as total_salvo,
         coalesce(jsonb_agg(jsonb_build_object('dia', dia, 'defcon', round(defcon, 2), 'salvo', round(salvo, 2)) order by dia)
                  filter (where abs(defcon - salvo) >= 1), '[]'::jsonb) as lista
    into dv from j;

  v_lucro := round(r.fat_vendas + a.ajustes - r.cmv - (cj ->> 'total')::numeric, 2);
  v_status := case
    when r.fat_vendas + a.ajustes <= 0 then 'sem_vendas'
    when r.cmv = 0 then 'sem_custos'
    when r.fat_sem_produto + r.fat_produto_sem_custo > 0 then 'incompleto'
    else 'completo' end;
  v_margem := case when v_status = 'completo' and (cj ->> 'pendentes')::int = 0 then round(100 * v_lucro / (r.fat_vendas + a.ajustes), 1) end;
  v_margem_coberta := case when r.fat_com_custo > 0 then round(100 * (r.fat_com_custo - r.cmv) / r.fat_com_custo, 1) end;

  return jsonb_build_object(
    'de', v_ini, 'ate', v_fim, 'status', v_status,
    'faturamento', round(r.fat_vendas + a.ajustes, 2), 'vendas', r.vendas, 'ajustes', a.ajustes,
    'por_metodo', jsonb_build_object('pix', r.pix, 'dinheiro', r.dinheiro, 'cartao', r.cartao),
    'gorjetas', d.gorjetas,
    'a_receber', d.a_receber,
    'cmv', r.cmv,
    'faturamento_com_custo', r.fat_com_custo,
    'faturamento_sem_custo', round(r.fat_sem_produto + r.fat_produto_sem_custo, 2),
    'sem_custo', jsonb_build_object('sem_produto', r.fat_sem_produto, 'produto_sem_custo', r.fat_produto_sem_custo),
    'despesas_operacionais', (cj ->> 'total')::numeric,
    'despesas', jsonb_build_object('transporte', (cj ->> 'transporte')::numeric, 'alimentacao', (cj ->> 'alimentacao')::numeric,
                                   'outros', (cj ->> 'outros')::numeric),
    'despesas_origem', jsonb_build_object('manual', (cj ->> 'manual')::numeric, 'banco', (cj ->> 'banco')::numeric, 'juntados', (cj ->> 'juntados')::int),
    'despesas_pendentes', jsonb_build_object('n', (cj ->> 'pendentes')::int, 'a_confirmar', (cj ->> 'a_confirmar')::numeric),
    'despesas_banco_nao_somadas', (cj ->> 'a_confirmar')::numeric,
    'lucro_bruto', round(r.fat_vendas + a.ajustes - r.cmv, 2),
    'lucro_operacional', v_lucro,
    'margem', v_margem,
    'margem_vendas_com_custo', v_margem_coberta,
    'dias_com_venda', r.dias_com_venda,
    'estoque', e.estoque,
    -- E4: the part of the stock valued without proof (start value or production without consumption)
    'estoque_estimado', e.estoque_estimado,
    'produtos', jsonb_build_object('ativos', e.produtos, 'com_custo', e.produtos_com_custo),
    'compras', jsonb_build_object('banco', (cc ->> 'banco_sem_registro')::numeric, 'manuais', (cc ->> 'registradas')::numeric,
      'registradas', (cc ->> 'registradas')::numeric, 'total', (cc ->> 'total')::numeric, 'juntadas', (cc ->> 'juntadas')::int),
    'divergencia', jsonb_build_object('dias', dv.dias, 'total_dias_salvos', dv.total_salvo, 'lista', dv.lista));
end $$;
