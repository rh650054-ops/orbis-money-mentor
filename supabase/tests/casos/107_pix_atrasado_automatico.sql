-- Late Pix go back to the day of the sale, automatically (01/01/2027, Rick). Fictional data.
-- P = the day before (2 days ago), D = the next day (1 day ago). Missing on P, left over on D.
\set ON_ERROR_STOP on
-- every payer has its own name: a name that repeats is classified as 'recorrente' and is not a sale
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
create or replace function public.banco_pix_atrasado_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 30) $$;
-- vendido, received and missing of a day, as the app shows them
create or replace function pg_temp.pix(u uuid, d int) returns numeric language sql as $$ select pix_sales from public.daily_sales where user_id = u and date = t.dia(d) $$;
create or replace function pg_temp.falta(u uuid, d int) returns numeric language sql as $$ select total_debt from public.daily_sales where user_id = u and date = t.dia(d) $$;
create or replace function pg_temp.movidos(u uuid) returns numeric language sql as $$ select count(*)::numeric from public.banco_pix_atrasado where user_id = u $$;
-- a seller: P tapped 100 and the bank saw 70 (30 missing); D started at 12:00, tapped p_d and the bank saw p_d
create or replace function pg_temp.cenario(p_nome text, p_d numeric default 50, out u uuid, out c uuid) language plpgsql as $$
begin
  u := t.vendedor(p_nome);
  c := t.conexao(u, 'Nubank', t.hora(20, '09:00'));
  perform t.foco(u, 2, '12:00', '18:00', 100);
  perform t.pix(c, t.hora(2, '13:00'), 70, 'CLIENTE UM');
  perform t.foco(u, 1, '12:00', '18:00', p_d);
  perform t.pix(c, t.hora(1, '13:00'), 50, 'CLIENTE DOIS');
end $$;

begin;
-- A the case Rick reported: 30 arrives the next morning, before he starts selling
select u as a, c as ca from pg_temp.cenario('Atraso A') \gset
select t.pix(:'ca', t.hora(1, '08:00'), 30, 'CLIENTE ATRASADO');
select t.igual('A0 before: today gets 80 and yesterday misses 30 (the same money twice)', t.caiu(:'a', 1), 80);
select public.banco_reconciliar(:'a');
select t.igual('A1 yesterday received 100', pg_temp.pix(:'a', 2), 100);
select t.igual('A2 yesterday misses nothing', pg_temp.falta(:'a', 2), 0);
select t.igual('A3 today keeps only its own 50', pg_temp.pix(:'a', 1), 50);
select t.igual('A4 today misses nothing either', pg_temp.falta(:'a', 1), 0);
select t.igual('A5 the bank of yesterday shows 100', t.caiu(:'a', 2), 100);
select t.igual('A6 the bank of today shows 50', t.caiu(:'a', 1), 50);
select t.igual('A7 both days together: the 150 that came in, once', (select sum(total) from public.banco_entradas_por_dia(:'a', t.dia(2), t.dia(1))), 150);
select t.igual('A8 a whole month asked at once gives the same', (select sum(total) from public.banco_entradas_por_dia(:'a', t.dia(20), t.dia(0))), 150);
select t.igual('A9 ranking of yesterday', (select valor from public.ranking_valor_dias(t.dia(2), t.dia(2), :'a')), 100);
select t.igual('A10 ranking of today', (select valor from public.ranking_valor_dias(t.dia(1), t.dia(1), :'a')), 50);
select t.igual('A11 recovered after closing (calote)', (select recuperado from public.calote_banco_de(:'a', t.dia(2), t.dia(2))), 30);
select t.logar(:'a');
select t.igual('A12 the bank check screen agrees: nothing missing', (select sum(faltou) from public.banco_conferencia(t.dia(2), t.dia(1))), 0);
select t.igual('A13 Dia de Vendas: yesterday 100', (select (x ->> 'caiu')::numeric from jsonb_array_elements(public.vender_conciliacao(7) -> 'dias') x where (x ->> 'dia')::date = t.dia(2)), 100);
select t.igual('A14 running again changes nothing', public.banco_reconciliar(:'a'), 0);
select t.igual('A15 one decision kept, with its reason', (select faltava + sobrava from public.banco_pix_atrasado where user_id = :'a'), 60);

-- B today needs the money: tapped 80 and the bank saw 80 with it. Yesterday is never fixed by breaking today
select u as b, c as cb from pg_temp.cenario('Atraso B', 80) \gset
select t.pix(:'cb', t.hora(1, '08:00'), 30, 'ANA ALMEIDA');
select public.banco_reconciliar(:'b');
select t.igual('B1 stays today', t.caiu(:'b', 1), 80);
select t.igual('B2 yesterday still misses 30', pg_temp.falta(:'b', 2), 30);

