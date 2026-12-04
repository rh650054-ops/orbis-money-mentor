-- Affiliate code without invisible characters (04/12/2026). Fictional data.
\set ON_ERROR_STOP on
create table if not exists public.leads (id bigserial primary key, nome text, whatsapp text, email text, ref text, created_at timestamptz default now());
create table if not exists public.orbis_atribuicao (user_id uuid primary key, code text, prova text);
-- a lead that already exists with the invisible character stays as it is (history)
insert into public.leads (nome, ref) values ('antigo', E'ALEFF59⁠');
\ir ../../migrations/20261204130000_ref_afiliado_sem_invisivel.sql

insert into public.leads (nome, ref) values ('novo', E'ALEFF59⁠'), ('sem', null), ('so_invisivel', E'⁠');
insert into public.orbis_atribuicao (user_id, code) values (gen_random_uuid(), E'CARLOS45⁠');
select t.verdade('R1 a code with an invisible character is stored clean',
  (select ref from public.leads where nome = 'novo') = 'ALEFF59');
select t.verdade('R2 zero-width, BOM, no-break space and spaces are removed',
  public.ref_limpo(E'﻿ IARA5​  ') = 'IARA5');
select t.verdade('R3 a normal code is unchanged, case included', public.ref_limpo('Rick5') = 'Rick5');
select t.verdade('R4 a lead without code stays without code',
  (select count(*) from public.leads where nome in ('sem', 'so_invisivel') and ref is null) = 2);
select t.verdade('R5 the attribution of a sign-up is stored clean',
  exists (select 1 from public.orbis_atribuicao where code = 'CARLOS45'));
select t.verdade('R6 history is untouched: the old lead keeps its stored code',
  (select ref from public.leads where nome = 'antigo') = E'ALEFF59⁠');
select t.verdade('R7 the panel now counts both spellings under one code',
  (select count(*) from public.leads where upper(public.ref_limpo(ref)) = 'ALEFF59') = 2);
select t.verdade('R8 the panel reads every affiliate code through the same cleaning',
  (select (length(prosrc) - length(replace(prosrc, 'ref_limpo(', ''))) / length('ref_limpo(') from pg_proc where proname = 'orbis_painel_periodo') = 5
  and (select prosrc not like '%trim(l.ref)%' and prosrc not like '%trim(code)%' from pg_proc where proname = 'orbis_painel_periodo'));
select t.verdade('R9 the panel counts subscribers by unique customer and add-ons apart',
  (select prosrc like '%assinantes_unicos%' and prosrc like '%adicionais_clientes%' and prosrc like '%count(distinct a.pessoa)%' from pg_proc where proname = 'orbis_painel_periodo'));
