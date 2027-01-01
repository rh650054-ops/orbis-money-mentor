-- 01/01/2027 (Rick: "Consertar e publicar"): the sign-up says at once when the phone or the e-mail already has an account.
-- On 22/09/2026 a version with a third argument (CPF, optional) was created next to the old one. With two functions that fit
-- the same call, the API answers 300 and runs neither, so the check never ran again. Only the newer one stays. Every caller
-- (site and store apps) sends phone and e-mail, and keeps working. The body is the one already in production.
begin;
drop function if exists public.check_signup_available(text, text);
create or replace function public.check_signup_available(p_phone text, p_email text, p_cpf text default null)
returns text language plpgsql security definer set search_path to 'public' as $$
declare v_phone text := public.telefone_normalizado(p_phone);
        v_email text := lower(trim(coalesce(p_email,'')));
        v_cpf   text := regexp_replace(coalesce(p_cpf,''),'\D','','g');
begin
  if v_cpf <> '' then
    if not public.cpf_valido(v_cpf) then return 'cpf_invalido'; end if;
    if exists (select 1 from profiles where regexp_replace(coalesce(cpf,''),'\D','','g') = v_cpf)
       or exists (select 1 from auth.users where email = v_cpf || '@orbis.internal') then return 'cpf'; end if;
  end if;
  if v_phone is not null then
    if not public.telefone_valido(v_phone) then return 'phone_invalido'; end if;
    if exists (select 1 from profiles where public.telefone_normalizado(phone) = v_phone) then return 'phone'; end if;
  end if;
  if v_email <> '' and exists (select 1 from profiles where lower(trim(coalesce(email,''))) = v_email) then return 'email'; end if;
  return null;
end $$;
revoke all on function public.check_signup_available(text, text, text) from public;
grant execute on function public.check_signup_available(text, text, text) to anon, authenticated, service_role;
commit;
notify pgrst, 'reload schema';
