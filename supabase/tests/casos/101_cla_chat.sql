-- Clã chat (25/12/2026): only the clan reads, from the day each one joined; notices never carry an amount;
-- report, block, word filter and 30-day cleaning. Fictional data.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create table if not exists public.app_settings (key text primary key, value text not null, updated_at timestamptz not null default now());
create table if not exists public.community_bloqueios (quem uuid, bloqueado uuid, primary key (quem, bloqueado));
alter table public.profiles add column if not exists ranking_hidden boolean, add column if not exists ranking_oculto boolean;
create or replace function public.filter_profanity(input_text text) returns text language sql immutable as $$ select regexp_replace(input_text, '\m(babaca|idiota)\M', '******', 'gi') $$;
create table admins_teste (id uuid);
create or replace function public.is_orbis_admin() returns boolean language sql stable security definer as $$ select exists (select 1 from public.admins_teste where id = auth.uid()) $$;
\ir ../../migrations/20261225120000_cla_comeco.sql
\ir ../../migrations/20261225140000_cla_chat.sql
\ir ../../migrations/20261225140000_cla_chat.sql

create temp table f (k text primary key, id uuid);
insert into f select k, t.vendedor(k) from unnest(array['alan', 'ciro', 'mario', 'zeca', 'leo', 'ana', 'beto', 'equipe']) k;
insert into admins_teste select id from f where k = 'equipe';
create or replace function pg_temp.id(p text) returns uuid language sql as $$ select id from f where k = p $$;
create or replace function pg_temp.como(p text) returns void language sql as $$ select set_config('request.jwt.claim.sub', pg_temp.id(p)::text, false) $$;
create or replace function pg_temp.erro(p text, s text) returns text language sql as $$ select t.erro(s, 'authenticated', pg_temp.id(p)) $$;
create or replace function pg_temp.diz(p text, s text) returns void language sql as $$ select pg_temp.como(p); select public.cla_chat_enviar(s) $$;
create or replace function pg_temp.textos() returns text language sql as $$ select coalesce(string_agg(x ->> 'texto', '|' order by (x ->> 'id')::int), '') from jsonb_array_elements(public.cla_chat() -> 'mensagens') x $$;
create or replace function pg_temp.avisos() returns text language sql as $$ select coalesce(string_agg(concat_ws(':', x ->> 'tipo', x ->> 'nome'), ' ' order by x ->> 'tipo', x ->> 'nome'), '') from jsonb_array_elements(public.cla_chat() -> 'avisos') x $$;
create or replace function pg_temp.msg(s text) returns bigint language sql as $$ select id from public.cla_mensagens where texto = s $$;
create or replace function pg_temp.eh(n text, a text, b text) returns void language sql as $$ select t.verdade(n || case when a is not distinct from b then '' else ' [' || coalesce(a, 'null') || ']' end, a is not distinct from b) $$;
\set brasao '{"forma":0,"simb":"aguia","cor":"verde","campo":"metade"}'
insert into public.app_settings values ('cla', 'on'), ('cla_chat', 'on') on conflict (key) do update set value = 'on';

select pg_temp.como('alan'); select t.verdade('sem clã, sem chat', public.cla_chat() is null and public.cla_chat_novas() = 0);
select t.verdade('sem clã, ninguém escreve', pg_temp.erro('alan', 'select public.cla_chat_enviar(''oi'')') like '%não está em um clã%');
select t.verdade('nome ofensivo não passa', pg_temp.erro('alan', format('select public.cla_criar(%L, %L)', 'Os Babaca', :'brasao')) like '%não pode%');
select public.cla_criar('Águias', :'brasao'); select codigo cod from public.clas where nome = 'Águias' \gset
begin; update public.clas set criado_em = now() - interval '3 days'; update public.cla_membros set criado_em = now() - interval '3 days', entrou_em = t.dia(0) - 3; commit;
select pg_temp.como('ciro'), public.cla_entrar_codigo(:'cod'); select pg_temp.como('mario'), public.cla_entrar_codigo(:'cod'); select pg_temp.como('leo'), public.cla_entrar_codigo(:'cod');
update public.cla_membros set criado_em = now() - interval '2 days', entrou_em = t.dia(0) - 2 where user_id <> pg_temp.id('alan');
select pg_temp.como('ana'); select public.cla_criar('Rush', :'brasao');

