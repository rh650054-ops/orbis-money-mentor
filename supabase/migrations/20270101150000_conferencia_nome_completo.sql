-- The bank check is also fast for sellers who write customers' full names (01/01/2027). Speed only: every
-- answer is the same as before.
--
-- 20270101125000 lets banco_recebimentos_vinculados leave at once when no customer has a full name. Sellers
-- who do write them still had 30 days of bank classified on every call, several times per rebuilt day: the
-- heaviest account used 6 to 8 of the 8 seconds allowed and could be cancelled again.
-- Now the payers' names are compared first (cheap) and only what can match is classified.
-- Proof of "same answer": supabase/tests/casos/108 and 109 compare old and new.
-- Rollback: supabase/rollback/rollback_20270101150000_conferencia_nome_completo.sql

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
  v_lidas date := greatest(v_desde - 30, public.faturamento_regra_desde());  -- first day of bank to read
  v_primeira date;
  resto jsonb := '{}'::jsonb;
  e record; k record;
  cands jsonb; escolha jsonb; n_cabe int; n_exato int; n_nomes int; v_soma numeric;
begin
  if p_user is null or p_ate < v_desde then return; end if;
  -- 01/01/2027: no customer written with a full name = nothing to link. Same answer, without reading
  -- 30 days of bank for every day rebuilt (entries start 30 days before, customers 30 before that).
  if not exists (select 1 from public.defcon_clients dc
                  where dc.user_id = p_user and dc.method = 'pix' and dc.date < p_ate and dc.date >= v_desde - 60
                    and cardinality(public.banco_nome_chave(dc.customer_name)) >= 2) then return; end if;
  -- 01/01/2027 (2): only an entry whose payer carries the full name of a customer of the 30 days before it
  -- can be linked or consume what a customer owes. So, before classifying the bank (the slow part):
  --  * no such entry on the days asked = nothing to return;
  --  * otherwise the reading starts at the first such entry, not 30 days before the window.
  -- The end of the reading never changes: "recurring payer" is measured back from it.
  select min(t.dia) into v_primeira
    from (select a.transaction_date as dia, public.banco_nome_chave(public.banco_pagador(a.pagador_nome, a.description)) as nome
            from public.auto_detected_sales a
           where a.user_id = p_user and a.transaction_date between p_de and p_ate
             and coalesce(a.status, 'pending') <> 'ignored') t
   where exists (select 1 from public.defcon_clients dc
                  where dc.user_id = p_user and dc.method = 'pix' and dc.date < t.dia and dc.date >= t.dia - 30
                    and cardinality(public.banco_nome_chave(dc.customer_name)) >= 2
                    and public.banco_nome_chave(dc.customer_name) <@ t.nome);
  if v_primeira is null then return; end if;
  select min(t.dia) into v_primeira
    from (select a.transaction_date as dia, public.banco_nome_chave(public.banco_pagador(a.pagador_nome, a.description)) as nome
            from public.auto_detected_sales a
           where a.user_id = p_user and a.transaction_date between v_lidas - 2 and p_ate
             and coalesce(a.status, 'pending') <> 'ignored') t
   where exists (select 1 from public.defcon_clients dc
                  where dc.user_id = p_user and dc.method = 'pix' and dc.date < t.dia and dc.date >= t.dia - 30
                    and cardinality(public.banco_nome_chave(dc.customer_name)) >= 2
                    and public.banco_nome_chave(dc.customer_name) <@ t.nome);
  v_lidas := greatest(v_lidas, v_primeira);
  -- entries are matched in order from 30 days before the window, so a customer paid before it is
  -- already consumed and the result is the same whatever window is asked
  for e in
    with c as (
      select c.transaction_id as tid, c.transaction_date as dia, c.amount, c.bank_connection_id,
             coalesce(c.transacted_at, c.created_at) as quando, lower(coalesce(c.description, '')) as chave_desc,
             public.banco_nome_chave(c.pagador) as nome
        from public.banco_entradas_classificadas(p_user, v_lidas, p_ate) c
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
