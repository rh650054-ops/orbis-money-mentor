-- The whole start (27/12/2026): notices on every free day, "ainda não sei", the summary, the extra day
-- (once, only for whoever never sold) and the ranking race. Fictional data.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create table if not exists public.contas_teste (user_id uuid primary key, criado_em timestamptz default now());
create table if not exists public.personal_expenses (id uuid primary key default gen_random_uuid(), user_id uuid, category text, name text, amount numeric, type text, date date);
alter table auth.users add column if not exists created_at timestamptz default now();
alter table public.profiles add column if not exists trial_start date, add column if not exists trial_end date,
  add column if not exists trial_started_at timestamptz default now(), add column if not exists is_trial_active boolean,
  add column if not exists plan_status text, add column if not exists is_demo boolean, add column if not exists billing_exempt boolean,
  add column if not exists subscription_id text;
\ir ../../migrations/20261226100000_comeco_dia_marcado.sql
\ir ../../migrations/20261227160000_comeco_fluxo_completo.sql
\ir ../../migrations/20261227193000_comeco_chave_com_where.sql
\ir ../../migrations/20261229220000_corrida_igual_ao_ranking.sql

-- the API of the database refuses an UPDATE without WHERE; this test bank does not, so the text is checked
select t.igual('começo: nenhum update sem where', count(*), 0)
  from pg_proc p cross join lateral regexp_matches(p.prosrc, 'update\s+public\.[^;]+', 'gi') m
 where p.pronamespace = 'public'::regnamespace and (p.proname ~ '^_?comeco' or p.proname = 'ranking_corrida') and m[1] !~* '\mwhere\M';
select t.verdade('chave do aviso: a primeira fica guardada', public.comeco_chave_do_aviso('{"d":"um"}', 'publica-um') ->> 'd' = 'um');
select t.verdade('chave do aviso: a segunda não troca', public.comeco_chave_do_aviso('{"d":"dois"}', 'publica-dois') ->> 'd' = 'um'
  and (select vapid_publica from public.comeco_config) = 'publica-um');

create temp table f (k text primary key, id uuid);
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.novo(p text, p_dias int default 0) returns void language plpgsql as $$
declare u uuid := t.vendedor(p); begin
  insert into f values (p, u);
  perform set_config('request.jwt.claim.role', 'service_role', false);
  update auth.users set created_at = now() - make_interval(days => p_dias) where id = u;
  update public.profiles set trial_start = t.dia(p_dias), trial_end = t.dia(p_dias) + 3, plan_status = 'trial', is_trial_active = true,
    trial_started_at = now() - make_interval(days => p_dias) where user_id = u;
end $$;
create or replace function pg_temp.erro(p text, s text) returns text language plpgsql as $$ begin
  perform set_config('request.jwt.claim.role', 'authenticated', false); return t.erro(s, 'authenticated', pg_temp.id(p)); end $$;
create or replace function pg_temp.vendeu(p text, p_dias int, p_valor numeric) returns void language sql as $$
  insert into public.daily_sales (user_id, date, total_profit) values (pg_temp.id(p), t.dia(p_dias), p_valor);
  insert into public.defcon_sales (user_id, amount, method, created_at) values (pg_temp.id(p), p_valor, 'pix', t.hora(p_dias, '11:30')) $$;

-- switched off: nothing exists for the app
select pg_temp.novo('antes');
select t.logar(pg_temp.id('antes'));
select t.verdade('desligado: sem resumo', public.comeco_resumo() is null);
select t.verdade('desligado: sem corrida', public.ranking_corrida() is null);
select t.verdade('desligado: conta não é do começo novo', not (public.comeco_estado() ->> 'novo')::boolean);
update public.comeco_config set ligado = true, ranking_animado = true, desde = now() - interval '20 days';

-- sell now: keeps sign-up + 3 and the hour
select pg_temp.novo('agora');
select t.verdade('vender agora', pg_temp.erro('agora', 'select public.comeco_agora(9)') = 'ok');
select t.igual('vender agora: teste continua cadastro + 3', (select trial_end - t.dia(0) from public.profiles where user_id = pg_temp.id('agora')), 3);
select t.logar(pg_temp.id('agora'));
select t.verdade('vender agora: dia de hoje guardado', (public.comeco_estado() -> 'combinado' ->> 'dia')::date = t.dia(0));

