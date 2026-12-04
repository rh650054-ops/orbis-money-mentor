-- X1 with money enforced on the server (Rick, 04/12/2026). Fictional data.
-- The X1 tables are not part of the financial-chain schema, so the case builds the columns the
-- guard reads, then loads the migration under test.
\set ON_ERROR_STOP on
create table if not exists public.x1_settings (id int primary key, pix_account text, fee_flat numeric, fee_percent numeric, notes text, updated_at timestamptz);
insert into public.x1_settings (id) values (1) on conflict do nothing;
create table if not exists public.x1_challenges (id uuid primary key default gen_random_uuid(), challenger_id uuid, opponent_id uuid, status text, stakes_amount numeric default 0, created_at timestamptz default now());
create table if not exists public.x1_salas (id uuid primary key default gen_random_uuid(), dono uuid, nome text, stakes_amount numeric default 0, status text, created_at timestamptz default now());
create table if not exists public.x1_deposit_requests (id uuid primary key default gen_random_uuid(), user_id uuid, valor numeric, status text, created_at timestamptz default now());
create table if not exists public.x1_mp_payments (payment_id text primary key, user_id uuid, valor numeric, status text, created_at timestamptz default now(), credited_at timestamptz);
-- rows that already exist before the guard (history) stay as they are
insert into public.x1_challenges (status, stakes_amount) values ('finalizado', 20);
insert into public.x1_mp_payments (payment_id, user_id, valor, status) values ('mp-antigo', gen_random_uuid(), 10, 'aguardando');
\ir ../../migrations/20261204100000_x1_dinheiro_trava_servidor.sql

select t.verdade('X1 money is off by default', not public.x1_dinheiro_ligado());
select t.verdade('A1 a points-only challenge is created as before',
  t.erro($$insert into public.x1_challenges (status, stakes_amount) values ('pendente', 0)$$) = 'ok');
select t.verdade('A2 a challenge with money is refused, whoever writes it',
  t.erro($$insert into public.x1_challenges (status, stakes_amount) values ('pendente', 10)$$) like '%x1_so_pontos%');
select t.verdade('A3 a points challenge cannot be turned into a money one',
  t.erro($$update public.x1_challenges set stakes_amount = 5 where stakes_amount = 0$$) like '%x1_so_pontos%');
select t.verdade('A4 a room with money is refused', t.erro($$insert into public.x1_salas (nome, stakes_amount) values ('Sala', 15)$$) like '%x1_so_pontos%');
select t.verdade('A5 a new deposit receipt is refused', t.erro($$insert into public.x1_deposit_requests (user_id, valor, status) values (gen_random_uuid(), 10, 'pendente')$$) like '%x1_so_pontos%');
select t.verdade('A6 a new Mercado Pago deposit is refused before any QR exists',
  t.erro($$insert into public.x1_mp_payments (payment_id, user_id, valor, status) values ('mp-novo', gen_random_uuid(), 10, 'aguardando')$$) like '%x1_so_pontos%');
select t.verdade('A7 a Pix created before the guard and paid later still credits (webhook only updates)',
  t.erro($$update public.x1_mp_payments set status = 'creditado', credited_at = now() where payment_id = 'mp-antigo'$$) = 'ok');
select t.verdade('A8 history is untouched: the old money challenge is still there and can change status',
  t.erro($$update public.x1_challenges set status = 'arquivado' where stakes_amount = 20$$) = 'ok'
  and exists (select 1 from public.x1_challenges where stakes_amount = 20));
update public.x1_settings set dinheiro_ligado = true where id = 1;
select t.verdade('A9 an admin switching money on brings the old behaviour back',
  t.erro($$insert into public.x1_challenges (status, stakes_amount) values ('pendente', 10)$$) = 'ok');
