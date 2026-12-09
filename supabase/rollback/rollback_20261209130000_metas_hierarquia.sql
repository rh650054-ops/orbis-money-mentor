-- ROLLBACK of 20261209130000 (#465).
-- Order: 1) revert #465's front merge on main (Vercel) so the web stops calling the new RPCs;
--        2) run this. Nothing is deleted: metas_hoje, metas_dia.origem/horas and
--        profiles.meta_referencia stay (the old functions ignore them). Missions already cancelled keep
--        'cancelado' (the old status check comes back NOT VALID, so no row is changed); the old
--        objetivo_lucro_atual never returns them.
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
select pg_temp.restaurar('vant_meta_calcular(uuid,date)');
select pg_temp.restaurar('tg_vant_meta_perfil()');
drop function if exists public.meta_hoje_definir(numeric, integer);
drop function if exists public.meta_hoje_restaurar();
drop function if exists public.meta_referencia_definir(text);
drop function if exists public.meta_alinhar_hoje();
drop function if exists public.objetivo_lucro_cancelar(uuid);
drop function if exists public.vant_plano_alinhar(uuid);
alter table public.objetivos_lucro drop constraint if exists objetivos_lucro_status_check;
alter table public.objetivos_lucro add constraint objetivos_lucro_status_check
  check (status = any (array['ativo'::text, 'concluido'::text, 'encerrado'::text])) not valid;
-- goals cached from today on are recalculated with the old rule at the next read
update public.metas_dia set calculada_em = '-infinity' where dia >= (now() at time zone 'America/Sao_Paulo')::date;
commit;
