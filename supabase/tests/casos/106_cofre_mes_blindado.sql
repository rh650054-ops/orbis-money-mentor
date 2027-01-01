-- 01/01/2027: the vault of the Mês Blindado. Fictional data.
\set ON_ERROR_STOP on
-- as in production (catalog of 01/01/2027)
create table if not exists public.bank_investimentos (pluggy_id text primary key, user_id uuid not null, bank_connection_id uuid, banco text, nome text, tipo text, saldo numeric, atualizado_em timestamptz not null default now(), reserva boolean not null default false);
create table if not exists public.planned_bills (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text not null, amount numeric not null, saved_amount numeric not null default 0, paid boolean not null default false, paid_cycle text);
create table if not exists public.financial_goals (id uuid primary key default gen_random_uuid(), user_id uuid not null, name text not null, target_amount numeric not null, current_amount numeric not null default 0, status text not null default 'active');
\ir ../../migrations/20270101120000_cofre_mes_blindado.sql
\ir ../../migrations/20270101120000_cofre_mes_blindado.sql
select t.vendedor('Caso 106') as u \gset
select t.vendedor('Outra pessoa') as o \gset
select t.conexao(:'u', 'Banco Verde', now() - interval '60 days') as verde \gset
select t.conexao(:'u', 'Banco Azul', now() - interval '60 days') as azul \gset
select t.conexao(:'o', 'Banco Alheio', now() - interval '60 days') as alheio \gset
update public.bank_connections set papel = 'pessoal' where id = :'verde';
insert into public.bank_saldos (conta_id, user_id, bank_connection_id, banco, saldo) values ('v1', :'u', :'verde', 'Banco Verde', 1500), ('a1', :'u', :'azul', 'Banco Azul', 2310), ('x1', :'o', :'alheio', 'Banco Alheio', 9999);
insert into public.bank_investimentos (pluggy_id, user_id, bank_connection_id, saldo, reserva) values ('i1', :'u', :'azul', 200, false), ('i2', :'u', :'azul', 150, false), ('i3', :'u', :'azul', 0, false), ('i4', :'u', :'azul', 5000, true);
insert into public.planned_bills (user_id, name, amount, saved_amount) values (:'u', 'Aluguel', 1400, 1200);

select t.logar(:'u');
select t.verdade('C0 quem nunca escolheu não tem cofre', public.financas_cofre() is null);
select public.financas_cofre_marcar(80);
select t.igual('C1 Guardei sem cofre não grava nada', (select count(*) from public.financas_cofre_marcas), 0);

select public.financas_cofre_escolher('conta', :'verde') as c \gset
select t.igual('C2 lê o saldo da conta escolhida', ((:'c')::jsonb->>'saldo')::numeric, 1500);
select t.verdade('C3 conta pessoal não recebe venda', not ((:'c')::jsonb->>'recebe_venda')::boolean);
select public.financas_cofre_marcar(80) as c \gset
select t.igual('C4 o Guardei fica esperando o banco', ((:'c')::jsonb->'marcas'->0->>'valor')::numeric, 80);
select t.igual('C5 com o saldo de antes, pra saber se o banco já mostrou', ((:'c')::jsonb->'marcas'->0->>'saldo_antes')::numeric, 1500);
select public.financas_cofre_marcar(-80) as c \gset
select t.igual('C6 desfazer entra como valor negativo', ((:'c')::jsonb->'marcas'->1->>'valor')::numeric, -80);
select public.financas_cofre_ciente(420, 1080) as c \gset
select t.igual('C7 guarda o que a pessoa já viu', ((:'c')::jsonb->>'falta_vista')::numeric, 420);
select public.financas_cofre_escolher('conta', :'verde') as c \gset
select t.igual('C8 escolher a mesma conta de novo não apaga nada', ((:'c')::jsonb->>'falta_vista')::numeric, 420);

-- unknown is never zero
update public.bank_saldos set saldo = null where conta_id = 'v1';
select t.verdade('C9 saldo que não chegou fica vazio, não zero', public.financas_cofre()->'saldo' = 'null'::jsonb);
update public.bank_saldos set saldo = 1500 where conta_id = 'v1';
insert into public.bank_saldos (conta_id, user_id, bank_connection_id, banco, saldo) values ('v2', :'u', :'verde', 'Banco Verde', null);
select t.verdade('C10 uma conta sem saldo deixa a soma desconhecida', public.financas_cofre()->'saldo' = 'null'::jsonb);
delete from public.bank_saldos where conta_id = 'v2';
-- old read: the marks since then keep waiting, however long the bank stays silent
update public.bank_connections set leitura_ok_em = now() - interval '12 days' where id = :'verde';
update public.financas_cofre_marcas set criado_em = now() - interval '9 days' where valor = 80;
select t.igual('C11 banco parado há 12 dias: o Guardei de 9 dias atrás continua na espera', jsonb_array_length(public.financas_cofre()->'marcas'), 2);
update public.bank_connections set leitura_ok_em = now() where id = :'verde';
select t.igual('C12 voltou a ler: só as marcas de até 48 h seguem na lista', jsonb_array_length(public.financas_cofre()->'marcas'), 1);