-- notices of a day marked 3 days ahead: eve, hour, reminder, the other free days, and after the test
select pg_temp.novo('bia');
select pg_temp.erro('bia', format('select public.comeco_marcar(%L::date, 9)', t.dia(-3)));
select pg_temp.erro('bia', 'select public.comeco_guardar_aviso(''https://web.push.apple.com/bia'')');
create or replace function pg_temp.chama(p_dia int, p_hhmm text) returns bigint language sql as $$ select count(*) from public.comeco_avisos_pegar(t.hora(-p_dia, p_hhmm)) $$;
select t.igual('dois dias antes às 19h: nada', pg_temp.chama(1, '19:00'), 0);
select t.igual('véspera às 19h: avisa', pg_temp.chama(2, '19:00'), 1);
select t.igual('véspera às 19:05: não repete', pg_temp.chama(2, '19:05'), 0);
select t.igual('no dia às 9h: avisa', pg_temp.chama(3, '09:00'), 1);
select t.igual('no dia às 10h: um lembrete', pg_temp.chama(3, '10:00'), 1);
select t.igual('dia seguinte às 9h: avisa', pg_temp.chama(4, '09:02'), 1);
select t.igual('dia seguinte às 10h: sem lembrete', pg_temp.chama(4, '10:00'), 0);
insert into public.challenge_sessions (user_id, date, daily_goal) values (pg_temp.id('bia'), t.dia(-5), 250);
select t.igual('último dia, já começou o Foco: não avisa', pg_temp.chama(5, '09:00'), 0);
select t.igual('no dia seguinte ao fim: silêncio', pg_temp.chama(6, '09:00'), 0);
select t.igual('3 dias depois do fim: um aviso', pg_temp.chama(8, '09:00') + pg_temp.chama(8, '10:30'), 1);
select t.igual('depois disso: silêncio', pg_temp.chama(9, '09:00') + pg_temp.chama(11, '09:00'), 0);
update public.comeco_combinados set avisado_em = null;
select set_config('request.jwt.claim.role', 'service_role', false);
update public.profiles set plan_status = 'active' where user_id = pg_temp.id('bia');
select t.igual('quem assinou não recebe', pg_temp.chama(3, '09:00') + pg_temp.chama(8, '09:00'), 0);

-- "ainda não sei"
select pg_temp.novo('duda');
select t.verdade('ainda não sei: pergunta amanhã', pg_temp.erro('duda', 'select public.comeco_perguntar(''amanha'', 9)') = 'ok');
select pg_temp.erro('duda', 'select public.comeco_guardar_aviso(''https://web.push.apple.com/duda'')');
select t.logar(pg_temp.id('duda'));
select t.verdade('ainda não sei: continua podendo marcar, sem combinado', (public.comeco_estado() ->> 'pode_marcar')::boolean and public.comeco_estado() -> 'combinado' = 'null'::jsonb);
select t.igual('pergunta amanhã às 19h, uma vez', pg_temp.chama(1, '18:59') * 10 + pg_temp.chama(1, '19:00') + pg_temp.chama(1, '19:10'), 1);
select t.verdade('depois marca normalmente', pg_temp.erro('duda', format('select public.comeco_marcar(%L::date, 8)', t.dia(-2))) = 'ok');
select t.igual('fim de semana cai num sábado', extract(dow from (t.dia(0) + (6 - extract(dow from t.dia(0))::int + 6) % 7 + 1)), 6);
select t.verdade('quando inválido', pg_temp.erro('duda', 'select public.comeco_perguntar(''natal'', 9)') like '%dia_ou_hora_invalido%');

-- summary: two days sold, costs, best hour
select pg_temp.novo('caio', 2);
select pg_temp.vendeu('caio', 1, 170), pg_temp.vendeu('caio', 0, 210);
insert into public.personal_expenses (user_id, category, name, amount, type, date) values (pg_temp.id('caio'), 'Alimentação', 'Comida', 40, 'variable', t.dia(1)), (pg_temp.id('caio'), 'Transporte', 'Transporte', 50, 'variable', t.dia(0));
select t.logar(pg_temp.id('caio'));
select t.igual('resumo: dias vendidos', (public.comeco_resumo() ->> 'dias_vendidos')::numeric, 2);
select t.igual('resumo: vendido', (public.comeco_resumo() ->> 'vendido')::numeric, 380);
select t.igual('resumo: gasto', (public.comeco_resumo() ->> 'gasto')::numeric, 90);
select t.igual('resumo: gasto de hoje', (public.comeco_resumo() ->> 'gasto_hoje')::numeric, 50);
select t.igual('resumo: vendas no Pix', (public.comeco_resumo() ->> 'no_pix')::numeric, 2);
select t.igual('resumo: hora de Brasília', (public.comeco_resumo() -> 'horas' -> 0 ->> 'hora')::numeric, 11);

