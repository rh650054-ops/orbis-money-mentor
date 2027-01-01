-- 01/01/2027 — the AI screen lists more of what is sent (same companies, same features), so a
-- "yes" has to be given on the new text. This records WHICH TEXT the vendor read, separately from
-- the rule the edge functions enforce.
--
--   * versao: what the edge functions compare (_shared/consentimento-ia-regra.ts, '2026-11-28').
--     The 01/01/2027 text covers everything that version released and nothing else, so an answer
--     on it is stored with versao = '2026-11-28'. No edge function changes, and apps already
--     installed keep reading an answer they understand (no ping-pong of questions between the
--     site and an older store app).
--   * texto_lido: the exact text on the screen. The app from 01/01/2027 on asks again when it is
--     not the current one. Null = answered before this column (or by an older direct write).
--   * consentimento_ia_historico.texto_lido: the same, in the record of every answer.
-- Answers from older apps keep working exactly as before. No existing row is changed.
-- Rollback: supabase/rollback/rollback_20270101140000_consentimento_ia_texto_lido.sql

alter table public.consentimento_ia add column if not exists texto_lido text;
alter table public.consentimento_ia_historico add column if not exists texto_lido text;

create or replace function public._consentimento_ia_sem_versao() returns trigger
language plpgsql set search_path = public as $$
begin
  if coalesce(current_setting('vant.consentimento_origem', true), '') = 'app' then return new; end if;
  -- turning off, or repeating a permission that already stands: the row keeps its version and text;
  -- a NEW permission from an older app has none
  new.versao := case when tg_op = 'UPDATE' and (not new.permitido or old.permitido) then old.versao else null end;
  new.texto_lido := case when tg_op = 'UPDATE' and (not new.permitido or old.permitido) then old.texto_lido else null end;
  return new;
end $$;

create or replace function public._consentimento_ia_registrar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.consentimento_ia_historico (user_id, permitido, versao, texto_lido, origem)
  values (new.user_id, new.permitido, new.versao, new.texto_lido, coalesce(nullif(current_setting('vant.consentimento_origem', true), ''), 'direto'));
  return new;
end $$;

-- p_versao is the text on the screen. Only a text listed here is translated to the version the
-- edge functions know; any other is stored as it came (and releases AI only if they accept it).
create or replace function public.responder_consentimento_ia(p_permitido boolean, p_versao text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); v_regra text;
begin
  if uid is null then raise exception 'nao_autenticado' using errcode = '28000'; end if;
  if p_permitido is null then raise exception 'resposta_invalida' using errcode = '22023'; end if;
  if p_versao is null or p_versao !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'versao_invalida' using errcode = '22023'; end if;
  v_regra := case p_versao when '2027-01-01' then '2026-11-28' else p_versao end;
  perform set_config('vant.consentimento_origem', 'app', true);
  insert into public.consentimento_ia (user_id, permitido, versao, texto_lido, respondido_em)
  values (uid, p_permitido, v_regra, p_versao, now())
  on conflict (user_id) do update set permitido = excluded.permitido, versao = excluded.versao, texto_lido = excluded.texto_lido, respondido_em = now();
  perform set_config('vant.consentimento_origem', '', true);
end $$;
revoke all on function public.responder_consentimento_ia(boolean, text) from public, anon;
grant execute on function public.responder_consentimento_ia(boolean, text) to authenticated;
