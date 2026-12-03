-- VANT Quick gradual release (Rick, 28/11): waves of eligible Pro accounts, gated by the ledger's
-- shadow mode, dry run by default, reversible, paused when the plan ends. Fictional data.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('u-' || p)::uuid $$;
-- accounts: pro1 (5 DEFCON days), pro2 (1 day), sem_pro, teste (test account), velho (last DEFCON
-- 30 days ago), homolog (already switched on), bloq (blocked by hand)
insert into auth.users (id) select pg_temp.u(x) from unnest(array['pro1','pro2','sem_pro','teste','velho','homolog','bloq']) x on conflict do nothing;
insert into public.teste_pro (user_id) select pg_temp.u(x) from unnest(array['pro1','pro2','teste','velho','homolog','bloq']) x;
insert into public.contas_teste (user_id) values (pg_temp.u('teste'));
insert into public.defcon_persistencia_contas (user_id, ativo) values (pg_temp.u('homolog'), true);
insert into public.defcon_persistencia_contas (user_id, ativo, vant_quick_bloqueado) values (pg_temp.u('bloq'), false, true);
insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks)
select pg_temp.u('pro1'), t.dia(d), 300, 'completed', 2 from generate_series(1, 5) d;
insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks)
select pg_temp.u(x), t.dia(2), 300, 'completed', 2 from unnest(array['pro2','sem_pro','teste','homolog','bloq']) x;
insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks) values (pg_temp.u('velho'), t.dia(30), 300, 'completed', 2);
-- the fixture sessions above stand for old days (created before the switches are on)
update public.defcon_persistencia_config set marcar_novas = true, vant_quick = true;

-- B. who is eligible
select t.verdade('B1 eligible = Pro, active in 14 days, not test, never switched on or blocked; most active first',
  (select array_agg(user_id) from public.vant_quick_elegiveis()) = array[pg_temp.u('pro1'), pg_temp.u('pro2')]);

-- A. the shadow-mode gate
select t.verdade('A1 no measurement yet: the gate is closed (sem_medicao)',
  (public.vant_quick_sombra_ok() ->> 'ok')::boolean = false and public.vant_quick_sombra_ok() ->> 'motivo' = 'sem_medicao');
select t.verdade('A2 a confirmed wave is refused while the shadow mode has not approved',
  t.erro('select public.vant_quick_liberar_onda(1, 5, null, true)') like '%sombra_nao_aprovada: sem_medicao%');
select t.verdade('A3 the dry run still answers, and lists who would enter',
  (public.vant_quick_liberar_onda(1, 5) -> 'contas') = jsonb_build_array(left(pg_temp.u('pro1')::text, 8), left(pg_temp.u('pro2')::text, 8))
  and (public.vant_quick_liberar_onda(1, 5) ->> 'confirmado')::boolean = false);
-- 03/12 (Rick): the gate measures the sessions that really use Quick (server totals) and needs real
-- use of the native buttons. 10 fictional sellers x 3 days = 30 server-total sessions, all equal.
insert into auth.users (id) select pg_temp.u('q' || i) from generate_series(1, 10) i on conflict do nothing;
insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks)
select pg_temp.u('q' || i), t.dia(d), 300, 'completed', 2 from generate_series(1, 10) i, generate_series(1, 3) d;
begin;
select set_config('vant.recalculando', '1', true);  -- fixture only: mark them as server-total sessions
update public.challenge_sessions set totais_servidor = true where user_id in (select pg_temp.u('q' || i) from generate_series(1, 10) i);
commit;
insert into public.defcon_sombra (data, session_id, user_id, item, gravado, derivado, diferenca, classe)
select cs.date, cs.id, cs.user_id, 'total_sessao', 100, 100, 0, 'igual'
  from public.challenge_sessions cs where cs.totais_servidor;
select t.verdade('A4 30 Quick sessions with no divergence but NO native button use: still closed (absence of use is not stability)',
  public.vant_quick_sombra_ok() ->> 'motivo' = 'criterio_reprovado'
  and exists (select 1 from jsonb_array_elements(public.vant_quick_sombra_ok() -> 'criterios') c
               where c ->> 'criterio' = 'sessoes com registro pelos botoes nativos' and not (c ->> 'ok')::boolean));
-- native registrations (Live Activity / widget) in 10 sessions of 4 sellers
insert into public.defcon_abordagens (id, user_id, session_id, block_index, origem, criado_em)
select gen_random_uuid(), x.user_id, x.id, 0, 'atividade', now()
  from (select cs.* from public.challenge_sessions cs
         where cs.totais_servidor and cs.user_id in (select pg_temp.u('q' || i) from generate_series(1, 4) i)
         order by cs.user_id, cs.date limit 10) x;
select t.verdade('A4b with real use of the native buttons (10 sessions, 4 sellers): the gate opens',
  (public.vant_quick_sombra_ok() ->> 'ok')::boolean);