-- the extra day
create or replace function pg_temp.fim(p text) returns int language sql as $$ select trial_end - t.dia(0) from public.profiles where user_id = pg_temp.id(p) $$;
select pg_temp.novo('eva', 5), pg_temp.novo('gil', 5);
select pg_temp.vendeu('gil', 4, 50);
select t.verdade('dia extra: ainda em teste não ganha', pg_temp.erro('agora', 'select public.comeco_dia_extra(9)') like '%fora_da_regra%');
select t.verdade('dia extra: quem vendeu não ganha', pg_temp.erro('gil', 'select public.comeco_dia_extra(9)') like '%fora_da_regra%');
select t.logar(pg_temp.id('eva'));
select t.verdade('dia extra: a tela sabe que pode', (public.comeco_resumo() ->> 'pode_dia_extra')::boolean);
select t.verdade('dia extra: quem nunca vendeu ganha', pg_temp.erro('eva', 'select public.comeco_dia_extra(8)') = 'ok');
select t.igual('dia extra: vale até amanhã', pg_temp.fim('eva'), 1);
select t.verdade('dia extra: acesso volta', (select plan_status = 'trial' and is_trial_active from public.profiles where user_id = pg_temp.id('eva')));
select t.verdade('depois do dia extra, o papel da pessoa volta', auth.role() = 'authenticated');
select t.verdade('dia extra: não repete no mesmo dia', pg_temp.erro('eva', 'select public.comeco_dia_extra(8)') like '%fora_da_regra%');
select set_config('request.jwt.claim.role', 'service_role', false);
update public.profiles set trial_end = t.dia(1), plan_status = 'expired' where user_id = pg_temp.id('eva');
select t.verdade('dia extra: nem depois que ele acaba', pg_temp.erro('eva', 'select public.comeco_dia_extra(8)') like '%fora_da_regra%');
select t.verdade('dia extra: a pessoa não apaga o uso', pg_temp.erro('eva', 'delete from public.comeco_dia_extra_usado') like '%permission denied%');
select pg_temp.novo('ex', 9);
update public.profiles set plan_status = 'expired', subscription_id = 'x' where user_id = pg_temp.id('ex');
select t.verdade('dia extra: ex-assinante não ganha', pg_temp.erro('ex', 'select public.comeco_dia_extra(8)') like '%fora_da_regra%');

-- the race (alone in the ranking: since 02/01/2027 the sales above already put their sellers in)
delete from public.leaderboard_stats where mes_referencia is not null;
create or replace function pg_temp.rank(p text, p_total numeric) returns void language sql as $$
  insert into public.leaderboard_stats (user_id, nome_usuario, mes_referencia, faturamento_total_mes, dias_trabalhados_mes)
  values (pg_temp.id(p), p, to_char(t.dia(0), 'YYYY-MM'), p_total, 1)
  on conflict (user_id, mes_referencia) do update set faturamento_total_mes = excluded.faturamento_total_mes $$;
select pg_temp.novo('r' || n), pg_temp.rank('r' || n, n * 100) from generate_series(1, 9) n;  -- r9 = 1st, r1 = 9th
select pg_temp.novo('lia'), pg_temp.rank('lia', 350), pg_temp.vendeu('lia', 0, 350);
select t.logar(pg_temp.id('lia'));
create temp table c1 as select public.ranking_corrida() as j;
select t.igual('corrida: começa do último lugar', (j ->> 'antes')::numeric, 10) from c1;
select t.igual('corrida: chega em 7º', (j ->> 'depois')::numeric, 7) from c1;
select t.igual('corrida: a pessoa não aparece na própria lista', (select count(*) from jsonb_array_elements(j -> 'pessoas') x where x ->> 'nome' = 'lia'), 0) from c1;
select t.igual('corrida: quem foi ultrapassado vem na lista', (select count(*) from jsonb_array_elements(j -> 'pessoas') x where (x ->> 'lugar')::int between 8 and 10), 3) from c1;
select t.igual('corrida igual ao ranking: selo e última vez no DEFCON de cada um', (select count(*) from jsonb_array_elements(j -> 'pessoas') x where x ? 'verificado' and x ? 'visto'), jsonb_array_length(j -> 'pessoas')) from c1;
select t.verdade('corrida igual ao ranking: selo da própria pessoa', (j ->> 'verificado')::boolean = (select coalesce(verificado, false) from public.public_profiles where user_id = pg_temp.id('lia'))) from c1;
select pg_temp.rank('lia', 550);
select t.igual('fechou de novo no mesmo dia: parte do mesmo lugar', (public.ranking_corrida() ->> 'antes')::numeric, 10);
update public.ranking_fechamentos set dia = dia - 1 where user_id = pg_temp.id('lia') and extract(day from t.dia(0)) > 1;
delete from public.ranking_fechamentos where user_id = pg_temp.id('lia') and dia = t.dia(0);
select pg_temp.rank('r1', 5000), pg_temp.rank('r2', 5000);
select t.igual('passaram a pessoa: desce de onde estava', (public.ranking_corrida() ->> 'depois')::numeric, 7);
select t.igual('passaram a pessoa: partiu do fechamento de ontem', (public.ranking_corrida() ->> 'antes')::numeric, case when extract(day from t.dia(0)) > 1 then 5 else 10 end);  -- on the 1st: 200 without today, the 9 others above
select t.verdade('sem venda no mês: sem corrida', pg_temp.erro('eva', 'select public.ranking_corrida()') = 'ok');
select t.logar(pg_temp.id('eva'));
select t.verdade('sem venda no mês: nulo', public.ranking_corrida() is null);

-- way back
\ir ../../rollback/rollback_20261227160000_comeco_fluxo_completo.sql
select set_config('request.jwt.claim.role', 'service_role', false);
\ir ../../rollback/rollback_20261226100000_comeco_dia_marcado.sql
select t.verdade('volta completa: nada sobra', to_regclass('public.comeco_config') is null and to_regclass('public.ranking_fechamentos') is null and to_regproc('public.ranking_corrida') is null);
