-- Clã, step 1 (25/12/2026, Rick): 2 to 8 people, one clan each, the clan picks its days, one monthly
-- ranking by total sold. Also proves nobody reads another member's amount. Fictional data.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create table if not exists public.app_settings (key text primary key, value text not null, updated_at timestamptz not null default now());
create table if not exists public.community_bloqueios (quem uuid, bloqueado uuid, primary key (quem, bloqueado));
alter table public.profiles add column if not exists ranking_hidden boolean, add column if not exists ranking_oculto boolean;
\ir ../../migrations/20261225120000_cla_comeco.sql
\ir ../../migrations/20261225120000_cla_comeco.sql
\ir ../../migrations/20261225130000_cla_ao_vivo.sql

create temp table f (k text primary key, id uuid);
insert into f select k, t.vendedor(k) from unnest(array['alan', 'ciro', 'mario', 'zeca', 'leo', 'ana', 'beto', 'cida', 'duda', 'edu', 'fora', 'fraude']) k;
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.como(p text) returns void language sql as $$ select set_config('request.jwt.claim.sub', pg_temp.id(p)::text, false) $$;
create or replace function pg_temp.erro(p text, s text) returns text language sql as $$ select t.erro(s, 'authenticated', pg_temp.id(p)) $$;
create or replace function pg_temp.cache(p text, d date, v numeric) returns void language sql as $$
  insert into public.ranking_dia_cache (user_id, dia, valor) values (pg_temp.id(p), d, v) on conflict (user_id, dia) do update set valor = excluded.valor $$;
create or replace function pg_temp.cla(p text) returns uuid language sql as $$ select id from public.clas where nome = p $$;
-- back-date the stay, so past days can be tested
create or replace function pg_temp.desde(p text, d date) returns void language sql as $$ update public.cla_membros set entrou_em = d where user_id = pg_temp.id(p) and saiu_em is null $$;
\set brasao '{"forma":0,"simb":"aguia","cor":"verde","campo":"metade"}'

-- 1) the gate
select pg_temp.como('alan');
select t.verdade('desligado: a Home não recebe nada', public.cla_estado() is null);
select t.verdade('desligado: ninguém cria', pg_temp.erro('alan', format('select public.cla_criar(%L, %L)', 'Águias', :'brasao')) like '%não está aberto%');
insert into public.app_settings (key, value) values ('cla', 'teste');
select t.verdade('teste: quem não foi liberado não cria', pg_temp.erro('alan', format('select public.cla_criar(%L, %L)', 'Águias', :'brasao')) like '%não está aberto%');
insert into public.cla_liberados values (pg_temp.id('alan')), (pg_temp.id('ana'));
select t.verdade('teste: o liberado vê que pode criar', (public.cla_estado() ->> 'pode_criar')::boolean);

-- 2) create
select t.verdade('nome curto', pg_temp.erro('alan', format('select public.cla_criar(%L, %L)', 'ab', :'brasao')) like '%pelo menos 3%');
select t.verdade('nome com símbolo', pg_temp.erro('alan', format('select public.cla_criar(%L, %L)', '<b>oi</b>', :'brasao')) like '%só letras%');
select t.verdade('brasão inventado', pg_temp.erro('alan', format('select public.cla_criar(%L, %L)', 'Águias', '{"forma":9,"simb":"x","cor":"y","campo":"z"}')) like '%brasão%');
select pg_temp.como('alan');
select public.cla_criar('  Águias   do Farol ', :'brasao') \gset
select t.verdade('nome limpo e capitão', exists (select 1 from public.clas where nome = 'Águias do Farol' and capitao = pg_temp.id('alan')));
select t.verdade('um clã por pessoa', pg_temp.erro('alan', format('select public.cla_criar(%L, %L)', 'Outro clã', :'brasao')) like '%já está em um clã%');
select t.verdade('nome repetido', pg_temp.erro('ana', format('select public.cla_criar(%L, %L)', 'ÁGUIAS DO FAROL', :'brasao')) like '%já existe%');
select t.igual('sozinho ainda não entra no ranking', (select count(*) from public.cla_ranking()), 0);

