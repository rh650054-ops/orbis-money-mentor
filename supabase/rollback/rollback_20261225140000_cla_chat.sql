-- Rollback of 20261225140000_cla_chat.sql. WARNING: deletes every clan message and the reports about them.
-- Clans, members, sales and the community (with its blocks and reports) are not touched.
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'cla-chat-limpar';
  end if;
end $$;
drop function if exists public.cla_chat(), public.cla_chat_novas(), public.cla_chat_visto(bigint), public.cla_chat_enviar(text), public.cla_chat_denunciar(bigint, text), public.cla_denunciar_nome(uuid, text),
  public.cla_chat_bloquear(uuid, boolean), public.cla_chat_limpar(), public.cla_estadia(uuid), public.cla_chat_aberto(), public.admin_cla_denuncias(), public.admin_cla_denuncia_resolver(bigint, uuid, boolean);
drop table if exists public.cla_denuncias, public.cla_chat_vistos, public.cla_mensagens;
delete from public.app_settings where key = 'cla_chat';
-- the name check as it was in step 1
create or replace function public.cla_nome_ok(p_nome text, p_menos uuid default null) returns text language plpgsql stable security definer set search_path to 'public' as $$
declare v text := regexp_replace(trim(coalesce(p_nome, '')), '\s+', ' ', 'g');
begin
  if char_length(v) < 3 then raise exception 'nome: use pelo menos 3 letras'; end if;
  if char_length(v) > 18 then raise exception 'nome: use até 18 letras'; end if;
  if v !~ '^[[:alnum:]À-ÿ ]+$' then raise exception 'nome: use só letras, números e espaço'; end if;
  if exists (select 1 from public.clas where lower(nome) = lower(v) and encerrado_em is null and id is distinct from p_menos) then
    raise exception 'nome: já existe um clã com esse nome'; end if;
  return v;
end $$;