-- an OLD-app session (the phone adds up) with an unexplained day-total divergence
insert into public.defcon_sombra (data, session_id, user_id, item, gravado, derivado, diferenca, classe)
values (t.dia(1), gen_random_uuid(), gen_random_uuid(), 'total_sessao', 630, 677, -47, 'nao_explicada');
select t.verdade('A4c an old-app divergence does not decide the Quick gate, but stays reported under "legado"',
  (public.vant_quick_sombra_ok() ->> 'ok')::boolean
  and exists (select 1 from jsonb_array_elements(public.vant_quick_sombra_ok() -> 'legado') c
               where c ->> 'criterio' like 'divergencias financeiras nao explicadas (total do dia)%' and not (c ->> 'ok')::boolean));
-- an unexplained money divergence in a QUICK session
insert into public.defcon_sombra (data, session_id, user_id, item, gravado, derivado, diferenca, classe)
select cs.date, cs.id, cs.user_id, 'dinheiro_do_bloco', 120, 100, 20, 'nao_explicada'
  from public.challenge_sessions cs where cs.totais_servidor order by cs.date limit 1;
select t.verdade('A5 one unexplained money divergence in a Quick session closes it (criterio_reprovado)',
  public.vant_quick_sombra_ok() ->> 'motivo' = 'criterio_reprovado'
  and t.erro('select public.vant_quick_liberar_onda(1, 5, null, true)') like '%sombra_nao_aprovada: criterio_reprovado%');
delete from public.defcon_sombra where classe = 'nao_explicada';
update public.defcon_sombra set data = data - 5;
select t.verdade('A6 a stopped nightly job never counts as approval (medicao_parada)', public.vant_quick_sombra_ok() ->> 'motivo' = 'medicao_parada');
update public.defcon_sombra set data = data + 5;
select t.igual('A7 nothing was switched on by any refused or dry-run call',
  (select count(*) from public.defcon_persistencia_contas)::numeric, 2);

-- C. releasing
select t.verdade('C1 limit out of range is refused', t.erro('select public.vant_quick_liberar_onda(1, 26)') like '%limite_invalido%');
select (public.vant_quick_liberar_onda(1, 1, null, true) ->> 'quantidade')::int as n \gset c1_
select t.igual('C2 wave 1 with limit 1 takes the most active eligible account only', :c1_n, 1);
select t.verdade('C3 pro1 is switched on (same row as the homologation account) and recorded in wave 1',
  exists (select 1 from public.defcon_persistencia_contas where user_id = pg_temp.u('pro1') and ativo and not vant_quick_bloqueado)
  and (select onda from public.vant_quick_liberacao where user_id = pg_temp.u('pro1')) = 1);
select t.logar(pg_temp.u('pro1'));
select t.verdade('C4 VANT Quick answers "interativo" for pro1', (public.vant_quick_disponivel() ->> 'interativo')::boolean);
select t.logar(pg_temp.u('pro2'));
select t.verdade('C5 and not yet for pro2', not (public.vant_quick_disponivel() ->> 'interativo')::boolean);
insert into public.challenge_sessions (user_id, date, daily_goal, status, total_blocks) values (pg_temp.u('pro1'), t.dia(0), 300, 'active', 2);
select t.verdade('C6 pro1''s NEXT DEFCON session goes to the ledger; its old ones are untouched',
  (select totais_servidor from public.challenge_sessions where user_id = pg_temp.u('pro1') and date = t.dia(0))
  and not exists (select 1 from public.challenge_sessions where user_id = pg_temp.u('pro1') and date < t.dia(0) and totais_servidor));
select public.vant_quick_liberar_onda(2, 10, array[pg_temp.u('pro2'), pg_temp.u('sem_pro'), pg_temp.u('teste'), pg_temp.u('homolog'), pg_temp.u('pro1'), pg_temp.u('velho')], true) as r \gset c7_
select t.verdade('C7 an explicit list releases only the eligible account (pro2)',
  (:'c7_r'::jsonb -> 'contas') = jsonb_build_array(left(pg_temp.u('pro2')::text, 8)));
select t.verdade('C8 and says why each other account was refused',
  (select jsonb_object_agg(x ->> 'conta', x ->> 'motivo') from jsonb_array_elements(:'c7_r'::jsonb -> 'recusadas') x)
  = jsonb_build_object(left(pg_temp.u('sem_pro')::text, 8), 'sem_pro', left(pg_temp.u('teste')::text, 8), 'conta_teste',
                       left(pg_temp.u('homolog')::text, 8), 'ja_ligada_ou_bloqueada', left(pg_temp.u('pro1')::text, 8), 'ja_em_onda',
                       left(pg_temp.u('velho')::text, 8), 'sem_defcon_14_dias'));
select t.igual('C9 the manually blocked account never became eligible',
  (select count(*) from public.vant_quick_liberacao where user_id = pg_temp.u('bloq'))::numeric, 0);

