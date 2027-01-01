-- Cofre do Mês Blindado (Rick, 31/12/2026: "atrelar o que tem nesse valor a uma conta real"; 01/01/2027: "Pode programar").
-- The person picks ONE bank account (or the savings pots of a bank) where the money set aside really is, and the
-- app never shows more "guardado" than that balance.
-- planned_bills.saved_amount and financial_goals.current_amount stay exactly as the person marked them: nothing here
-- writes to them. The adjusted value is worked out by the app at reading time (src/features/cofre/lib/cofre.ts).
-- No new call to the bank: reads the balances the robot already stores (bank_saldos, bank_investimentos).
-- Without a row here, everything works as before.
-- Rollback: supabase/rollback/rollback_20270101120000_cofre_mes_blindado.sql

create table if not exists public.financas_cofre (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- 'conta' = the accounts of the connection · 'caixinha' = its savings pots · 'nenhum' = "Não tenho conta separada"
  tipo text not null check (tipo in ('conta', 'caixinha', 'nenhum')),
  conexao_id uuid references public.bank_connections(id) on delete set null,
  escolhido_em timestamptz not null default now(),
  -- what the person already saw: the notice opens again only when more money is missing than this
  falta_vista numeric not null default 0 check (falta_vista >= 0),
  saldo_visto numeric,
  atualizado_em timestamptz not null default now()
);

-- each "Guardei": the bank takes hours to show it, so the app waits before cutting. valor < 0 undoes.
create table if not exists public.financas_cofre_marcas (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.financas_cofre(user_id) on delete cascade,
  valor numeric not null check (valor <> 0 and abs(valor) <= 10000000),
  motivo text not null check (motivo in ('guardou', 'pagou')),
  saldo_antes numeric,
  automatica boolean not null default false,  -- written by the trigger (see below)
  criado_em timestamptz not null default now()
);
create index if not exists financas_cofre_marcas_idx on public.financas_cofre_marcas (user_id, criado_em desc);

do $$ declare t text; begin
  foreach t in array array['financas_cofre', 'financas_cofre_marcas'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Balance and read time of a vault. UNKNOWN IS NULL, never zero: one account without a balance makes the sum unknown.
-- 'caixinha' adds up every pot of the bank: each deposit arrives as a separate CDB, so a single id would not hold.
-- Pots marked as "Sua reserva" are left out. lido_em is the older of "balance stored" and "bank read to the end".
create or replace function public.financas_cofre_saldo(p_tipo text, p_conexao uuid)
returns table(saldo numeric, lido_em timestamptz) language sql stable security definer set search_path to 'public' as $$
  select case when count(*) = 0 or bool_or(x.saldo is null) then null else round(sum(x.saldo), 2) end,
         least(min(x.em), (select c.leitura_ok_em from public.bank_connections c where c.id = p_conexao))
    from (select s.saldo, s.atualizado_em em from public.bank_saldos s where p_tipo = 'conta' and s.bank_connection_id = p_conexao
          union all
          select i.saldo, i.atualizado_em from public.bank_investimentos i
           where p_tipo = 'caixinha' and i.bank_connection_id = p_conexao and not coalesce(i.reserva, false)) x $$;
revoke all on function public.financas_cofre_saldo(text, uuid) from public, anon, authenticated;

-- The vault of who is logged in; null = never chose. ativo = false when the bank was disconnected from the app.
create or replace function public.financas_cofre() returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'tipo', f.tipo, 'conexao', f.conexao_id, 'banco', c.institution_name, 'status', c.status,
    'ativo', f.tipo <> 'nenhum' and c.id is not null,
    'recebe_venda', f.tipo = 'conta' and c.id is not null and (c.papel = 'trabalho' or (c.papel is null and
      (select count(*) from public.bank_connections o where o.user_id = f.user_id and coalesce(o.status, '') <> 'deleted') = 1)),
    'saldo', s.saldo, 'lido_em', s.lido_em, 'falta_vista', f.falta_vista, 'saldo_visto', f.saldo_visto,
    'marcas', coalesce((select jsonb_agg(jsonb_build_object('valor', m.valor, 'motivo', m.motivo, 'saldo_antes', m.saldo_antes, 'em', m.criado_em) order by m.criado_em, m.id)
        from public.financas_cofre_marcas m where m.user_id = f.user_id and m.criado_em > coalesce(s.lido_em, '-infinity') - interval '48 hours'), '[]'::jsonb))
    from public.financas_cofre f
    left join public.bank_connections c on c.id = f.conexao_id and c.user_id = f.user_id and coalesce(c.status, '') <> 'deleted'
    left join lateral public.financas_cofre_saldo(f.tipo, c.id) s on true
   where f.user_id = auth.uid() $$;