-- C after he started selling: no evidence, stays today
select u as c, c as cc from pg_temp.cenario('Atraso C') \gset
select t.pix(:'cc', t.hora(1, '15:00'), 30, 'BRUNO BARROS');
select public.banco_reconciliar(:'c');
select t.igual('C1 a Pix after the start stays today', t.caiu(:'c', 1), 80);

-- D does not fit in what was missing
select u as d, c as cd from pg_temp.cenario('Atraso D') \gset
select t.pix(:'cd', t.hora(1, '08:00'), 31, 'CARLA CAMPOS');
select public.banco_reconciliar(:'d');
select t.igual('D1 31 does not fit in the 30 missing: stays today', t.caiu(:'d', 1), 81);

-- E a day off in the middle: the Pix of the day off is of the last sale; the one of the day after is not
select t.vendedor('Atraso E') as e \gset
select t.conexao(:'e', 'Nubank', t.hora(20, '09:00')) as ce \gset
select t.foco(:'e', 3, '12:00', '18:00', 100);
select t.pix(:'ce', t.hora(3, '13:00'), 60, 'DAVI DUARTE');
select t.foco(:'e', 1, '12:00', '18:00', 50);
select t.pix(:'ce', t.hora(1, '13:00'), 50, 'ELISA ESTEVES');
select t.pix(:'ce', t.hora(2, '09:00'), 10, 'CLIENTE FOLGA');
select t.pix(:'ce', t.hora(1, '08:00'), 30, 'CLIENTE DEPOIS');
select public.banco_reconciliar(:'e');
select t.igual('E1 the day off Pix goes to the last sale day (as before)', t.caiu(:'e', 3), 70);
select t.igual('E2 two days later it is not assumed late', t.caiu(:'e', 1), 80);

-- F the written name still comes first, even when today needs the money
select u as f, c as cf from pg_temp.cenario('Atraso F', 80) \gset
insert into public.defcon_clients (user_id, date, amount, method, customer_name, created_at) values (:'f', t.dia(2), 30, 'pix', 'Maria Souza', t.hora(2, '12:30'));
select t.pix(:'cf', t.hora(1, '08:00'), 30, 'MARIA SOUZA');
select public.banco_reconciliar(:'f');
select t.igual('F1 the name settles yesterday', pg_temp.falta(:'f', 2), 0);
select t.igual('F2 the automatic rule did not touch it', pg_temp.movidos(:'f'), 0);
-- F3 the name already covered yesterday: another loose Pix is not taken to a day that misses nothing
select u as f3, c as cf3 from pg_temp.cenario('Atraso F3') \gset
insert into public.defcon_clients (user_id, date, amount, method, customer_name, created_at) values (:'f3', t.dia(2), 30, 'pix', 'Maria Souza', t.hora(2, '12:30'));
select t.pix(:'cf3', t.hora(1, '08:00'), 30, 'MARIA SOUZA');
select t.pix(:'cf3', t.hora(1, '09:30'), 30, 'OUTRO CLIENTE');
select public.banco_reconciliar(:'f3');
select t.igual('F3 the debt is not paid twice', pg_temp.movidos(:'f3'), 0);
select t.igual('F4 the other Pix stays today', t.caiu(:'f3', 1), 80);

-- G the same Pix read through two banks' connections: one entry, moved once
select u as g, c as cg from pg_temp.cenario('Atraso G') \gset
select t.conexao(:'g', 'Inter', t.hora(20, '09:00')) as cg2 \gset
select t.pix(:'cg', t.hora(1, '08:00'), 30, 'MESMO CLIENTE');
select t.pix(:'cg2', t.hora(1, '08:00'), 30, 'MESMO CLIENTE');
select public.banco_reconciliar(:'g');
select t.igual('G1 two connections, one Pix: yesterday 100', t.caiu(:'g', 2), 100);
select t.igual('G2 ...and today 50', t.caiu(:'g', 1), 50);
-- G3 two real banks: the late one came in the other bank
select u as g3, c as cg3 from pg_temp.cenario('Atraso G3') \gset
select t.conexao(:'g3', 'Inter', t.hora(20, '09:00')) as cg4 \gset
select t.pix(:'cg4', t.hora(1, '08:00'), 30, 'HUGO ALMEIDA');
select public.banco_reconciliar(:'g3');
select t.igual('G3 the late Pix of the second bank also goes back', t.caiu(:'g3', 2), 100);

