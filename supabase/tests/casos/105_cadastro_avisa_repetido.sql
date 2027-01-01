-- 01/01/2027: one check_signup_available only, called with phone and e-mail as the site and the store apps do. Fictional data.
\set ON_ERROR_STOP on
alter table public.profiles add column if not exists phone text, add column if not exists email text;
alter table auth.users add column if not exists email text;
-- as in production (20260922052901, applied outside this repo)
create or replace function public.cpf_valido(c text) returns boolean language sql immutable as $$ select length(regexp_replace(coalesce(c,''),'\D','','g')) = 11 $$;
create or replace function public.telefone_normalizado(t text) returns text language plpgsql immutable as $$
declare d text := regexp_replace(coalesce(t,''),'\D','','g');
begin
  if d = '' then return null; end if;
  if length(d) in (12,13) and left(d,2) = '55' then d := substr(d,3); end if;
  if length(d) = 11 and substr(d,1,1) = '0' then d := substr(d,2); end if;
  return d;
end $$;
create or replace function public.telefone_valido(t text) returns boolean language sql immutable as $$ select coalesce(public.telefone_normalizado(t) ~ '^[1-9][1-9]9\d{8}$', false) $$;
-- the two versions side by side, as production was
\ir ../../rollback/rollback_20270101033000_cadastro_avisa_repetido.sql
create or replace function public.check_signup_available(p_phone text, p_email text, p_cpf text default null) returns text language sql as $$ select null::text $$;
select t.igual('D0 antes: duas versões servem pra mesma chamada', (select count(*) from pg_proc where proname = 'check_signup_available'), 2);
\ir ../../migrations/20270101033000_cadastro_avisa_repetido.sql
select t.igual('D1 sobra uma versão só', (select count(*) from pg_proc where proname = 'check_signup_available'), 1);
do $$ declare u uuid := gen_random_uuid(); begin
  insert into auth.users (id) values (u);
  insert into public.profiles (user_id, nickname, phone, email) values (u, 'Caso 105', '11955550105', 'caso105@exemplo.com');
end $$;
-- the sign-up calls it before any login exists
set role anon;
select public.check_signup_available(p_phone => '+55 (11) 95555-0105', p_email => null) as tel,
       public.check_signup_available(p_phone => '11955550199', p_email => ' CASO105@exemplo.com ') as mail,
       coalesce(public.check_signup_available(p_phone => '11955550199', p_email => 'novo105@exemplo.com'), 'livre') as novo,
       coalesce(public.check_signup_available(p_phone => '11955550199', p_email => null), 'livre') as sem_mail,
       public.check_signup_available(p_phone => '1155550199', p_email => null) as sem_nove \gset
reset role;
select t.verdade('D2 telefone que já tem conta, com máscara e 55', :'tel' = 'phone');
select t.verdade('D3 e-mail que já tem conta, em maiúsculas', :'mail' = 'email');
select t.verdade('D4 dados novos passam', :'novo' = 'livre');
select t.verdade('D5 sem e-mail também passa', :'sem_mail' = 'livre');
select t.verdade('D6 telefone sem o 9 é recusado', :'sem_nove' = 'phone_invalido');
\ir ../../migrations/20270101033000_cadastro_avisa_repetido.sql
select t.igual('D7 rodar de novo não muda nada', (select count(*) from pg_proc where proname = 'check_signup_available'), 1);
