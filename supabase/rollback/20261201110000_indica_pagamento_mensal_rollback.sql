-- Rollback of 20261201110000_indica_pagamento_mensal.sql (VANT Indica monthly payment cycle).
-- Puts back the "3 business days" panel/CRM exactly as before: drops the wrappers and renames the
-- *_base functions back. Keeps every withdrawal and its pagar_em column (data is never deleted).
-- NOT a migration: run by hand only with Rick's approval.
begin;
drop function if exists public.indica_painel();
alter function public.indica_painel_base() rename to indica_painel;
grant execute on function public.indica_painel() to authenticated;

drop function if exists public.crm_indica_saques();
alter function public.crm_indica_saques_base() rename to crm_indica_saques;
grant execute on function public.crm_indica_saques() to authenticated;

drop function if exists public.crm_indica_resumo(date, date, text);
alter function public.crm_indica_resumo_base(date, date, text) rename to crm_indica_resumo;
grant execute on function public.crm_indica_resumo(date, date, text) to authenticated;

drop trigger if exists parc_saques_ciclo on public.parc_saques;
drop function if exists public.parc_saques_ciclo();
drop function if exists public.indica_ciclo(timestamptz);
drop function if exists public.indica_proximo_dia_util(date);
drop function if exists public.indica_dia_util(date);
drop function if exists public.indica_pascoa(int);

update public.parc_config set valor = '"2026-11-30"' where chave = 'indica_termos_versao';
delete from public.parc_config where chave in ('indica_dia_pagamento', 'indica_dia_corte');
commit;
