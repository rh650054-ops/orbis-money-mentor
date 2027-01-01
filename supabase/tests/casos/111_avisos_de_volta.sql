-- VANT calls back the subscriber who stopped selling: 3rd and 7th working day, at most twice per pause
-- (01/01/2027). Fictional data. Off by default.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create table if not exists public.contas_teste (user_id uuid primary key, criado_em timestamptz default now());
alter table auth.users add column if not exists created_at timestamptz default now();
alter table public.profiles add column if not exists trial_start date, add column if not exists trial_end date,
  add column if not exists trial_started_at timestamptz default now(), add column if not exists is_trial_active boolean,
  add column if not exists plan_status text, add column if not exists is_demo boolean, add column if not exists billing_exempt boolean,
  add column if not exists working_days text[];
create table if not exists public.objetivos_lucro (
  id uuid primary key default gen_random_uuid(), user_id uuid not null, alvo numeric not null, inicio date not null, fim date not null,
  dias_trabalho int not null, status text not null default 'ativo', criado_em timestamptz not null default now(), plano jsonb);
create or replace function public.vant_recursos_pro(p_user uuid default null) returns boolean language sql stable as $$ select public.orbis_pro_ativo(p_user) $$;
\ir ../../migrations/20261105100000_constancia_historico_nao_perde.sql
\ir ../../migrations/20261226100000_comeco_dia_marcado.sql
\ir ../../migrations/20270102100000_avisos_de_volta.sql

select t.igual('volta: nenhum update sem where', count(*), 0)
  from pg_proc p cross join lateral regexp_matches(p.prosrc, 'update\s+public\.[^;]+', 'gi') m
 where p.pronamespace = 'public'::regnamespace and (p.proname ~ '^_?volta' or p.proname = 'comeco_aviso_morto') and m[1] !~* '\mwhere\M';

create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
-- a subscriber who works every day and sold for the last time N days ago, always starting at 10h
create or replace function pg_temp.novo(p text, p_atras int, p_pro boolean default true, p_plano text default 'active') returns void language plpgsql as $$
declare u uuid := t.vendedor(p, 12, p_pro); i int; begin
  insert into f values (p, u);
  perform set_config('request.jwt.claim.role', 'service_role', false);
  update public.profiles set plan_status = p_plano where user_id = u;
  for i in p_atras .. p_atras + 2 loop
    insert into public.daily_sales (user_id, date, total_profit) values (u, t.dia(i), 200);
    insert into public.defcon_sales (user_id, amount, method, created_at) values (u, 50, 'pix', t.hora(i, '10:20')), (u, 150, 'pix', t.hora(i, '17:10'));
  end loop;
end $$;
create or replace function pg_temp.erro(p text, s text) returns text language plpgsql as $$ begin
  perform set_config('request.jwt.claim.role', 'authenticated', false); return t.erro(s, 'authenticated', pg_temp.id(p)); end $$;
create or replace function pg_temp.ve(p text) returns jsonb language plpgsql as $$ begin perform t.logar(pg_temp.id(p)); return public.volta_estado(); end $$;
create or replace function pg_temp.liga(p text) returns text language sql as $$ select pg_temp.erro(p, format('select public.volta_ligar(true, %L)', 'https://fcm.googleapis.com/' || p)) $$;
-- is this person called at a given hour, N days from today? (the others stay out of the round)
create or replace function pg_temp.chama(p text, p_mais int, p_hhmm text default '10:00') returns bigint language plpgsql as $$
declare n bigint; begin
  create temp table guarda as select user_id, ligado from public.volta_avisos where user_id <> pg_temp.id(p);
  update public.volta_avisos v set ligado = false from guarda g where g.user_id = v.user_id;
  select count(*) into n from public.volta_avisos_pegar(t.hora(-p_mais, p_hhmm));
  update public.volta_avisos v set ligado = g.ligado from guarda g where g.user_id = v.user_id;
  drop table guarda; return n; end $$;
create or replace function pg_temp.responde(p text, r text, p_mais int default null, h int default null) returns text language sql as $$
  select pg_temp.erro(p, format('select public.volta_responder(%L, %L::date, %L::int)', r, case when p_mais is not null then t.dia(-p_mais) end, h)) $$;

-- switched off: nothing exists for anybody
select pg_temp.novo('ana', 0);
select t.verdade('desligado: a tela não recebe nada', pg_temp.ve('ana') is null);
select t.verdade('desligado: não responde', pg_temp.responde('ana', 'parada') like '%fora_da_regra%');
update public.comeco_config set avisos_de_volta = true;

