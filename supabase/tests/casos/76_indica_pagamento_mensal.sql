-- VANT Indica monthly payment cycle (Rick, 01/12/2026): paid on day 10 (next business day),
-- requests up to day 5 go to that month, later ones to the next; nothing else changes.
\set ON_ERROR_STOP on
\ir ../schema/11_parceiros.sql
create or replace function public.is_orbis_crm() returns boolean language sql stable as $$
  select coalesce(current_setting('teste.crm', true), '') = 'on' or public.is_orbis_admin() $$;
\ir ../../migrations/20261130170000_vant_indica.sql
create temp table cfg_antes as select chave, valor from public.parc_config where chave not like 'indica_%';
\ir ../../migrations/20261201110000_indica_pagamento_mensal.sql

create or replace function pg_temp.erro(p_sql text) returns text language plpgsql as $$
begin execute p_sql; return 'sem erro'; exception when others then return sqlerrm; end $$;
create or replace function pg_temp.ciclo(p text) returns text language sql as $$
  select to_char(c.pagar_em, 'YYYY-MM-DD') || ' corte ' || to_char(c.corte, 'YYYY-MM-DD') from public.indica_ciclo(p::timestamptz) c $$;

-- ============================================================ A) the calendar
select t.verdade('A1 up to day 5 (23:59 Brasília) → day 10 of the same month',
  pg_temp.ciclo('2026-12-05 23:59-03') = '2026-12-10 corte 2026-12-05');
select t.verdade('A2 after day 5 → next month; 10/01/2027 is a Sunday → Monday 11/01',
  pg_temp.ciclo('2026-12-06 00:01-03') = '2027-01-11 corte 2027-01-05');
select t.verdade('A3 day 5 23:30 Brasília is already day 6 in UTC: still this month', pg_temp.ciclo('2026-12-06 02:30+00') = '2026-12-10 corte 2026-12-05');
select t.verdade('A4 10/01/2026 Saturday → Monday 12/01', pg_temp.ciclo('2026-01-02 10:00-03') = '2026-01-12 corte 2026-01-05');
select t.verdade('A5 10/04/2027 Saturday → Monday 12/04', pg_temp.ciclo('2027-04-01 10:00-03') = '2027-04-12 corte 2027-04-05');
select t.verdade('A6 national holidays are not business days (Good Friday, Corpus Christi, Carnival, 12/10, 25/12)',
  not public.indica_dia_util('2026-04-03') and not public.indica_dia_util('2026-06-04') and not public.indica_dia_util('2027-02-08')
  and not public.indica_dia_util('2027-02-09') and not public.indica_dia_util('2026-10-12') and not public.indica_dia_util('2026-12-25'));
select t.verdade('A7 an ordinary weekday is a business day', public.indica_dia_util('2026-12-10') and public.indica_dia_util('2027-02-10'));
select t.verdade('A8 a holiday moves the payment to the next business day (12/10/2026 → 13/10)',
  public.indica_proximo_dia_util('2026-10-12') = '2026-10-13');

-- ============================================================ B) withdrawals get their cycle on the server
insert into auth.users (id) values (md5('afil')::uuid), (md5('afil2')::uuid);
insert into public.profiles (user_id, nickname, email, created_at) values (md5('afil')::uuid, 'Afil Um', 'a1@t', now()), (md5('afil2')::uuid, 'Afil Dois', 'a2@t', now());
insert into public.parceiros (code, slug, nome, tipo, user_id, status, comissao, recorrente, pct_recorrente, pct_bonus_primeira)
values ('AFIL0001', 'AFIL0001', 'Afil Um', 'indica', md5('afil')::uuid, 'ativo', 30, false, 0, 0),
       ('AFIL0002', 'AFIL0002', 'Afil Dois', 'indica', md5('afil2')::uuid, 'ativo', 30, false, 0, 0);
insert into public.parc_saques (code, user_id, valor, pix_tipo, pix_chave, pix_mascarado, solicitado_em, pagar_em)
values ('AFIL0001', md5('afil')::uuid, 60, 'cpf', '12345678909', '***', '2026-12-05 22:00-03', '2030-01-01'),
       ('AFIL0002', md5('afil2')::uuid, 90, 'cpf', '12345678909', '***', '2026-12-06 09:00-03', null);
select t.verdade('B1 request on 05/12 → paid 10/12 (a date sent by the client is ignored)',
  (select pagar_em from public.parc_saques where code = 'AFIL0001') = '2026-12-10');
select t.verdade('B2 request on 06/12 → paid 11/01/2027', (select pagar_em from public.parc_saques where code = 'AFIL0002') = '2027-01-11');
insert into public.parc_cobrancas (purchase_id, code, user_id, tipo, bruto, comissao, ocorreu_em, status, saque_id, origem)
select 'P-' || code, code, user_id, 'indica', valor / 0.3, valor, now(), 'confirmada', id, 'hotmart' from public.parc_saques;