-- 3) invite
select public.cla_convidar(pg_temp.id('ciro'));
select public.cla_convidar(pg_temp.id('ciro'));
select t.igual('chamar duas vezes vira um convite só', (select count(*) from public.cla_convites where user_id = pg_temp.id('ciro')), 1);
insert into public.community_bloqueios values (pg_temp.id('fora'), pg_temp.id('alan'));
select public.cla_convidar(pg_temp.id('fora'));
select t.igual('quem me bloqueou não recebe convite', (select count(*) from public.cla_convites where user_id = pg_temp.id('fora')), 0);
select pg_temp.como('ciro');
select t.verdade('ciro vê quem chamou', public.cla_estado() -> 'convites' -> 0 ->> 'por' = 'alan');
select t.verdade('ninguém responde o convite do outro', pg_temp.erro('ana', format('select public.cla_responder(%L, true)', public.cla_estado() -> 'convites' -> 0 ->> 'id')) like '%não vale mais%');
select pg_temp.como('ciro');
select public.cla_responder((public.cla_estado() -> 'convites' -> 0 ->> 'id')::uuid, true);
select t.igual('com 2, o clã existe no ranking', (select count(*) from public.cla_ranking()), 1);
select codigo as cod from public.clas where nome = 'Águias do Farol' \gset
select pg_temp.como(k), public.cla_entrar_codigo(:'cod') from unnest(array['mario', 'zeca', 'leo']) k;
select t.igual('entraram pelo link', (select count(*) from public.cla_membros where saiu_em is null), 5);
select t.verdade('link errado', pg_temp.erro('ana', 'select public.cla_entrar_codigo(''xxx'')') like '%não vale mais%');
select pg_temp.como(k), public.cla_entrar_codigo(:'cod') from unnest(array['beto', 'cida', 'duda']) k;
select t.verdade('o 9º não entra', pg_temp.erro('edu', format('select public.cla_entrar_codigo(%L)', :'cod')) like '%já tem 8%');
select pg_temp.como('alan'); select public.cla_remover(pg_temp.id(k)) from unnest(array['beto', 'cida', 'duda']) k;
select t.verdade('só o capitão tira alguém', pg_temp.erro('leo', format('select public.cla_remover(%L)', pg_temp.id('zeca'))) like '%só o capitão%');
select t.verdade('só o capitão muda o brasão', pg_temp.erro('leo', format('select public.cla_editar(%L, %L)', 'Novo nome', :'brasao')) like '%só o capitão%');

-- 4) the pact, on a closed week (last one): Mon..Fri = s .. s+4
select (date_trunc('week', t.dia(0))::date - 7) as s \gset
select pg_temp.desde(k, :'s'::date - 1) from unnest(array['alan', 'ciro', 'mario', 'zeca', 'leo']) k;
insert into public.cla_votos (cla_id, semana, user_id, dias) values
  (:'cla_criar', :'s', pg_temp.id('alan'), '{1,2,3}'), (:'cla_criar', :'s', pg_temp.id('ciro'), '{1,2}'), (:'cla_criar', :'s', pg_temp.id('mario'), '{1,2,5}'), (:'cla_criar', :'s', pg_temp.id('zeca'), '{3}');
select t.verdade('entra o dia com mais da metade (3 de 5); 2 de 5 fica fora',
  (select array_agg(extract(isodow from dia)::int order by dia) from public.cla_pacto_dias(:'cla_criar', :'s') where no_pacto) = array[1, 2]);
select pg_temp.cache(k, :'s'::date, 100), pg_temp.cache(k, :'s'::date + 1, 50) from unnest(array['alan', 'ciro', 'mario', 'zeca']) k;
select pg_temp.cache('leo', :'s'::date, 100);
select t.verdade('leo faltou na terça: não cumpriu', not public.cla_semana_cumprida(:'cla_criar', :'s'));
select pg_temp.cache('leo', :'s'::date + 3, 10);
select t.verdade('leo repôs na quinta: cumpriu', public.cla_semana_cumprida(:'cla_criar', :'s'));
select public.cla_fechar_semanas(); select public.cla_fechar_semanas();
select t.igual('a semana fecha uma vez só', (select count(*) from public.cla_semanas where cumprida), 1);
insert into public.cla_semanas (cla_id, semana, cumprida) select :'cla_criar', :'s'::date - 7 * n, true from generate_series(1, 3) n;
select t.igual('4 semanas cumpridas: moldura 2', public.cla_nivel(:'cla_criar'), 2);

-- 5) voting rules
select pg_temp.como('leo');
select t.verdade('semana passada não dá pra votar', pg_temp.erro('leo', format('select public.cla_votar(%L, %L)', :'s', '{1}')) like '%só dá pra combinar%');
select t.verdade('sábado não entra no pacto', pg_temp.erro('leo', format('select public.cla_votar(%L, %L)', :'s'::date + 14, '{6}')) like '%segunda a sexta%');
select pg_temp.como('leo');
select public.cla_votar(:'s'::date + 14, '{5,1,1}');
select t.verdade('voto da próxima semana, sem repetir', (select dias from public.cla_votos where user_id = pg_temp.id('leo') and semana = :'s'::date + 14) = '{1,5}');
select public.cla_votar(:'s'::date + 7, '{1,2,3,4,5}');
select t.verdade('dia que já começou não muda', not exists (select 1 from public.cla_votos v, unnest(v.dias) d where v.user_id = pg_temp.id('leo') and v.semana = :'s'::date + 7 and v.semana + d - 1 <= t.dia(0)));

