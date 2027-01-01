-- Rollback of 20270101140000_consentimento_ia_texto_lido: the three functions as they were.
-- Publish the app of before FIRST: the 01/01/2027 app reads texto_lido and sends '2027-01-01',
-- which the edge functions do not know without the translation. The columns stay (they are part of
-- the record of each answer and nothing of before reads them).
create or replace function public._consentimento_ia_sem_versao() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('vant.consentimento_origem', true), '') = 'app' then return new; end if;
  new.versao := case when tg_op = 'UPDATE' and (not new.permitido or old.permitido) then old.versao else null end;
  return new;
end $$;
create or replace function public._consentimento_ia_registrar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.consentimento_ia_historico (user_id, permitido, versao, origem)
  values (new.user_id, new.permitido, new.versao, coalesce(nullif(current_setting('vant.consentimento_origem', true), ''), 'direto'));
  return new;
end $$;
create or replace function public.responder_consentimento_ia(p_permitido boolean, p_versao text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'nao_autenticado' using errcode = '28000'; end if;
  if p_permitido is null then raise exception 'resposta_invalida' using errcode = '22023'; end if;
  if p_versao is null or p_versao !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'versao_invalida' using errcode = '22023'; end if;
  perform set_config('vant.consentimento_origem', 'app', true);
  insert into public.consentimento_ia (user_id, permitido, versao, respondido_em)
  values (uid, p_permitido, p_versao, now())
  on conflict (user_id) do update set permitido = excluded.permitido, versao = excluded.versao, respondido_em = now();
  perform set_config('vant.consentimento_origem', '', true);
end $$;