-- H card machine and own transfer are never a late Pix
select u as h, c as ch from pg_temp.cenario('Atraso H') \gset
insert into public.auto_detected_sales (user_id, bank_connection_id, transaction_id, amount, description, transaction_date, transacted_at, is_pix)
values (:'h', :'ch', 'tx-maq-h', 30, 'Liberação de dinheiro', t.dia(1), t.hora(1, '08:00'), false);
select public.banco_reconciliar(:'h');
select t.igual('H1 card machine money stays on its day', t.caiu(:'h', 1), 80);
select u as h2, c as ch2 from pg_temp.cenario('Joana Prado Lima') \gset
select t.pix(:'ch2', t.hora(1, '08:00'), 30, 'JOANA PRADO LIMA');
select public.banco_reconciliar(:'h2');
select t.igual('H2 own transfer counts nowhere', (select sum(total) from public.banco_entradas_por_dia(:'h2', t.dia(2), t.dia(1))), 120);

-- I yesterday's sales ran past midnight: 00:40 is yesterday (as before) and 07:00 goes back too
select t.vendedor('Atraso I') as i \gset
select t.conexao(:'i', 'Nubank', t.hora(20, '09:00')) as ci \gset
select t.foco(:'i', 2, '20:00', '23:59', 100);
update public.challenge_sessions set ended_at = t.hora(1, '01:30') where user_id = :'i' and date = t.dia(2);
select t.foco(:'i', 1, '20:00', '23:00', 50);
select t.pix(:'ci', t.hora(2, '21:00'), 40, 'IVONE BARROS'), t.pix(:'ci', t.hora(1, '00:40'), 30, 'JONAS CAMPOS'), t.pix(:'ci', t.hora(1, '07:00'), 30, 'KARINA DUARTE'), t.pix(:'ci', t.hora(1, '21:00'), 50, 'LUCAS ESTEVES');
select public.banco_reconciliar(:'i');
select t.igual('I1 a night that crosses midnight closes at 100', t.caiu(:'i', 2), 100);

-- J a session left open, on either day: nothing moves (that day is not rebuilt, money would vanish)
select u as j, c as cj from pg_temp.cenario('Atraso J') \gset
update public.challenge_sessions set ended_at = null, status = 'active' where user_id = :'j' and date = t.dia(2);
select t.pix(:'cj', t.hora(1, '08:00'), 30, 'MARTA FONSECA');
select u as j2, c as cj2 from pg_temp.cenario('Atraso J2') \gset
update public.challenge_sessions set ended_at = null, status = 'active' where user_id = :'j2' and date = t.dia(1);
select t.pix(:'cj2', t.hora(1, '08:00'), 30, 'NILTON GUEDES');
select public.banco_reconciliar(:'j'), public.banco_reconciliar(:'j2');
select t.igual('J1 open yesterday: stays today', t.caiu(:'j', 1), 80);
select t.igual('J2 open today: waits', t.caiu(:'j2', 1), 80);

-- K two days in a row missing: the Pix only reaches the day right before
select t.vendedor('Atraso K') as k \gset
select t.conexao(:'k', 'Nubank', t.hora(20, '09:00')) as ck \gset
select t.foco(:'k', 3, '12:00', '18:00', 100), t.foco(:'k', 2, '12:00', '18:00', 100), t.foco(:'k', 1, '12:00', '18:00', 50);
select t.pix(:'ck', t.hora(3, '13:00'), 70, 'OLGA ALMEIDA'), t.pix(:'ck', t.hora(2, '13:00'), 80, 'PEDRO BARROS'), t.pix(:'ck', t.hora(1, '13:00'), 50, 'QUITERIA CAMPOS'), t.pix(:'ck', t.hora(1, '08:00'), 20, 'RENATO DUARTE');
select public.banco_reconciliar(:'k');
select t.igual('K1 yesterday is complete', pg_temp.falta(:'k', 2), 0);
select t.igual('K2 the day before yesterday still misses 30', pg_temp.falta(:'k', 3), 30);
select t.igual('K3 nothing lost: 220 in the three days', (select sum(total) from public.banco_entradas_por_dia(:'k', t.dia(3), t.dia(1))), 220);

-- L three Pix within one hour: he was already selling before opening the day
select u as l, c as cl from pg_temp.cenario('Atraso L') \gset
select t.pix(:'cl', t.hora(1, '10:00'), 10, 'SONIA ESTEVES'), t.pix(:'cl', t.hora(1, '10:20'), 11, 'TIAGO FONSECA'), t.pix(:'cl', t.hora(1, '10:50'), 9, 'URSULA GUEDES');
select public.banco_reconciliar(:'l');
select t.igual('L1 a run of sales before opening stays today', t.caiu(:'l', 1), 80);
-- L2 two loose ones that fit together both go; the third that would pass the limit stays
select u as l2, c as cl2 from pg_temp.cenario('Atraso L2') \gset
select t.pix(:'cl2', t.hora(1, '07:00'), 10, 'VITOR ALMEIDA'), t.pix(:'cl2', t.hora(1, '08:30'), 20, 'WANDA BARROS'), t.pix(:'cl2', t.hora(1, '10:00'), 5, 'XISTO CAMPOS');
select public.banco_reconciliar(:'l2');
select t.igual('L2 never more than what was missing', t.caiu(:'l2', 2), 100);
select t.igual('L3 the rest stays today', t.caiu(:'l2', 1), 55);