-- ============================================================ C) affiliate panel
select t.logar(md5('afil')::uuid);
select t.verdade('C1 panel shows the next payment and the request deadline, no "3 business days"',
  (public.indica_painel() -> 'regras') ? 'proximo_pagamento' and (public.indica_painel() -> 'regras') ? 'prazo_pedido'
  and not ((public.indica_painel() -> 'regras') ? 'prazo_dias_uteis')
  and (public.indica_painel() #>> '{regras,dia_pagamento}')::int = 10 and (public.indica_painel() #>> '{regras,dia_corte}')::int = 5);
select t.verdade('C2 the open withdrawal says when it is paid', public.indica_painel() #>> '{saques,0,pagar_em}' = '10/12/2026');
select t.verdade('C3 everything else in the panel is still there (balance, minimum, link)',
  public.indica_painel() ? 'saldo' and (public.indica_painel() ->> 'saque_minimo')::numeric = 50 and public.indica_painel() ? 'link');
select t.verdade('C4 terms version moved to 2026-12-01 (joining needs the new text)', public.parc_cfg('indica_termos_versao') #>> '{}' = '2026-12-01');

-- ============================================================ D) CRM: cycles and totals
select set_config('teste.crm', 'on', false);
select t.verdade('D1 two cycles, each with the total to pay',
  (select count(*) from jsonb_array_elements(public.crm_indica_resumo('2026-11-01', '2027-01-31') -> 'ciclos')) = 2
  and (public.crm_indica_resumo('2026-11-01', '2027-01-31') #>> '{ciclos,0,pagar_em}') = '2026-12-10'
  and (public.crm_indica_resumo('2026-11-01', '2027-01-31') #>> '{ciclos,0,valor}')::numeric = 60
  and (public.crm_indica_resumo('2026-11-01', '2027-01-31') #>> '{ciclos,1,valor}')::numeric = 90);
select t.verdade('D2 the old summary fields are still there', public.crm_indica_resumo('2026-11-01', '2027-01-31') ? 'saques'
  and public.crm_indica_resumo('2026-11-01', '2027-01-31') ? 'por_parceiro');
select t.verdade('D3 each withdrawal carries its payment date in the queue',
  (select count(*) from jsonb_array_elements(public.crm_indica_saques()) e where e ? 'pagar_em') = 2);
-- the day of Brasília, like the function: from 21h on, current_date (UTC) is already tomorrow
update public.parc_saques set pagar_em = (now() at time zone 'America/Sao_Paulo')::date - 1 where code = 'AFIL0001';
select t.verdade('D4 "late" = still open after its payment date', (select bool_and(((e ->> 'atrasado')::boolean) = (e ->> 'code' = 'AFIL0001'))
  from jsonb_array_elements(public.crm_indica_saques()) e));
select set_config('teste.crm', '', false);
select t.verdade('D5 the CRM functions still refuse a common account',
  pg_temp.erro('select public.crm_indica_saques()') like '%sem acesso%' and pg_temp.erro($$select public.crm_indica_resumo('2026-12-01', '2026-12-31')$$) like '%sem acesso%');

-- ============================================================ E) nothing else changes
select t.verdade('E1 the base functions are closed to users',
  not has_function_privilege('authenticated', 'public.indica_painel_base()', 'execute')
  and not has_function_privilege('authenticated', 'public.crm_indica_saques_base()', 'execute')
  and not has_function_privilege('authenticated', 'public.crm_indica_resumo_base(date, date, text)', 'execute'));
select t.verdade('E2 the public functions are still open to logged-in users',
  has_function_privilege('authenticated', 'public.indica_painel()', 'execute')
  and has_function_privilege('authenticated', 'public.crm_indica_resumo(date, date, text)', 'execute'));
select t.verdade('E3 commission rules untouched (30%, R$ 50, real commissions never auto-release)',
  public.parc_cfg_num('indica_pct') = 30 and public.parc_cfg_num('indica_saque_minimo') = 50
  and not coalesce((public.parc_cfg('indica_libera_real_automatico'))::boolean, false));
select t.verdade('E4 no config of the old partners changed',
  (select count(*) from cfg_antes a join public.parc_config c using (chave, valor)) = (select count(*) from cfg_antes));

-- ============================================================ F) rollback puts back the 3-business-days panel
select t.logar(null);
\ir ../../rollback/20261201110000_indica_pagamento_mensal_rollback.sql
select t.logar(md5('afil')::uuid);
select t.verdade('F1 after the rollback the panel has the old rule again and no cycle',
  (public.indica_painel() -> 'regras') ? 'prazo_dias_uteis' and not ((public.indica_painel() -> 'regras') ? 'proximo_pagamento'));
select t.verdade('F2 the withdrawals and their payment date are kept', (select count(*) from public.parc_saques where pagar_em is not null) = 2);
select t.verdade('F3 terms version back to 2026-11-30', public.parc_cfg('indica_termos_versao') #>> '{}' = '2026-11-30');