-- 6) privacy: the page says WHICH days, never how much
update public.challenge_sessions set status = 'completed';
insert into public.challenge_sessions (user_id, date, daily_goal, total_sold) values (pg_temp.id('alan'), t.dia(0), 300, 777.13), (pg_temp.id('leo'), t.dia(0), 300, 40);
select pg_temp.como('leo');
create temp table painel as select public.cla_painel() j;
select t.igual('meu valor de hoje', (select (j ->> 'meu_hoje')::numeric from painel), 40);
select t.verdade('o valor do outro não sai', (select j::text not like '%777.13%' from painel));
select t.igual('quem está na rua', (select count(*) from painel, jsonb_array_elements(j -> 'membros') m where (m ->> 'na_rua')::boolean), 2);
select pg_temp.como('edu');
select t.verdade('quem não tem clã não vê painel', public.cla_painel() is null);
select t.verdade('tabelas fechadas pro app', pg_temp.erro('leo', 'select * from public.cla_votos') like '%permission denied%' and pg_temp.erro('leo', 'select * from public.clas') like '%permission denied%');
select t.verdade('vendas por pessoa fechadas pro app', pg_temp.erro('leo', format('select * from public.cla_vendas(array[%L]::uuid[], %L, %L)', pg_temp.id('alan'), t.dia(5), t.dia(0))) like '%permission denied%');

-- 7) the month: one ranking, biggest total, each sale counts for the clan of that day
delete from public.ranking_dia_cache; delete from public.challenge_sessions;
select pg_temp.como('ana'); select public.cla_criar('Hora do Rush', '{"forma":2,"simb":"foguete","cor":"azul","campo":"raios"}') as rush \gset
select codigo as cod2 from public.clas where nome = 'Hora do Rush' \gset
select pg_temp.como('beto'); select public.cla_entrar_codigo(:'cod2');
select date_trunc('month', t.dia(0))::date as m0 \gset
select pg_temp.desde(k, :'m0'::date - 40) from unnest(array['alan', 'ciro', 'mario', 'zeca', 'leo', 'ana', 'beto']) k;
insert into public.challenge_sessions (user_id, date, daily_goal, total_sold) values (pg_temp.id('alan'), t.dia(0), 300, 300), (pg_temp.id('ana'), t.dia(0), 300, 100);
insert into public.daily_sales (user_id, date, total_profit) values (pg_temp.id('alan'), t.dia(0), 300);
select t.igual('a venda de hoje não conta duas vezes', (select total from public.cla_ranking() where nome = 'Águias do Farol'), 300);
select t.verdade('ordem pelo maior total, só um é o meu', (select array_agg(nome order by posicao) from public.cla_ranking()) = array['Águias do Farol', 'Hora do Rush'] and (select count(*) from public.cla_ranking() where meu) = 1);
-- live list of the day: only my clan, only today, never for who is out of it
select pg_temp.como('ciro');
select t.igual('ao vivo: só gente do meu clã', (select count(*) from public.cla_ao_vivo() a where a.user_id in (select user_id from public.cla_membros where cla_id = pg_temp.cla('Águias do Farol') and saiu_em is null)), (select count(*) from public.cla_ao_vivo()));
select t.igual('ao vivo: o total de hoje do colega, sem contar duas vezes', (select total from public.cla_ao_vivo() where user_id = pg_temp.id('alan')), 300);
select t.verdade('ao vivo: quem vendeu mais vem primeiro e só um sou eu', (select nome from public.cla_ao_vivo() limit 1) = 'alan' and (select count(*) from public.cla_ao_vivo() where eu) = 1);
select t.verdade('ao vivo: não mostra gente do outro clã', not exists (select 1 from public.cla_ao_vivo() where user_id = pg_temp.id('ana')));
select pg_temp.cache('alan', t.dia(0) - 1, 777);
select t.igual('ao vivo: dia passado continua fechado', (select total from public.cla_ao_vivo() where user_id = pg_temp.id('alan')), 300);
delete from public.ranking_dia_cache where user_id = pg_temp.id('alan') and dia = t.dia(0) - 1;
select pg_temp.como('edu');
select t.igual('ao vivo: sem clã, lista vazia', (select count(*) from public.cla_ao_vivo()), 0);
select t.verdade('ao vivo: visitante não chama', not has_function_privilege('anon', 'public.cla_ao_vivo()', 'execute'));
select pg_temp.como('alan');
-- previous month, with cache
select pg_temp.cache('alan', :'m0'::date - 3, 500), pg_temp.cache('ana', :'m0'::date - 3, 900), pg_temp.cache('fraude', :'m0'::date - 3, 5000);
select t.igual('mês passado: o Rush venceu', (select posicao from public.cla_ranking(:'m0'::date - 1) where nome = 'Hora do Rush'), 1);
select t.igual('mês passado não mistura com este', (select total from public.cla_ranking(:'m0'::date - 1) where nome = 'Águias do Farol'), 500);
insert into public.cla_membros (cla_id, user_id, entrou_em, saiu_em) values (:'cla_criar', pg_temp.id('fraude'), :'m0'::date - 3, :'m0'::date - 2);
select t.igual('quem saiu deixa a venda do dia em que era do clã', (select total from public.cla_ranking(:'m0'::date - 1) where nome = 'Águias do Farol'), 5500);
select pg_temp.cache('fraude', :'m0'::date - 2, 7000);
select t.igual('a venda depois de sair não conta', (select total from public.cla_ranking(:'m0'::date - 1) where nome = 'Águias do Farol'), 5500);
update public.profiles set ranking_hidden = true where user_id = pg_temp.id('fraude');
select t.igual('quem a moderação tirou do ranking não soma', (select total from public.cla_ranking(:'m0'::date - 1) where nome = 'Águias do Farol'), 500);

