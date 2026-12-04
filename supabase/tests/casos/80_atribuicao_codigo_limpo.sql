-- Attribution reads codes through ref_limpo (04/12/2026). Fictional data.
\set ON_ERROR_STOP on
\ir ../schema/11_parceiros.sql
-- history written BEFORE the cleaning triggers existed: an invisible character glued to the code
insert into public.parceiros (code, nome, tipo, comissao) values ('ALEFF59', 'Aleff', 'afiliado', 0), ('RICK5', 'Rick', 'influenciador', 6.5);
do $$
declare a uuid := t.vendedor('veio-link-invisivel'); b uuid := t.vendedor('veio-link-normal'); c uuid := t.vendedor('sem-origem');
begin
  update public.profiles set origem_ref = E'ALEFF59⁠' where user_id = a;
  update public.profiles set origem_ref = 'RICK5' where user_id = b;
end $$;
select t.verdade('V0 before: the invisible code matches no partner',
  not exists (select 1 from public.orbis_atribuicao o join public.profiles p using (user_id) where p.nickname = 'veio-link-invisivel'));
\ir ../../migrations/20261204130000_ref_afiliado_sem_invisivel.sql
\ir ../../migrations/20261204150000_atribuicao_codigo_limpo.sql
select t.verdade('V1 after: the sign-up made through the link is attributed to its partner, proof "link"',
  (select o.code = 'ALEFF59' and o.prova = 'link' from public.orbis_atribuicao o join public.profiles p using (user_id) where p.nickname = 'veio-link-invisivel'));
select t.verdade('V2 a normal code keeps its attribution',
  (select o.code = 'RICK5' and o.prova = 'link' from public.orbis_atribuicao o join public.profiles p using (user_id) where p.nickname = 'veio-link-normal'));
select t.verdade('V3 no origin stays without origin',
  not exists (select 1 from public.orbis_atribuicao o join public.profiles p using (user_id) where p.nickname = 'sem-origem'));
select t.verdade('V4 the stored profile is not rewritten (history untouched)',
  (select origem_ref = E'ALEFF59⁠' from public.profiles where nickname = 'veio-link-invisivel'));
select t.verdade('V5 the view keeps its columns',
  (select string_agg(column_name, ',' order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'orbis_atribuicao') = 'user_id,code,prova');
