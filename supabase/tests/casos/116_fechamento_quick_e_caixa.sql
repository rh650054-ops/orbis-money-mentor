-- The closing joined (02/01/2027): VANT Quick sales with no form and no flavour, then the cash and the box. Fictional data.
\set ON_ERROR_STOP on
create or replace function pg_temp.u() returns uuid language sql immutable as $$ select md5('u116')::uuid $$;
create or replace function pg_temp.id(p text) returns uuid language sql immutable as $$ select md5('id116-' || p)::uuid $$;
create or replace function pg_temp.est(p text) returns numeric language sql as $$ select stock_quantity from public.products where id = pg_temp.id(p) $$;
create or replace function pg_temp.esperar() returns void language sql as $$ update public.vant_quick_credenciais set ultimo_uso_em = now() - interval '5 seconds' $$;
create table if not exists public.competitions (id uuid primary key default gen_random_uuid(), starts_at timestamptz, ends_at timestamptz, status text);
create table if not exists public.competition_participants (id uuid primary key default gen_random_uuid(), competition_id uuid, user_id uuid);
update public.defcon_persistencia_config set marcar_novas = true, vant_quick = true;
insert into auth.users (id) values (pg_temp.u()) on conflict do nothing;
insert into public.defcon_persistencia_contas (user_id) values (pg_temp.u());
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity, controla_estoque) values
  (pg_temp.id('mara'), pg_temp.u(), 'Maracujá', 5, 20, 30, true), (pg_temp.id('mora'), pg_temp.u(), 'Morango', 6, 20, 24, true);
insert into public.product_price_tiers (user_id, product_id, qty, price) values (pg_temp.u(), pg_temp.id('mara'), 2, 35), (pg_temp.u(), pg_temp.id('mora'), 2, 35);
insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial) values
  (pg_temp.u(), t.dia(0), pg_temp.id('mara'), 'Maracujá', 10), (pg_temp.u(), t.dia(0), pg_temp.id('mora'), 'Morango', 10);
create or replace function pg_temp.abrir() returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid(); sid uuid;
begin
  insert into public.daily_goal_plans (id, user_id, date, daily_goal, work_hours, mood, hourly_goal) values (v, pg_temp.u(), t.dia(0), 500, 1, 'normal', 500);
  insert into public.hourly_goal_blocks (plan_id, user_id, hour_index, hour_label, target_amount, timer_status, timer_started_at) values (v, pg_temp.u(), 0, '8h', 500, 'running', now() - interval '5 minutes');
  insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks, current_block_index) values (pg_temp.u(), t.dia(0), 500, 'active', 1, 0) returning id into sid;
  return sid;
end $$;
select pg_temp.abrir() as s \gset
select t.logar(pg_temp.u());
select public.vant_quick_emitir('iphone-116-00001') ->> 'token' as tk \gset
reset role;

select public.vant_quick_opcoes(pg_temp.u()) as o \gset
select t.verdade('A1 two flavours in the box, two buttons: 1 for R$ 20 and 2 for R$ 35',
  jsonb_array_length(:'o'::jsonb) = 2 and (:'o'::jsonb -> 0 ->> 'valor')::numeric = 20 and (:'o'::jsonb -> 1 ->> 'valor')::numeric = 35
  and :'o'::jsonb -> 0 ->> 'rotulo' = '1 unidade' and :'o'::jsonb -> 1 ->> 'rotulo' = '2 unidades');
select :'o'::jsonb -> 0 ->> 'id' as um, :'o'::jsonb -> 1 ->> 'id' as dois \gset
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('q1'), 'widget', :'um', 20) ->> 'ok' as a \gset
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('q2'), 'atividade', :'dois', 35) ->> 'ok' as b \gset
select pg_temp.esperar(); select public.vant_quick_executar(:'tk', 'venda', pg_temp.id('q3'), 'widget', :'dois', 35) ->> 'ok' as c \gset
select t.verdade('A2 the buttons drawn in the morning keep working after the sales changed which flavour has more left', :'a'::boolean and :'b'::boolean and :'c'::boolean);
-- an installed iPhone with no signal: it kept the sale with the product and the form it knew
select public.vant_quick_sincronizar(:'tk', pg_temp.id('off'), 'widget', now() - interval '1 minute', 20, 'dinheiro', pg_temp.id('mora'), 1, :'s'::uuid, 0, :'um') ->> 'ok' as d \gset
select t.verdade('A3 a sale kept offline by an installed app goes in, with the form open', :'d'::boolean
  and exists (select 1 from public.defcon_sales where id = pg_temp.id('off') and forma_aberta and method = 'pix'));
select t.igual('A4 6 units left the stock in total, whatever the flavour (54 - 6)', pg_temp.est('mara') + pg_temp.est('mora'), 48);

select t.logar(pg_temp.u());
select (public.mercadoria_contagem_do_dia(t.dia(0)) ->> 'lancadas')::numeric as n \gset
select t.igual('B1 the box knows the 6 units of VANT Quick', :n, 6);
select public.mercadoria_contagem_salvar(t.dia(0), jsonb_build_array(
  jsonb_build_object('product_id', pg_temp.id('mara'), 'variant_id', null, 'levou', 10, 'voltou', 5),
  jsonb_build_object('product_id', pg_temp.id('mora'), 'variant_id', null, 'levou', 10, 'voltou', 9)));
reset role;
select t.verdade('B2 5 Maracujá and 1 Morango left: 25 and 23', pg_temp.est('mara') = 25 and pg_temp.est('mora') = 23);
select t.igual('B3 counting the box does not answer the cash: R$ 110 still with no form', public.quick_sem_forma(pg_temp.u(), t.dia(0)), 110);
select t.igual('B4 ...nor changes what was sold', (select total_sold from public.challenge_sessions where id = :'s'::uuid), 110);
update public.daily_sales set dinheiro_informado = 40 where user_id = pg_temp.u() and date = t.dia(0);
select t.verdade('B5 typing the cash closes the question and leaves the box as counted',
  public.quick_sem_forma(pg_temp.u(), t.dia(0)) = 0 and pg_temp.est('mara') = 25 and pg_temp.est('mora') = 23);
-- a VANT Quick sale undone, and one that only arrives after the count
select t.logar(pg_temp.u());
select public.defcon_lancar(pg_temp.id('q1'), 'apagar_venda', :'s'::uuid, 0);
reset role;
select public.vant_quick_sincronizar(:'tk', pg_temp.id('off2'), 'widget', now() - interval '1 minute', 35, null, pg_temp.id('mara'), 2, :'s'::uuid, 0, :'dois') ->> 'ok' as e \gset
select t.verdade('C1 a sale undone and a late offline one after the count: what was counted stays true',
  :'e'::boolean and pg_temp.est('mara') = 25 and pg_temp.est('mora') = 23);