-- D. the plan ends, then comes back
select t.logar(pg_temp.u('pro2'));
select (public.vant_quick_emitir('iphone-pro2-0001') ->> 'token') is not null as ok \gset d0_
reset role;
delete from public.teste_pro where user_id = pg_temp.u('pro2');
select t.verdade('D1 no longer Pro: the daily check pauses VANT Quick',
  (public.vant_quick_conferir_plano() ->> 'pausadas')::int = 1);
select t.logar(pg_temp.u('pro2'));
select t.verdade('D2 VANT Quick is off for pro2 and its iPhone credential is revoked',
  not (public.vant_quick_disponivel() ->> 'interativo')::boolean
  and not exists (select 1 from public.vant_quick_credenciais where user_id = pg_temp.u('pro2') and revogado_em is null));
select t.verdade('D3 the ledger stays on for pro2 (it is not a Pro benefit)',
  (select ativo from public.defcon_persistencia_contas where user_id = pg_temp.u('pro2')));
select t.igual('D4 running the check again changes nothing', (public.vant_quick_conferir_plano() ->> 'pausadas')::numeric, 0);
insert into public.teste_pro (user_id) values (pg_temp.u('pro2'));
select (public.vant_quick_conferir_plano() ->> 'retomadas')::int as n \gset d5_
select t.igual('D5 Pro again: the daily check resumes it', :d5_n, 1);
select t.verdade('D6 VANT Quick answers "interativo" again for pro2', (public.vant_quick_disponivel() ->> 'interativo')::boolean);

-- E. taking a wave back
select t.logar(pg_temp.u('pro1'));
select (public.vant_quick_emitir('iphone-pro1-0001') ->> 'token') is not null as ok \gset e0_
reset role;
select t.verdade('E1 the dry run counts and changes nothing',
  (public.vant_quick_recolher_onda(1) ->> 'contas')::int = 1
  and (select ativo from public.defcon_persistencia_contas where user_id = pg_temp.u('pro1')));
select (public.vant_quick_recolher_onda(1, true) ->> 'credenciais_revogadas')::int as n \gset e2_
select t.igual('E2 confirmed: the iPhone credential of pro1 is revoked', :e2_n, 1);
select t.logar(pg_temp.u('pro1'));
select t.verdade('E3 VANT Quick off and the ledger off for the next sessions',
  not (public.vant_quick_disponivel() ->> 'interativo')::boolean
  and not (select ativo from public.defcon_persistencia_contas where user_id = pg_temp.u('pro1')));
select t.verdade('E4 the session already in the ledger stays there (what VANT Quick registered stays protected)',
  (select totais_servidor from public.challenge_sessions where user_id = pg_temp.u('pro1') and date = t.dia(0)));
select t.verdade('E5 the daily plan check never lifts a taken-back wave',
  (public.vant_quick_conferir_plano() ->> 'retomadas')::int = 0
  and (select vant_quick_bloqueado from public.defcon_persistencia_contas where user_id = pg_temp.u('pro1')));
select t.igual('E6 taking the wave back twice is a no-op', (public.vant_quick_recolher_onda(1, true) ->> 'contas')::numeric, 0);
select t.verdade('E7 a taken-back account never re-enters a wave', not exists (select 1 from public.vant_quick_elegiveis() where user_id = pg_temp.u('pro1')));

-- F. only the operator
select t.verdade('F1 an app user cannot release', t.erro('select public.vant_quick_liberar_onda(9, 1)', 'authenticated', pg_temp.u('pro2')) like '42501|%');
select t.verdade('F2 nor take back', t.erro('select public.vant_quick_recolher_onda(2, true)', 'authenticated', pg_temp.u('pro2')) like '42501|%');
select t.igual('F3 nor read the waves', t.linhas_como('authenticated', pg_temp.u('pro2'), 'select * from public.vant_quick_liberacao'), -1);

-- G. monitoring
select t.verdade('G1 the summary shows both waves, wave 1 taken back, wave 2 active with its iPhone',
  (select (o ->> 'recolhidas')::int from jsonb_array_elements(public.vant_quick_liberacao_resumo() -> 'ondas') o where (o ->> 'onda')::int = 1) = 1
  and (select (o ->> 'ativas')::int from jsonb_array_elements(public.vant_quick_liberacao_resumo() -> 'ondas') o where (o ->> 'onda')::int = 2) = 1
  and (select (o ->> 'sessoes_no_livro')::int from jsonb_array_elements(public.vant_quick_liberacao_resumo() -> 'ondas') o where (o ->> 'onda')::int = 1) = 1);
-- H. account deletion takes its wave row with it
delete from auth.users where id = pg_temp.u('pro2');
select t.igual('H1 deleting the account removes it from the waves', (select count(*) from public.vant_quick_liberacao where user_id = pg_temp.u('pro2'))::numeric, 0);
