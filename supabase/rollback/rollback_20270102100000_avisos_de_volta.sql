-- Takes the "call back" notices out. The notices of the start stay as they were.
drop function if exists public.volta_avisos_pegar(timestamptz), public.volta_ligar(boolean, text), public.volta_responder(text, date, integer), public.volta_estado(),
  public._volta_vale(uuid), public._volta_hora(uuid, date), public._volta_dia_util(uuid, date, integer), public._volta_ultima_venda(uuid);
create or replace function public.comeco_aviso_morto(p_user uuid)
returns void language sql security definer set search_path to 'public' as $$
  update public.comeco_combinados set push_endpoint = null where user_id = p_user $$;
drop table if exists public.volta_avisos;
alter table public.comeco_config drop column if exists avisos_de_volta;