create or replace function public.financas_cofre_escolher(p_tipo text, p_conexao uuid default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); v_saldo numeric;
begin
  if me is null then raise exception 'cofre: entre na sua conta'; end if;
  if p_tipo is null or p_tipo not in ('conta', 'caixinha', 'nenhum') then raise exception 'cofre: tipo inválido'; end if;
  if p_tipo = 'nenhum' then p_conexao := null;
  elsif not exists (select 1 from public.bank_connections c where c.id = p_conexao and c.user_id = me and coalesce(c.status, '') <> 'deleted') then
    raise exception 'cofre: conta não encontrada'; end if;
  if exists (select 1 from public.financas_cofre f where f.user_id = me and f.tipo = p_tipo and f.conexao_id is not distinct from p_conexao) then
    return public.financas_cofre(); end if;
  select s.saldo into v_saldo from public.financas_cofre_saldo(p_tipo, p_conexao) s;
  delete from public.financas_cofre_marcas where user_id = me;  -- they were about the other account
  insert into public.financas_cofre (user_id, tipo, conexao_id, saldo_visto) values (me, p_tipo, p_conexao, v_saldo)
  on conflict (user_id) do update set tipo = excluded.tipo, conexao_id = excluded.conexao_id, escolhido_em = now(),
    falta_vista = 0, saldo_visto = excluded.saldo_visto, atualizado_em = now();
  return public.financas_cofre();
end $$;

-- "Guardei R$ X" (or "paguei", or the undo of one). Without an active vault it does nothing. What the app says replaces
-- what the trigger had just guessed from the same action; 0 = only that (the money is already in the balance).
create or replace function public.financas_cofre_marcar(p_valor numeric, p_motivo text default 'guardou') returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare me uuid := auth.uid(); f public.financas_cofre;
begin
  select * into f from public.financas_cofre where user_id = me;
  if f.user_id is null or f.tipo = 'nenhum' then return public.financas_cofre(); end if;
  delete from public.financas_cofre_marcas where user_id = me and automatica and criado_em > now() - interval '30 seconds';
  if round(coalesce(p_valor, 0), 2) = 0 then return public.financas_cofre(); end if;
  insert into public.financas_cofre_marcas (user_id, valor, motivo, saldo_antes)
  values (me, round(p_valor, 2), p_motivo, (select s.saldo from public.financas_cofre_saldo(f.tipo, f.conexao_id) s));
  delete from public.financas_cofre_marcas where user_id = me and criado_em < now() - interval '90 days';
  return public.financas_cofre();
end $$;

-- The person saw the notice (or there was nothing missing): remember it, so it does not open again for the same thing.
create or replace function public.financas_cofre_ciente(p_falta numeric, p_saldo numeric) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
begin
  update public.financas_cofre set falta_vista = greatest(0, round(coalesce(p_falta, 0), 2)), saldo_visto = round(p_saldo, 2), atualizado_em = now()
   where user_id = auth.uid();
  return public.financas_cofre();
end $$;

-- The store apps of before the vault only change saved_amount / current_amount. This trigger notes the same wait for
-- them, so a "Guardei" tapped there is not read as missing money here. Paying a bill is not saving. It can never
-- stop the person's action: any error is swallowed.
create or replace function public.financas_cofre_marca_automatica() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare f public.financas_cofre; v numeric;
begin
  begin
    if tg_table_name = 'planned_bills' then
      if new.paid is distinct from old.paid or new.paid_cycle is distinct from old.paid_cycle then return null; end if;
      v := round(new.saved_amount - old.saved_amount, 2);
    else v := round(new.current_amount - old.current_amount, 2); end if;
    if coalesce(v, 0) = 0 then return null; end if;
    select * into f from public.financas_cofre where user_id = new.user_id and tipo <> 'nenhum';
    if f.user_id is null then return null; end if;
    insert into public.financas_cofre_marcas (user_id, valor, motivo, automatica, saldo_antes)
    values (new.user_id, v, 'guardou', true, (select s.saldo from public.financas_cofre_saldo(f.tipo, f.conexao_id) s));
  exception when others then null; end;
  return null;
end $$;
revoke all on function public.financas_cofre_marca_automatica() from public, anon, authenticated;
drop trigger if exists trg_cofre_marca_conta on public.planned_bills;
create trigger trg_cofre_marca_conta after update of saved_amount on public.planned_bills
  for each row when (new.saved_amount is distinct from old.saved_amount) execute function public.financas_cofre_marca_automatica();
drop trigger if exists trg_cofre_marca_objetivo on public.financial_goals;
create trigger trg_cofre_marca_objetivo after update of current_amount on public.financial_goals
  for each row when (new.current_amount is distinct from old.current_amount) execute function public.financas_cofre_marca_automatica();

do $$ declare f text; begin
  foreach f in array array['financas_cofre()', 'financas_cofre_escolher(text, uuid)', 'financas_cofre_marcar(numeric, text)', 'financas_cofre_ciente(numeric, numeric)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
