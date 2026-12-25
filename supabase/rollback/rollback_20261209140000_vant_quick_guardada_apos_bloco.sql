-- ROLLBACK of 20261209140000 (#468). Restores the exact production definition of vant_quick_sincronizar
-- saved before it (vant_backup.definicoes, lote '20261210-quick', with its md5). Rows already in
-- vant_quick_revisao stay; no sale is touched. The edge function vant-quick does not need to change.
begin;
do $$
declare d record;
begin
  select * into d from vant_backup.definicoes where lote = '20261210-quick'
     and objeto = 'vant_quick_sincronizar(text,uuid,text,timestamp with time zone,numeric,text,uuid,numeric,uuid,integer,text)';
  if not found then raise exception 'backup missing'; end if;
  if md5(d.definicao) <> d.hash then raise exception 'backup changed'; end if;
  execute d.definicao;
end $$;
commit;
