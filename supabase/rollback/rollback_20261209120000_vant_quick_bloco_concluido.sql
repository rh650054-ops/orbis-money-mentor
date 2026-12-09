-- ROLLBACK of 20261209120000 (#464). The function only refuses (writes nothing new): no data to undo.
-- After it, a VANT Quick tap after the block's hour lands in the ended block again (the 09/12 bug).
-- The iPhone's 'bloco_concluido' text stays harmless (never sent). Old and new builds keep working.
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
select pg_temp.restaurar('vant_quick_executar(text,text,uuid,text,text,numeric)');
commit;
