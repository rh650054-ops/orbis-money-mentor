-- 01/01/2027: the answer records the text that was read; the edge functions keep their own version.
-- "servidor" = what they require (permitido and versao 2026-11-28 or 2026-11-27).
create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.servidor(p text) returns boolean language sql as $$
  select coalesce((select permitido and versao in ('2026-11-28', '2026-11-27') from public.consentimento_ia where user_id = pg_temp.id(p)), false) $$;
create or replace function pg_temp.texto(p text) returns text language sql as $$ select coalesce((select texto_lido from public.consentimento_ia where user_id = pg_temp.id(p)), '-') $$;
insert into f select k, t.vendedor(k) from unnest(array['novo','loja','velho']) k;
grant select on f to authenticated;
create or replace function pg_temp.app(p text, p_sql text) returns text language sql as $$ select t.erro(p_sql, 'authenticated', pg_temp.id(p)) $$;

select pg_temp.app('novo', $$select public.responder_consentimento_ia(true, '2027-01-01')$$) as n1 \gset
select t.verdade('T1 yes on the new text: the edge functions release it and the text read is recorded',
  :'n1' = 'ok' and pg_temp.servidor('novo') and pg_temp.texto('novo') = '2027-01-01');
select pg_temp.app('novo', $$select public.responder_consentimento_ia(false, '2027-01-01')$$) as n2 \gset
select t.verdade('T2 no on the new text: nothing released, text recorded', :'n2' = 'ok' and not pg_temp.servidor('novo') and pg_temp.texto('novo') = '2027-01-01');

select pg_temp.app('loja', $$select public.responder_consentimento_ia(true, '2026-11-28')$$) as l1 \gset
select t.verdade('T3 an app already installed (28/11 text) works as before, and the record says which text it was',
  :'l1' = 'ok' and pg_temp.servidor('loja') and pg_temp.texto('loja') = '2026-11-28');

select pg_temp.app('velho', format($$insert into public.consentimento_ia (user_id, permitido, versao, texto_lido) values (%L, true, '2026-11-28', '2027-01-01')$$, pg_temp.id('velho'))) as v1 \gset
select t.verdade('T4 a direct write cannot claim a version nor a text', :'v1' = 'ok' and not pg_temp.servidor('velho') and pg_temp.texto('velho') = '-');
select pg_temp.app('velho', $$select public.responder_consentimento_ia(true, '2027-01-01')$$) as v2 \gset
select pg_temp.app('velho', format($$update public.consentimento_ia set permitido = false where user_id = %L$$, pg_temp.id('velho'))) as v3 \gset
select pg_temp.app('velho', format($$update public.consentimento_ia set permitido = true, texto_lido = '2027-01-01' where user_id = %L$$, pg_temp.id('velho'))) as v4 \gset
select t.verdade('T5 turned off and on again by a direct write: not released', :'v2' = 'ok' and :'v3' = 'ok' and :'v4' = 'ok' and not pg_temp.servidor('velho') and pg_temp.texto('velho') = '-');

select pg_temp.app('loja', $$select public.responder_consentimento_ia(true, '2027-06-01')$$) as l2 \gset
select t.verdade('T6 a text nobody listed is not translated: recorded, releases nothing', :'l2' = 'ok' and not pg_temp.servidor('loja') and pg_temp.texto('loja') = '2027-06-01');

select t.verdade('T7 the history keeps version and text of each answer',
  (select string_agg(permitido || ':' || coalesce(versao, '-') || ':' || coalesce(texto_lido, '-'), ' > ' order by id) from public.consentimento_ia_historico where user_id = pg_temp.id('novo'))
  = 'true:2026-11-28:2027-01-01 > false:2026-11-28:2027-01-01');
select t.verdade('T8 the RPC still refuses who is not signed in', t.erro($$select public.responder_consentimento_ia(true, '2027-01-01')$$, 'anon') like '42501|%');