-- who is in
select pg_temp.novo('teste', 4, true, 'trial'), pg_temp.novo('vencida', 4, true, 'expired');
insert into f values ('nunca', t.vendedor('nunca')); update public.profiles set plan_status = 'active' where user_id = pg_temp.id('nunca');
select t.verdade('em teste: fica com os avisos do começo', pg_temp.ve('teste') is null);
select t.verdade('assinatura vencida: fora', pg_temp.ve('vencida') is null);
select t.verdade('nunca vendeu: fora', pg_temp.ve('nunca') is null);
select t.verdade('tabela fechada pro app', pg_temp.erro('ana', 'select * from public.volta_avisos') like '%permission denied%');
select t.verdade('lista de quem chamar fechada pro app', pg_temp.erro('ana', 'select * from public.volta_avisos_pegar()') like '%permission denied%');
select t.verdade('sem login: fechado', t.erro('select public.volta_estado()', 'anon', null) like '%permission denied%');
select t.verdade('endereço só de Apple/Google/Mozilla', pg_temp.erro('ana', 'select public.volta_ligar(true, ''https://push.apple.com.evil.test/a'')') like '%endereco_invalido%');

-- two calls: 3rd and 7th working day, at the person's hour, once each
select t.verdade('vendeu hoje: parado zero', (pg_temp.ve('ana') ->> 'parado')::int = 0);
select t.verdade('hora de costume: 10h', (pg_temp.ve('ana') ->> 'hora')::int = 10);
select t.igual('sem aceitar o aviso: ninguém é chamado', pg_temp.chama('ana', 3), 0);
select t.verdade('aceitou o aviso', pg_temp.liga('ana') = 'ok' and (pg_temp.ve('ana') ->> 'tem_aviso')::boolean);
select t.igual('1º e 2º dia: nada', pg_temp.chama('ana', 1) + pg_temp.chama('ana', 2), 0);
select t.igual('3º dia às 9:59: nada', pg_temp.chama('ana', 3, '09:59'), 0);
select t.igual('3º dia às 10h: chama', pg_temp.chama('ana', 3), 1);
select t.igual('5 min depois: não repete', pg_temp.chama('ana', 3, '10:05'), 0);
select t.igual('4º, 5º e 6º dia: nada', pg_temp.chama('ana', 4) + pg_temp.chama('ana', 5) + pg_temp.chama('ana', 6), 0);
select t.igual('7º dia: o último', pg_temp.chama('ana', 7), 1);
select t.igual('do 8º ao 40º dia: silêncio', (select sum(pg_temp.chama('ana', n)) from generate_series(8, 40) n), 0);

-- a day off never counts
select pg_temp.novo('folga', 0), pg_temp.liga('folga');
update public.profiles set working_days = array(select lower(trim(to_char(t.dia(-n), 'day'))) from unnest(array[1, 4, 5, 6]) n) where user_id = pg_temp.id('folga');
select t.igual('folga não conta: no 3º dia corrido não chama', pg_temp.chama('folga', 3), 0);
select t.igual('folga não conta: chama no 3º dia de trabalho (5 dias corridos)', pg_temp.chama('folga', 5), 1);
select t.verdade('a agenda oferece só dia de trabalho', (select count(*) = 6 and bool_and(public.constancia_dia_trabalho(pg_temp.id('folga'), d::date))
  from jsonb_array_elements_text(pg_temp.ve('folga') -> 'dias') d));

-- turning it on never calls whoever stopped long ago
select pg_temp.novo('antiga', 12), pg_temp.liga('antiga');
select t.igual('parada há 12 dias: não é chamada', pg_temp.chama('antiga', 0) + pg_temp.chama('antiga', 1) + pg_temp.chama('antiga', 2), 0);
select t.verdade('mas vê o cartão no Início', (pg_temp.ve('antiga') ->> 'parado')::int = 12);

-- "dei uma parada": nothing more, until the next sale
select pg_temp.novo('pausa', 0), pg_temp.liga('pausa');
select t.verdade('deu uma parada', pg_temp.responde('pausa', 'parada') = 'ok' and (pg_temp.ve('pausa') ->> 'parada')::boolean);
select t.igual('parada: nenhum aviso em 30 dias', (select sum(pg_temp.chama('pausa', n)) from generate_series(1, 30) n), 0);
select t.verdade('pode voltar atrás', pg_temp.responde('pausa', 'limpar') = 'ok' and not (pg_temp.ve('pausa') ->> 'parada')::boolean);
select t.verdade('parada de novo', pg_temp.responde('pausa', 'parada') = 'ok');
update public.daily_sales set date = date - 20 where user_id = pg_temp.id('pausa');
update public.defcon_sales set created_at = created_at - interval '20 days' where user_id = pg_temp.id('pausa');
update public.volta_avisos set pausa = t.dia(20) where user_id = pg_temp.id('pausa');
select t.verdade('20 dias parada: continua em silêncio', (pg_temp.ve('pausa') ->> 'parada')::boolean);
insert into public.defcon_sales (user_id, amount, method, created_at) values (pg_temp.id('pausa'), 20, 'pix', t.hora(0, '00:01'));
select t.verdade('vendeu: tudo volta sozinho', not (pg_temp.ve('pausa') ->> 'parada')::boolean and (pg_temp.ve('pausa') ->> 'parado')::int = 0);
select t.igual('e volta a ser chamada na próxima pausa', pg_temp.chama('pausa', 3), 1);