-- writing and reading
select pg_temp.diz('alan', '  Bom    dia, time ');
select pg_temp.diz('ciro', 'Seu babaca, bora');
select pg_temp.eh('texto limpo e filtrado', pg_temp.textos(), 'Bom dia, time|Seu ******, bora');
select t.verdade('vazia não vai', pg_temp.erro('ciro', 'select public.cla_chat_enviar(''   '')') like '%escreva alguma coisa%');
select t.verdade('acima de 200 não vai', pg_temp.erro('ciro', format('select public.cla_chat_enviar(%L)', repeat('a', 201))) like '%até 200%');
select pg_temp.como('ana'); select pg_temp.eh('outro clã não lê nada', pg_temp.textos(), '');
select t.igual('nem conta como nova', public.cla_chat_novas(), 0);
select t.verdade('a tabela é fechada', pg_temp.erro('alan', 'select * from public.cla_mensagens') like '%permission denied%' and pg_temp.erro('alan', 'select * from public.cla_denuncias') like '%permission denied%');
select t.verdade('visitante sem login não chama', not has_function_privilege('anon', 'public.cla_chat()', 'execute') and not has_function_privilege('authenticated', 'public.cla_chat_limpar()', 'execute') and not has_function_privilege('authenticated', 'public.cla_estadia(uuid)', 'execute'));

-- the number on the balloon
select pg_temp.como('mario'); select t.igual('2 novas pro mario', public.cla_chat_novas(), 2);
select public.cla_chat_visto(pg_temp.msg('Bom dia, time')); select t.igual('viu a primeira', public.cla_chat_novas(), 1);
select public.cla_chat_visto(999999); select t.igual('viu tudo', public.cla_chat_novas(), 0);
select pg_temp.diz('alan', 'Chego às 10'); select pg_temp.como('mario'); select t.igual('mensagem depois do visto conta', public.cla_chat_novas(), 1);
select public.cla_chat_visto(1); select t.igual('o visto não volta atrás', public.cla_chat_novas(), 1);
select pg_temp.como('alan'); select t.igual('a minha não conta pra mim', public.cla_chat_novas(), 1);

-- who joins now does not read what was said before
update public.cla_mensagens set criado_em = now() - interval '1 hour';
select pg_temp.como('zeca'); select public.cla_entrar_codigo(:'cod');
select pg_temp.eh('quem entrou agora começa do zero', pg_temp.textos(), '');
select t.verdade('nem denuncia o que não pode ler', pg_temp.erro('zeca', format('select public.cla_chat_denunciar(%s, ''spam'')', pg_temp.msg('Chego às 10'))) like '%não existe mais%');

-- notices: from what already exists, without amounts
insert into public.challenge_sessions (user_id, date, daily_goal, total_sold, started_at) values
  (pg_temp.id('ciro'), t.dia(0), 300, 333, now()), (pg_temp.id('mario'), t.dia(0), 300, 77, now()), (pg_temp.id('leo'), t.dia(0) - 1, 250, 251, now() - interval '1 day'), (pg_temp.id('ana'), t.dia(0), 10, 999, now());