select public.financas_cofre_escolher('caixinha', :'azul') as c \gset
select t.igual('C13 caixinha soma todas as do banco, sem a reserva', ((:'c')::jsonb->>'saldo')::numeric, 350);
select t.igual('C14 trocar de cofre limpa a espera e o aviso', jsonb_array_length((:'c')::jsonb->'marcas') + ((:'c')::jsonb->>'falta_vista')::numeric, 0);
select public.financas_cofre_escolher('conta', :'azul') as c \gset
select t.verdade('C15 conta de trabalho recebe venda', ((:'c')::jsonb->>'recebe_venda')::boolean);

update public.bank_connections set status = 'deleted' where id = :'azul';
select t.verdade('C16 banco desligado do app: cofre inativo, mesmo com o saldo velho guardado', not (public.financas_cofre()->>'ativo')::boolean and public.financas_cofre()->'saldo' = 'null'::jsonb);
update public.bank_connections set status = 'UPDATED' where id = :'azul';
select public.financas_cofre_escolher('nenhum') as c \gset
select t.verdade('C17 "não tenho conta separada" fica lembrado e sem cofre', (:'c')::jsonb->>'tipo' = 'nenhum' and not ((:'c')::jsonb->>'ativo')::boolean);

-- the store apps of before the vault change only the amount: the trigger notes the wait for them
update public.planned_bills set saved_amount = 1210 where user_id = :'u';
select t.igual('G1 sem cofre, mudar o guardado não anota nada', (select count(*) from public.financas_cofre_marcas), 0);
select public.financas_cofre_escolher('conta', :'verde') as c \gset
update public.planned_bills set saved_amount = 1260 where user_id = :'u';
insert into public.financial_goals (user_id, name, target_amount, current_amount) values (:'u', 'Moto', 2000, 300);
update public.financial_goals set current_amount = 330 where user_id = :'u';
select t.igual('G2 Guardei pelo app antigo entra na espera (conta e objetivo)', (select sum(valor) from public.financas_cofre_marcas where automatica), 80);
select public.financas_cofre_marcar(80) as c \gset
select t.igual('G3 o app novo troca a anotação automática pela dele, sem contar duas vezes', (select sum(valor) from public.financas_cofre_marcas), 80);
update public.planned_bills set saved_amount = 1300 where user_id = :'u';
select public.financas_cofre_marcar(0) as c \gset
select t.igual('G4 valor ajustado olhando o saldo não espera nada', (select sum(valor) from public.financas_cofre_marcas), 80);
update public.planned_bills set saved_amount = 0, paid_cycle = '2027-01' where user_id = :'u';
select t.igual('G5 pagar a conta não é guardar', (select count(*) from public.financas_cofre_marcas where automatica), 0);
alter table public.financas_cofre_marcas rename to marcas_fora;
update public.planned_bills set saved_amount = 1200, paid_cycle = null where user_id = :'u';
update public.planned_bills set saved_amount = 1201 where user_id = :'u';
update public.planned_bills set saved_amount = 1200 where user_id = :'u';
select t.igual('G6 se o cofre quebrar, o Guardei continua gravando', (select saved_amount from public.planned_bills where user_id = :'u'), 1200);
alter table public.marcas_fora rename to financas_cofre_marcas;

select t.verdade('C18 não dá pra escolher o banco de outra pessoa', t.erro(format('select public.financas_cofre_escolher(''conta'', %L)', :'alheio'), 'authenticated', :'u') like '%conta não encontrada%');
select t.verdade('C19 tipo inventado é recusado', t.erro('select public.financas_cofre_escolher(''ouro'')', 'authenticated', :'u') like '%tipo inválido%');
select t.igual('C20 a tabela não abre direto pelo app', t.linhas_como('authenticated', :'u', 'select * from public.financas_cofre'), -1);
select t.igual('C21 nem as marcas', t.linhas_como('authenticated', :'u', 'select * from public.financas_cofre_marcas'), -1);
select t.verdade('C22 sem login não chega nem na função', t.erro('select public.financas_cofre()', 'anon') like '42501%');
select t.igual('C23 o saldo por dentro não é chamado pelo app', t.linhas_como('authenticated', :'u', format('select * from public.financas_cofre_saldo(''conta'', %L)', :'alheio')), -1);
select t.logar(:'o');
select t.verdade('C24 outra pessoa não vê o meu cofre', public.financas_cofre() is null);
select t.igual('C25 o cofre nunca mexeu no que a pessoa marcou', (select saved_amount from public.planned_bills where user_id = :'u'), 1200);
delete from auth.users where id = :'u';
select t.igual('C26 conta excluída leva o cofre junto', (select count(*) from public.financas_cofre), 0);
\ir ../../rollback/rollback_20270101120000_cofre_mes_blindado.sql
select t.verdade('C27 a volta atrás tira tudo', to_regclass('public.financas_cofre') is null and to_regproc('public.financas_cofre') is null);
