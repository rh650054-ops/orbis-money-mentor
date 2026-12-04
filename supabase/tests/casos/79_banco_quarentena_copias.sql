-- Bank copies: reversible quarantine (04/12/2026). Fictional data. Nothing is moved by the migration.
\ir ../../migrations/20261204140000_banco_quarentena_copias.sql
do $$
declare
  ana uuid := t.vendedor('ana-quarentena');
  con uuid; outra uuid;
  ev jsonb := '{"fonte":"pluggy-conferir","gerado_em":"2026-12-04T10:14:07Z"}';
  n int; antes jsonb;
begin
  con := t.conexao(ana, 'Mercado Pago', now() - interval '30 days');
  outra := t.conexao(ana, 'Nubank', now() - interval '30 days');
  -- 12/11: the bank lists 2 credits of R$ 10; we stored 4 (2 real + 2 copies that arrived 3 days late)
  insert into public.auto_detected_sales (user_id, bank_connection_id, transaction_id, amount, transaction_date, description, created_at)
  values (ana, con, 'real-1', 10, date '2026-11-12', 'Pix', '2026-11-12 15:00+00'), (ana, con, 'real-2', 10, date '2026-11-12', 'Pix', '2026-11-12 16:00+00'),
         (ana, con, 'copia-1', 10, date '2026-11-12', 'Pix', '2026-11-15 04:50+00'), (ana, con, 'copia-2', 10, date '2026-11-12', 'Pix', '2026-11-15 04:50+00'),
         (ana, con, 'outro-dia', 10, date '2026-11-13', 'Pix', '2026-11-13 10:00+00'),
         (ana, outra, 'nubank-1', 10, date '2026-11-12', 'Pix', '2026-11-12 10:00+00');
  select to_jsonb(a) into antes from public.auto_detected_sales a where transaction_id = 'copia-1';

  perform t.igual('Q0 installing moves nothing', (select count(*) from public.banco_copias_quarentena)::numeric, 0);
  perform t.verdade('Q1 no evidence, no quarantine',
    t.erro(format($f$select public.banco_quarentena_aplicar(%L, '2026-11-12', array['copia-1'], 4, 2, '{}'::jsonb, 'copia')$f$, con)) like '%quarentena_sem_evidencia%');
  perform t.verdade('Q2 never more than the excess the bank proves (2 real same-value payments stay)',
    t.erro(format($f$select public.banco_quarentena_aplicar(%L, '2026-11-12', array['copia-1','copia-2','real-1'], 4, 2, %L::jsonb, 'copia')$f$, con, ev)) like '%quarentena_acima_do_excesso%');
  perform t.verdade('Q3 stale evidence (the day changed since the check) is refused',
    t.erro(format($f$select public.banco_quarentena_aplicar(%L, '2026-11-12', array['copia-1'], 5, 2, %L::jsonb, 'copia')$f$, con, ev)) like '%quarentena_contagem_mudou%');
  perform t.verdade('Q4 an id from another day or connection is refused',
    t.erro(format($f$select public.banco_quarentena_aplicar(%L, '2026-11-12', array['outro-dia'], 4, 2, %L::jsonb, 'copia')$f$, con, ev)) like '%quarentena_id_fora%'
    and t.erro(format($f$select public.banco_quarentena_aplicar(%L, '2026-11-12', array['nubank-1'], 4, 2, %L::jsonb, 'copia')$f$, con, ev)) like '%quarentena_id_fora%');
  update public.auto_detected_sales set daily_sale_id = gen_random_uuid() where transaction_id = 'copia-2';
  perform t.verdade('Q5 an entry already turned into a sale is never moved',
    t.erro(format($f$select public.banco_quarentena_aplicar(%L, '2026-11-12', array['copia-2'], 4, 2, %L::jsonb, 'copia')$f$, con, ev)) like '%quarentena_entrada_ja_lancada%');
  update public.auto_detected_sales set daily_sale_id = null where transaction_id = 'copia-2';

  n := public.banco_quarentena_aplicar(con, '2026-11-12', array['copia-1','copia-2'], 4, 2, ev, 'id re-emitido pela Pluggy');
  perform t.igual('Q6 the proven copies are moved', n::numeric, 2);
  perform t.igual('Q7 the day keeps exactly what the bank shows',
    (select count(*) from public.auto_detected_sales where bank_connection_id = con and transaction_date = '2026-11-12')::numeric, 2);
  perform t.verdade('Q8 audit: row, evidence, counts and who are stored',
    (select bool_and(linha ? 'transaction_id' and evidencia->>'fonte' = 'pluggy-conferir' and (evidencia->>'no_extrato')::int = 2 and quarentena_por is not null)
       from public.banco_copias_quarentena));
  perform t.verdade('Q9b nothing left to move on that day',
    t.erro(format($f$select public.banco_quarentena_aplicar(%L, '2026-11-12', array['real-1'], 2, 2, %L::jsonb, 'copia')$f$, con, ev)) like '%quarentena_acima_do_excesso%');

  n := public.banco_quarentena_reverter(array['copia-1']);
  perform t.igual('Q10 revert puts one back', n::numeric, 1);
  perform t.verdade('Q11 it comes back exactly as it was',
    (select to_jsonb(a) from public.auto_detected_sales a where transaction_id = 'copia-1') = antes);
  perform t.verdade('Q12 the audit keeps the revert',
    (select revertida_em is not null and revertida_por is not null from public.banco_copias_quarentena where transaction_id = 'copia-1'));
  perform t.igual('Q13 reverting again does nothing', public.banco_quarentena_reverter(array['copia-1'])::numeric, 0);
  perform t.verdade('Q14 app users cannot run either function',
    not has_function_privilege('authenticated', 'public.banco_quarentena_aplicar(uuid, date, text[], int, int, jsonb, text)', 'execute')
    and not has_function_privilege('authenticated', 'public.banco_quarentena_reverter(text[])', 'execute')
    and not has_table_privilege('authenticated', 'public.banco_copias_quarentena', 'select'));
end $$;
