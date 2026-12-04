-- Bank entries: reversible, audited quarantine of PROVEN copies (Rick, 04/12/2026 — Phase 3).
--
-- Why: 10–16/11 Pluggy re-issued the ids of Mercado Pago credits. Rows stored before the provider
-- reference existed (20261115220000) could not be matched, so the same credit was stored again.
-- Since 17/11 Mercado Pago entries carry provedor_ref and are re-pointed instead of copied (checked
-- 04/12: 0 late copies; Nubank/PicPay late rows are all real per pluggy-conferir). What is left is
-- history, and history is only touched by an explicit, per-day, evidence-backed decision.
--
-- This migration INSTALLS the mechanism and moves NOTHING. Each use is a separate authorisation.
--
-- Rules enforced by banco_quarentena_aplicar (one connection, one day per call):
--   * every id belongs to that connection and day, and none was turned into a sale (daily_sale_id);
--   * the number moved never exceeds the excess PROVEN by the bank statement
--     (stored that day − entries Pluggy lists that day, both given in the evidence), so after it the
--     day still holds at least what the bank shows — same-value real payments are never taken out;
--   * the evidence (pluggy-conferir output) is mandatory and stored with the rows.
-- A quarantined row is moved whole (as JSON) out of auto_detected_sales, so no reader counts it.
-- banco_quarentena_reverter puts it back exactly as it was.
-- Only service_role / SQL editor can run either (no grant to app users).

create table if not exists public.banco_copias_quarentena (
  id bigserial primary key,
  transaction_id text not null,
  bank_connection_id uuid not null,
  transaction_date date not null,
  amount numeric not null,
  linha jsonb not null,                 -- the whole row as it was
  motivo text not null,
  evidencia jsonb not null,
  quarentena_em timestamptz not null default now(),
  quarentena_por text not null default current_user,
  revertida_em timestamptz,
  revertida_por text
);
create unique index if not exists banco_copias_quarentena_ativa on public.banco_copias_quarentena (transaction_id) where revertida_em is null;
alter table public.banco_copias_quarentena enable row level security;
revoke all on public.banco_copias_quarentena from public, anon, authenticated;

create or replace function public.banco_quarentena_aplicar(
  p_conexao uuid, p_dia date, p_ids text[], p_guardadas_no_dia int, p_no_extrato int, p_evidencia jsonb, p_motivo text
) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_ids text[] := array(select distinct x from unnest(coalesce(p_ids, '{}')) x where x is not null);
  v_n int := cardinality(v_ids);
  v_achadas int; v_lancadas int; v_guardadas int;
begin
  if v_n = 0 then return 0; end if;
  if p_evidencia is null or p_evidencia = '{}'::jsonb or coalesce(btrim(p_motivo), '') = '' then
    raise exception 'quarentena_sem_evidencia';
  end if;
  if p_no_extrato is null or p_guardadas_no_dia is null or p_no_extrato < 0 then
    raise exception 'quarentena_sem_contagem_do_banco';
  end if;
  -- serialise per connection-day so two calls cannot both use the same excess
  perform pg_advisory_xact_lock(hashtext('banco_quarentena:' || p_conexao::text || ':' || p_dia::text));
  select count(*) into v_guardadas from public.auto_detected_sales where bank_connection_id = p_conexao and transaction_date = p_dia;
  if v_guardadas <> p_guardadas_no_dia then
    raise exception 'quarentena_contagem_mudou: guardadas % (evidencia %)', v_guardadas, p_guardadas_no_dia;
  end if;
  if v_n > v_guardadas - p_no_extrato then
    raise exception 'quarentena_acima_do_excesso: % pedidas, excesso provado %', v_n, greatest(v_guardadas - p_no_extrato, 0);
  end if;
  select count(*), count(*) filter (where daily_sale_id is not null) into v_achadas, v_lancadas
    from public.auto_detected_sales where transaction_id = any (v_ids) and bank_connection_id = p_conexao and transaction_date = p_dia;
  if v_achadas <> v_n then raise exception 'quarentena_id_fora_do_dia_ou_da_conexao'; end if;
  if v_lancadas > 0 then raise exception 'quarentena_entrada_ja_lancada'; end if;
  if exists (select 1 from public.banco_entradas_revisao r where r.transaction_id = any (v_ids)) then
    raise exception 'quarentena_entrada_com_decisao';
  end if;

  insert into public.banco_copias_quarentena (transaction_id, bank_connection_id, transaction_date, amount, linha, motivo, evidencia)
  select a.transaction_id, a.bank_connection_id, a.transaction_date, a.amount, to_jsonb(a), p_motivo,
         p_evidencia || jsonb_build_object('guardadas_no_dia', v_guardadas, 'no_extrato', p_no_extrato)
    from public.auto_detected_sales a where a.transaction_id = any (v_ids) and a.bank_connection_id = p_conexao;
  delete from public.auto_detected_sales where transaction_id = any (v_ids) and bank_connection_id = p_conexao and transaction_date = p_dia;
  return v_n;
end $$;

create or replace function public.banco_quarentena_reverter(p_ids text[]) returns int
language plpgsql security definer set search_path = '' as $$
declare v_n int := 0; q record;
begin
  for q in select * from public.banco_copias_quarentena where transaction_id = any (coalesce(p_ids, '{}')) and revertida_em is null for update loop
    if exists (select 1 from public.auto_detected_sales where transaction_id = q.transaction_id) then
      raise exception 'quarentena_id_ja_existe: %', q.transaction_id;
    end if;
    insert into public.auto_detected_sales select * from jsonb_populate_record(null::public.auto_detected_sales, q.linha);
    update public.banco_copias_quarentena set revertida_em = now(), revertida_por = current_user where id = q.id;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function public.banco_quarentena_aplicar(uuid, date, text[], int, int, jsonb, text) from public, anon, authenticated;
revoke all on function public.banco_quarentena_reverter(text[]) from public, anon, authenticated;