-- a marked day: silence until it, one call on it
select pg_temp.novo('marca', 1), pg_temp.liga('marca');
select t.verdade('não marca hoje nem ontem', pg_temp.responde('marca', 'dia', 0, 9) like '%invalido%' and pg_temp.responde('marca', 'dia', -1, 9) like '%invalido%');
select t.verdade('não marca sem hora, às 3h, nem daqui a 31 dias', pg_temp.responde('marca', 'dia', 2) like '%invalido%' and pg_temp.responde('marca', 'dia', 2, 3) like '%invalido%' and pg_temp.responde('marca', 'dia', 31, 9) like '%invalido%');
select t.verdade('marcou daqui a 4 dias às 9h', pg_temp.responde('marca', 'dia', 4, 9) = 'ok' and pg_temp.ve('marca') -> 'volta' ->> 'hora' = '9');
select t.igual('3º dia (amanhã depois): em silêncio', pg_temp.chama('marca', 1) + pg_temp.chama('marca', 2) + pg_temp.chama('marca', 3), 0);
select t.igual('no dia marcado, às 9h: chama', pg_temp.chama('marca', 4, '09:00'), 1);
select t.igual('no dia marcado: uma vez só', pg_temp.chama('marca', 4, '09:05') + pg_temp.chama('marca', 4, '10:00'), 0);
select t.igual('não voltou: no 7º dia, o último', pg_temp.chama('marca', 6), 1);

-- never on a day that already started, never after two hours, and the switch
select pg_temp.novo('foco', 2), pg_temp.liga('foco');
insert into public.challenge_sessions (user_id, date, daily_goal) values (pg_temp.id('foco'), t.dia(-1), 200);
select t.igual('já abriu o Foco: não chama', pg_temp.chama('foco', 1), 0);
delete from public.challenge_sessions where user_id = pg_temp.id('foco');
select t.igual('atrasou mais de 2h: não chama', pg_temp.chama('foco', 1, '12:00'), 0);
select t.verdade('desligou em Configurações', pg_temp.erro('foco', 'select public.volta_ligar(false)') = 'ok' and not (pg_temp.ve('foco') ->> 'tem_aviso')::boolean);
select t.igual('desligado: não chama', pg_temp.chama('foco', 1), 0);
select t.verdade('ligou de novo, no mesmo aparelho', pg_temp.erro('foco', 'select public.volta_ligar(true)') = 'ok' and (pg_temp.ve('foco') ->> 'tem_aviso')::boolean);
select public.comeco_aviso_morto(pg_temp.id('foco'));
select t.verdade('celular que desligou o aviso sai da lista', not (pg_temp.ve('foco') ->> 'tem_aviso')::boolean);

-- whoever accepted the notice in the start and then subscribed does not have to accept again
select pg_temp.novo('doteste', 2);
insert into public.comeco_combinados (user_id, cadastro, dia, hora, push_endpoint) values (pg_temp.id('doteste'), t.dia(10), t.dia(9), 9, 'https://web.push.apple.com/x');
select t.verdade('aviso aceito no começo continua valendo', (pg_temp.ve('doteste') ->> 'tem_aviso')::boolean);
select t.igual('e é chamada no 3º dia', pg_temp.chama('doteste', 1), 1);

-- what is waiting: goods and best hour only on the Pro
select pg_temp.novo('rica', 7), pg_temp.novo('essencial', 7, false);
insert into public.products (user_id, name, sale_price, stock_quantity) select pg_temp.id(k), 'Mentos', 10, 46 from unnest(array['rica', 'essencial']) k;
insert into public.products (user_id, name, sale_price, stock_quantity, controla_estoque) values (pg_temp.id('rica'), 'Sem estoque', 10, 99, false);
select t.verdade('Pro: 46 Mentos, R$ 460', pg_temp.ve('rica') -> 'mercadoria' = '{"nome": "Mentos", "valor": 460.00, "unidades": 46}'::jsonb);
select t.verdade('Pro: melhor hora 17h', (pg_temp.ve('rica') ->> 'melhor_hora')::int = 17);
select t.verdade('Essencial: só o melhor dia', pg_temp.ve('essencial') -> 'mercadoria' = 'null'::jsonb and pg_temp.ve('essencial') ->> 'melhor_hora' is null
  and (pg_temp.ve('essencial') -> 'melhor_dia' ->> 'valor')::numeric = 200);

-- way back
select pg_temp.novo('fim', 2), pg_temp.liga('fim');
update public.comeco_config set avisos_de_volta = false;
select t.igual('desligou tudo: ninguém é chamado', pg_temp.chama('fim', 1), 0);
select set_config('request.jwt.claim.role', 'service_role', false);
\ir ../../rollback/rollback_20270102100000_avisos_de_volta.sql
select t.verdade('volta completa: nada sobra', to_regclass('public.volta_avisos') is null and to_regproc('public.volta_estado') is null and to_regproc('public.comeco_aviso_morto') is not null);