-- 8) small crest, nudge, missions, leaving
select t.igual('brasão pequeno só pra quem tem clã', (select count(*) from public.cla_brasoes(array[pg_temp.id('alan'), pg_temp.id('edu')])), 1);
select pg_temp.como('alan'); select public.cla_cutucar(pg_temp.id('zeca')); select public.cla_cutucar(pg_temp.id('zeca'));
select t.verdade('não dá pra chamar gente de outro clã', pg_temp.erro('alan', format('select public.cla_cutucar(%L)', pg_temp.id('ana'))) like '%não é do seu clã%');
select pg_temp.como('zeca');
select t.verdade('zeca vê que sentiram falta dele', public.cla_estado() -> 'aviso' ->> 'de' = 'alan');
select public.cla_aviso_visto();
select t.verdade('visto, some', public.cla_estado() -> 'aviso' = 'null'::jsonb);
select t.igual('meta de dias: 8 por pessoa', (public.cla_missoes() ->> 'dias_meta')::numeric, 40);
select t.verdade('nem todos na rua: missão aberta', public.cla_missoes() ->> 'todos_na_rua' is null);
insert into public.challenge_sessions (user_id, date, daily_goal, total_sold) select pg_temp.id(k), t.dia(0), 300, 20 from unnest(array['ciro', 'mario', 'zeca', 'leo']) k;
select t.verdade('todo o clã na rua no mesmo dia', (public.cla_missoes() ->> 'todos_na_rua')::date = t.dia(0));
select t.igual('sugestões não trazem quem já tem clã', (select count(*) from public.cla_sugestoes('ciro')), 0);
select t.igual('busca acha quem está sem clã', (select count(*) from public.cla_sugestoes('duda')), 1);
select pg_temp.como('alan'); select public.cla_sair();
select t.verdade('capitão saiu: o mais antigo assume', (select capitao from public.clas where nome = 'Águias do Farol') = pg_temp.id('ciro'));
select pg_temp.como('ana'); select public.cla_sair(); select pg_temp.como('beto'); select public.cla_sair();
select t.verdade('saiu todo mundo: o clã acaba e o nome volta', (select encerrado_em is not null and capitao is null from public.clas where nome = 'Hora do Rush'));
delete from auth.users where id = pg_temp.id('ciro');
select t.verdade('conta excluída: a capitania passa', (select capitao from public.clas where nome = 'Águias do Farol') = pg_temp.id('mario'));
update public.app_settings set value = 'off' where key = 'cla';
select t.verdade('desligar esconde tudo de novo', public.cla_estado() is null and not exists (select 1 from public.cla_ranking()) and not exists (select 1 from public.cla_brasoes(array[pg_temp.id('mario')])) and not exists (select 1 from public.cla_ao_vivo()));
\ir ../../rollback/rollback_20261225130000_cla_ao_vivo.sql
\ir ../../rollback/rollback_20261225120000_cla_comeco.sql
select t.igual('rollback limpa tudo', (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'cla\_%'), 0);