-- M a day edited by hand is the seller's word
select u as m, c as cm from pg_temp.cenario('Atraso M') \gset
update public.daily_sales set pix_manual = true where user_id = :'m' and date = t.dia(2);
select t.pix(:'cm', t.hora(1, '08:00'), 30, 'YARA DUARTE');
select public.banco_reconciliar(:'m');
select t.igual('M1 yesterday by hand: stays today', t.caiu(:'m', 1), 80);

-- N cash adjustment today (30 tapped as Pix were cash, the bank shows them): not money left over
select u as n, c as cn from pg_temp.cenario('Atraso N', 80) \gset
update public.daily_sales set cash_sales = 30, pix_sales = 50 where user_id = :'n' and date = t.dia(1);
select t.pix(:'cn', t.hora(1, '08:00'), 30, 'ZILDA ESTEVES');
select public.banco_reconciliar(:'n');
select t.igual('N1 moved cash is the same sale, it does not pay yesterday', pg_temp.movidos(:'n'), 0);

-- O before the rule date nothing changes
select t.vendedor('Atraso O') as o \gset
select t.conexao(:'o', 'Nubank', t.hora(60, '09:00')) as co \gset
select t.foco(:'o', 35, '12:00', '18:00', 100), t.foco(:'o', 34, '12:00', '18:00', 50);
select t.pix(:'co', t.hora(35, '13:00'), 70, 'ANA FONSECA'), t.pix(:'co', t.hora(34, '13:00'), 50, 'BRUNO GUEDES'), t.pix(:'co', t.hora(34, '08:00'), 30, 'CARLA ALMEIDA');
select public.banco_reconciliar(:'o', t.dia(40));
select t.igual('O1 history is not rewritten', t.caiu(:'o', 34), 80);
commit;

-- Q the decision is taken back when it stops being true: he taps today a sale he had forgotten
begin;
select t.igual('Q0 decided in A', pg_temp.movidos(:'a'), 1);
insert into public.defcon_sales (user_id, session_id, amount, method) select :'a', id, 30, 'pix' from public.challenge_sessions where user_id = :'a' and date = t.dia(1);
select public.banco_reconciliar(:'a');
select t.igual('Q1 today needs it now: the Pix comes back', t.caiu(:'a', 1), 80);
select t.igual('Q2 yesterday misses 30 again', pg_temp.falta(:'a', 2), 30);
select t.igual('Q3 no decision left', pg_temp.movidos(:'a'), 0);
commit;

-- R nobody but the server reads or decides
select t.igual('R1 a seller cannot read the table', t.linhas_como('authenticated', :'g', 'select 1 from public.banco_pix_atrasado'), -1);
select t.verdade('R2 a seller cannot run the decision', not has_function_privilege('authenticated', 'public.banco_pix_atrasado_decidir(uuid, date)', 'execute'));
select t.verdade('R3 nor read the bank base of someone', not has_function_privilege('authenticated', 'public.banco_entradas_base(uuid, date, date)', 'execute') and not has_function_privilege('anon', 'public.banco_entradas_detalhe(uuid, date, date)', 'execute'));

-- S a homologated ranking never changes
begin;
select u as s, c as cs from pg_temp.cenario('Atraso S') \gset
select t.pix(:'cs', t.hora(1, '08:00'), 30, 'DAVI BARROS');
insert into public.premio_fechamento (tipo, inicio, fim, user_id, posicao, valor, dias, verificado, leva_premio, congelado_em, status, homologado_em)
values ('semana', t.dia(8), t.dia(2), :'s', 1, 70, 1, true, true, now(), 'homologado', now());
select public.banco_reconciliar(:'s');
select t.igual('S1 yesterday is in a homologated week: nothing moves into it', t.caiu(:'s', 2), 70);
select t.igual('S2 a decision made before the homologation is kept as it was', pg_temp.movidos(:'g'), 1);
commit;

-- T rollback gives the old answer back and leaves nothing behind
\ir ../../rollback/rollback_20270101130000_pix_atrasado_automatico.sql
select t.igual('T1 after the rollback the Pix is counted today again', t.caiu(:'g', 1), 80);
select public.banco_reconciliar(:'g');
select t.igual('T2 ...and the next bank read redoes yesterday', pg_temp.falta(:'g', 2), 30);
select t.verdade('T3 nothing left behind', to_regclass('public.banco_pix_atrasado') is null and to_regproc('public.banco_entradas_base') is null and to_regproc('public.banco_pix_atrasado_decidir') is null);
\ir ../../migrations/20270101130000_pix_atrasado_automatico.sql
select t.igual('T4 it can be applied again', t.caiu(:'g', 1), 80);