insert into public.defcon_sales (user_id, session_id, amount, created_at) select user_id, id, v, now() - (n || ' minutes')::interval from public.challenge_sessions, (values (200, 50), (100, 20), (33, 5)) x(v, n) where user_id = pg_temp.id('ciro');
select pg_temp.como('alan');
select pg_temp.eh('saiu hoje, bateu a meta (hoje e ontem), entrou', pg_temp.avisos(), 'entrou:ciro entrou:leo entrou:mario entrou:zeca meta:ciro meta:leo saiu:ciro saiu:mario');
select t.igual('a hora da meta é a da venda que bateu', (select round(extract(epoch from now() - (x ->> 'em')::timestamptz) / 60) from jsonb_array_elements(public.cla_chat() -> 'avisos') x where x ->> 'id' like 'meta%' and x ->> 'nome' = 'ciro'), 20);
select pg_temp.eh('aviso só leva quem, o quê e quando: nenhum valor', (select string_agg(distinct k, ',' order by k) from jsonb_array_elements(public.cla_chat() -> 'avisos') x, jsonb_object_keys(x) k), 'em,id,nome,tipo');
update public.profiles set ranking_hidden = true where user_id = pg_temp.id('ciro');
select t.verdade('quem se escondeu do ranking não vira aviso', pg_temp.avisos() not like '%ciro%');
update public.profiles set ranking_hidden = false where user_id = pg_temp.id('ciro');
insert into public.cla_semanas (cla_id, semana, cumprida) select id, date_trunc('week', now())::date - 7, nome = 'Águias' from public.clas;
select t.verdade('semana cumprida vira aviso', pg_temp.avisos() like '%semana%'); select pg_temp.como('ana'); select t.verdade('a que faltou, não', pg_temp.avisos() not like '%semana%');

-- block: only for who blocked, and it can be undone
select pg_temp.como('alan'); select public.cla_chat_bloquear(pg_temp.id('ciro'));
select pg_temp.eh('bloqueado some pra mim', pg_temp.textos(), 'Bom dia, time|Chego às 10');
select t.verdade('aviso dele também, e aparece na lista pra desbloquear', pg_temp.avisos() not like '%ciro%' and public.cla_chat() -> 'bloqueados' -> 0 ->> 'nome' = 'ciro');
select t.igual('e não conta como nova', public.cla_chat_novas(), 0);
select pg_temp.como('mario'); select t.verdade('os outros continuam vendo', pg_temp.textos() like '%bora%');
select pg_temp.como('alan'); select public.cla_chat_bloquear(pg_temp.id('ciro'), false); select t.verdade('desbloqueou, voltou', pg_temp.textos() like '%bora%');
select t.verdade('não bloqueia gente de fora por aqui', pg_temp.erro('alan', format('select public.cla_chat_bloquear(%L)', pg_temp.id('ana'))) like '%não é do seu clã%');

-- report
select t.verdade('a própria não', pg_temp.erro('alan', format('select public.cla_chat_denunciar(%s, ''spam'')', pg_temp.msg('Chego às 10'))) like '%própria%');
select t.verdade('de outro clã não', pg_temp.erro('ana', format('select public.cla_chat_denunciar(%s, ''spam'')', pg_temp.msg('Chego às 10'))) like '%não existe mais%');
select pg_temp.como('mario'); select public.cla_chat_denunciar(pg_temp.msg('Chego às 10'), 'ofensivo'); select public.cla_chat_denunciar(pg_temp.msg('Chego às 10'), 'ofensivo');
select t.verdade('quem denunciou não vê mais o texto', pg_temp.textos() not like '%Chego%' and public.cla_chat() -> 'mensagens' -> 2 ->> 'denunciada' = 'true');
select pg_temp.como('ciro'); select t.verdade('com 1 denúncia, os outros ainda veem', pg_temp.textos() like '%Chego%');
select public.cla_chat_denunciar(pg_temp.msg('Chego às 10'), 'spam'); select pg_temp.como('leo'); select public.cla_chat_denunciar(pg_temp.msg('Chego às 10'), 'spam');
select pg_temp.como('alan'); select t.verdade('com 3 pessoas, some pra todos', pg_temp.textos() not like '%Chego%');
select t.igual('vendedor não vê a fila', (select count(*) from public.admin_cla_denuncias()), 0);
select t.verdade('nem decide', pg_temp.erro('alan', format('select public.admin_cla_denuncia_resolver(%s, null, false)', pg_temp.msg('Chego às 10'))) like '%apenas admin%');
select public.cla_denunciar_nome((select id from public.clas where nome = 'Rush'), 'ofensivo');
select t.verdade('o próprio clã não', pg_temp.erro('alan', format('select public.cla_denunciar_nome(%L, ''spam'')', (select id from public.clas where nome = 'Águias'))) like '%é o seu clã%');
select pg_temp.como('equipe');
select pg_temp.eh('a equipe vê a mensagem e o nome', (select string_agg(coalesce(texto, cla) || ' ' || denuncias, '|' order by denuncias desc) from public.admin_cla_denuncias()), 'Chego às 10 3|Rush 1');
select public.admin_cla_denuncia_resolver(pg_temp.msg('Chego às 10'), null, false);
select public.admin_cla_denuncia_resolver(null, (select id from public.clas where nome = 'Rush'), true);
select t.verdade('mantida volta; nome ofensivo troca', (select not escondida from public.cla_mensagens where texto = 'Chego às 10') and not exists (select 1 from public.clas where nome = 'Rush') and (select count(*) from public.clas where nome ~ '^Clã [0-9A-F]{8}$') = 1);
select t.igual('fila vazia', (select count(*) from public.admin_cla_denuncias()), 0);

