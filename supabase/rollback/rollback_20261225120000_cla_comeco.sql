-- Rollback of 20261225120000_cla_comeco.sql. WARNING: deletes every clan, member, invite, vote and kept week.
-- Sales, ranking, X1 and profiles are not touched. To only hide the feature, set app_settings.cla = 'off' instead.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'cla-fechar-semanas';
  end if;
end $$;
drop table if exists public.cla_avisos, public.cla_semanas, public.cla_votos, public.cla_convites, public.cla_membros, public.cla_liberados, public.clas cascade;
drop function if exists public.cla_criar(text, jsonb), public.cla_editar(text, jsonb), public.cla_convidar(uuid), public.cla_responder(uuid, boolean), public.cla_por_codigo(text),
  public.cla_entrar_codigo(text), public.cla_sair(), public.cla_remover(uuid), public.cla_votar(date, smallint[]), public.cla_cutucar(uuid), public.cla_aviso_visto(), public.cla_estado(),
  public.cla_painel(date), public.cla_sugestoes(text), public.cla_ranking(date), public.cla_missoes(), public.cla_brasoes(uuid[]), public.cla_por_dentro(uuid, uuid), public.cla_ajustar_capitao(),
  public.cla_nivel(uuid), public.cla_fechar_semanas(), public.cla_semana_cumprida(uuid, date), public.cla_pacto_dias(uuid, date), public.cla_vendas(uuid[], date, date), public.cla_nome_ok(text, uuid),
  public.cla_brasao_ok(jsonb), public.cla_de(uuid), public.cla_pode_criar(uuid), public.cla_modo(), public.cla_hoje();
delete from public.app_settings where key = 'cla';
