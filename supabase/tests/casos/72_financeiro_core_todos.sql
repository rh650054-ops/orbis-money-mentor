-- VANT Financial Core for every account (Rick, 29/11/2026): the release and its rollback.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('todos-' || p)::uuid $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['velho','onda']) x on conflict do nothing;
insert into public.financeiro_core_contas (user_id, observacao) values (pg_temp.u('onda'), 'onda 1 E4-E7, 29/11, 48h');
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p'), pg_temp.u('velho'), 'Cremo', 5, 20, 10);
\ir ../../migrations/20261129280000_financeiro_core_todos.sql
select t.verdade('A1 every account is released; a wave-1 account keeps its own note',
  exists (select 1 from public.financeiro_core_contas where user_id = pg_temp.u('velho') and observacao = 'todos, 29/11')
  and exists (select 1 from public.financeiro_core_contas where user_id = pg_temp.u('onda') and observacao like 'onda 1%'));
select t.verdade('A2 its products start the stock cost from today''s cost, marked estimated',
  (select custo_estoque = 5 and custo_estoque_origem = 'inicial_estimado' from public.products where id = pg_temp.u('p')));
insert into auth.users (id) values (pg_temp.u('novo'));
insert into public.profiles (user_id) values (pg_temp.u('novo'));
select t.verdade('A3 a new sign-up is released when its profile is created',
  exists (select 1 from public.financeiro_core_contas where user_id = pg_temp.u('novo') and observacao = 'novo cadastro'));
insert into public.profiles (user_id) values (pg_temp.u('sem-usuario'));
select t.verdade('A4 the release never blocks a profile insert (no auth user: profile created, no release)',
  exists (select 1 from public.profiles where user_id = pg_temp.u('sem-usuario'))
  and not exists (select 1 from public.financeiro_core_contas where user_id = pg_temp.u('sem-usuario')));
drop trigger if exists profiles_financeiro_core on public.profiles;
delete from public.financeiro_core_contas where observacao in ('todos, 29/11', 'novo cadastro');
select t.verdade('B1 rollback: back to the wave-1 list only',
  (select count(*) from public.financeiro_core_contas where user_id in (pg_temp.u('velho'), pg_temp.u('novo'), pg_temp.u('onda'))) = 1);