-- too many in a minute, 30 days, leaving, deleting the account
select t.verdade('16 em um minuto não vai', pg_temp.erro('leo', 'select public.cla_chat_enviar(''m'' || n) from generate_series(1, 16) n') like '%espere um minuto%');
select pg_temp.diz('leo', 'velha'), pg_temp.diz('leo', 'velha denunciada'); select pg_temp.como('mario'); select public.cla_chat_denunciar(pg_temp.msg('velha denunciada'), 'golpe');
update public.cla_mensagens set criado_em = now() - interval '31 days' where texto like 'velha%';
select t.igual('30 dias depois apaga, menos a que está em denúncia', public.cla_chat_limpar(), 1);
select pg_temp.como('ciro'); select public.cla_sair(); select t.verdade('saiu, não lê mais', public.cla_chat() is null);
delete from auth.users where id = pg_temp.id('ciro');
select t.igual('conta excluída leva as mensagens', (select count(*) from public.cla_mensagens where texto like '%bora%'), 0);
update public.app_settings set value = 'off' where key = 'cla_chat'; select pg_temp.como('alan');
select t.verdade('só o chat desligado: ninguém lê nem escreve, e o balão some', public.cla_chat() is null and public.cla_chat_novas() = -1 and pg_temp.erro('alan', 'select public.cla_chat_enviar(''oi'')') like '%não está em um clã%');
select public.cla_denunciar_nome((select id from public.clas where nome like 'Clã %'), 'ofensivo'); select pg_temp.como('equipe');
select t.igual('mas o clã e a denúncia de nome seguem', (select count(*) from public.admin_cla_denuncias() where mensagem_id is null), 1); select pg_temp.como('alan'); select t.verdade('clã de pé', public.cla_estado() -> 'cla' <> 'null'::jsonb);
update public.app_settings set value = 'on' where key = 'cla_chat';
update public.app_settings set value = 'off' where key = 'cla'; select pg_temp.como('alan'); select t.verdade('clã desligado, chat fechado', public.cla_chat() is null and pg_temp.erro('alan', 'select public.cla_chat_enviar(''oi'')') like '%não está em um clã%');
\ir ../../rollback/rollback_20261225140000_cla_chat.sql
select t.igual('rollback tira só o chat', (select count(*) from pg_proc where proname like 'cla\_chat%' or proname like 'admin\_cla%'), 0);
select t.verdade('e o nome volta à regra de antes', public.cla_nome_ok('Os Babaca') = 'Os Babaca');
