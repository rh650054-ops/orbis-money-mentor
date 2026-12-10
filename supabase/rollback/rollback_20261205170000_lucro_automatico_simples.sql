-- ROLLBACK of 20261205170000 (#453). Read-only functions: no data to undo.
-- Order: revert #453's front merge on main first (Vercel), then run this in the SQL editor.
begin;
-- Restores the exact production definition saved before this migration (vant_backup.definicoes,
-- lote '20261209-release', saved 09/12/2026 with its md5). Stops if the backup is missing or changed.
create or replace function pg_temp.restaurar(p_objeto text) returns void language plpgsql as $$
declare d record;
begin
  select * into d from vant_backup.definicoes where lote = '20261209-release' and objeto = p_objeto;
  if not found then raise exception 'backup missing: %', p_objeto; end if;
  if md5(d.definicao) <> d.hash then raise exception 'backup changed: %', p_objeto; end if;
  execute d.definicao;
end $$;
select pg_temp.restaurar('objetivo_lucro_atual()');
select pg_temp.restaurar('vant_sobrar_mes()');
commit;
