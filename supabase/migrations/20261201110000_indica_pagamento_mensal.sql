-- VANT Indica: monthly payment cycle (Rick, 01/12/2026). Replaces ONLY the payment deadline.
--
--   * Payments happen once a month, on day 10, by Pix. If day 10 is not a business day (weekend or
--     national holiday, banks closed), the payment is on the next business day.
--   * A withdrawal requested up to day 5 (23:59 Brasília) is paid on day 10 of that month; a later
--     one goes to the next month's cycle.
--   * Unchanged: 30% on the first eligible payment, R$ 50 minimum, the whole available balance,
--     balances under R$ 50 keep accumulating, only released commissions can be withdrawn, real
--     commissions still never release by themselves (indica_libera_real_automatico stays as it is).
--   * Old partners and influencers: untouched (nothing here reads or writes their rows).
--
-- How: each withdrawal gets its payment date (parc_saques.pagar_em) when it is created, by a trigger,
-- so indica_pedir_saque is not rewritten. indica_painel, crm_indica_saques and crm_indica_resumo keep
-- their body (renamed *_base, closed to users) and the public functions add the cycle on top.
-- What is removed: the "3 business days" deadline (panel rule, terms, CRM late flag). Its config row
-- (indica_prazo_pagamento_dias_uteis) stays in the table, unused, for the rollback.
-- Rollback: supabase/rollback/20261201110000_indica_pagamento_mensal_rollback.sql

insert into public.parc_config (chave, valor, descricao) values
  ('indica_dia_pagamento', '10', 'VANT Indica: dia do mês em que os saques são pagos por Pix (próximo dia útil se não for útil)'),
  ('indica_dia_corte', '5', 'VANT Indica: saque pedido até este dia (23:59 de Brasília) entra no pagamento do mesmo mês; depois, no próximo')
on conflict (chave) do nothing;
-- new terms: participants accept the version with the monthly rule
update public.parc_config set valor = '"2026-12-01"' where chave = 'indica_termos_versao';

-- ------------------------------------------------------------------ business days
-- National holidays with banks closed: fixed dates + Carnival (Mon, Tue), Good Friday, Corpus Christi.
create or replace function public.indica_pascoa(p_ano int) returns date
language plpgsql immutable as $$
declare a int := p_ano % 19; b int := p_ano / 100; c int := p_ano % 100; d int := b / 4; e int := b % 4;
        f int := (b + 8) / 25; g int := (b - f + 1) / 3; h int := (19 * a + b - d - g + 15) % 30;
        i int := c / 4; k int := c % 4; l int := (32 + 2 * e + 2 * i - h - k) % 7; m int := (a + 11 * h + 22 * l) / 451;
        mes int := (h + l - 7 * m + 114) / 31; dia int := ((h + l - 7 * m + 114) % 31) + 1;
begin
  return make_date(p_ano, mes, dia);
end $$;

create or replace function public.indica_dia_util(p_dia date) returns boolean
language sql immutable as $$
  select extract(isodow from p_dia) < 6
     and to_char(p_dia, 'MM-DD') not in ('01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25')
     and p_dia not in (public.indica_pascoa(extract(year from p_dia)::int) - 48,   -- Carnival Monday
                       public.indica_pascoa(extract(year from p_dia)::int) - 47,   -- Carnival Tuesday
                       public.indica_pascoa(extract(year from p_dia)::int) - 2,    -- Good Friday
                       public.indica_pascoa(extract(year from p_dia)::int) + 60)   -- Corpus Christi
$$;

create or replace function public.indica_proximo_dia_util(p_dia date) returns date
language plpgsql immutable as $$
declare d date := p_dia;
begin
  while not public.indica_dia_util(d) loop d := d + 1; end loop;
  return d;
end $$;

-- The cycle a withdrawal requested at p_em belongs to: its payment date and its request deadline.
create or replace function public.indica_ciclo(p_em timestamptz default now(), out pagar_em date, out corte date)
language plpgsql stable security definer set search_path to 'public' as $$
declare v_dia date := (p_em at time zone 'America/Sao_Paulo')::date;
        v_pag int := coalesce(public.parc_cfg_num('indica_dia_pagamento'), 10)::int;
        v_cor int := coalesce(public.parc_cfg_num('indica_dia_corte'), 5)::int;
        v_mes date := date_trunc('month', v_dia)::date;
begin
  if extract(day from v_dia) > v_cor then v_mes := (v_mes + interval '1 month')::date; end if;
  corte := v_mes + (v_cor - 1);
  pagar_em := public.indica_proximo_dia_util(v_mes + (v_pag - 1));
end $$;

revoke all on function public.indica_pascoa(int), public.indica_dia_util(date), public.indica_proximo_dia_util(date),
  public.indica_ciclo(timestamptz) from public, anon, authenticated;

-- ------------------------------------------------------------------ the payment date of each withdrawal
alter table public.parc_saques add column if not exists pagar_em date;

create or replace function public.parc_saques_ciclo() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  new.pagar_em := (public.indica_ciclo(coalesce(new.solicitado_em, now()))).pagar_em;   -- decided here, never by the client
  return new;
end $$;
revoke all on function public.parc_saques_ciclo() from public, anon, authenticated;
drop trigger if exists parc_saques_ciclo on public.parc_saques;
create trigger parc_saques_ciclo before insert on public.parc_saques for each row execute function public.parc_saques_ciclo();

update public.parc_saques set pagar_em = (public.indica_ciclo(solicitado_em)).pagar_em where pagar_em is null;

-- ------------------------------------------------------------------ affiliate panel
alter function public.indica_painel() rename to indica_painel_base;
revoke all on function public.indica_painel_base() from public, anon, authenticated;

create or replace function public.indica_painel() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare p jsonb := public.indica_painel_base(); c record; v_code text;
begin
  if p is null then return null; end if;
  select * into c from public.indica_ciclo(now());
  if p ? 'regras' then
    p := jsonb_set(p, '{regras}', (p -> 'regras') - 'prazo_dias_uteis' || jsonb_build_object(
      'dia_pagamento', coalesce(public.parc_cfg_num('indica_dia_pagamento'), 10),
      'dia_corte', coalesce(public.parc_cfg_num('indica_dia_corte'), 5),
      'proximo_pagamento', to_char(c.pagar_em, 'DD/MM/YYYY'),
      'prazo_pedido', to_char(c.corte, 'DD/MM/YYYY')));
  end if;
  if (p ->> 'participa')::boolean then
    v_code := p ->> 'codigo';
    p := jsonb_set(p, '{saques}', coalesce((select jsonb_agg(e || jsonb_build_object('pagar_em', to_char(s.pagar_em, 'DD/MM/YYYY')) order by o)
           from jsonb_array_elements(p -> 'saques') with ordinality x(e, o)
           left join public.parc_saques s on s.id = (e ->> 'id')::bigint and s.code = v_code), '[]'::jsonb));
  end if;
  return p;
end $$;
revoke all on function public.indica_painel() from public, anon;
grant execute on function public.indica_painel() to authenticated;

-- ------------------------------------------------------------------ CRM: withdrawals and cycles
alter function public.crm_indica_saques() rename to crm_indica_saques_base;
revoke all on function public.crm_indica_saques_base() from public, anon, authenticated;

-- "atrasado" now means: still open after its cycle's payment date
create or replace function public.crm_indica_saques() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  return coalesce((select jsonb_agg(e || jsonb_build_object(
      'pagar_em', s.pagar_em,
      'atrasado', s.status in ('solicitado', 'aprovado') and s.pagar_em < v_hoje) order by o)
    from jsonb_array_elements(public.crm_indica_saques_base()) with ordinality x(e, o)
    join public.parc_saques s on s.id = (e ->> 'id')::bigint), '[]'::jsonb);
end $$;

alter function public.crm_indica_resumo(date, date, text) rename to crm_indica_resumo_base;
revoke all on function public.crm_indica_resumo_base(date, date, text) from public, anon, authenticated;

-- the open withdrawals grouped by payment cycle, with the total the VANT has to pay in each
create or replace function public.crm_indica_resumo(p_de date, p_ate date, p_tipo text default 'todos') returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare r jsonb := public.crm_indica_resumo_base(p_de, p_ate, p_tipo); c record;
begin
  select * into c from public.indica_ciclo(now());
  return r || jsonb_build_object(
    'proximo_pagamento', c.pagar_em, 'prazo_pedido', c.corte,
    'ciclos', coalesce((select jsonb_agg(jsonb_build_object(
        'pagar_em', z.pagar_em, 'saques', z.n, 'homologacao', z.n_teste,
        'valor', z.valor, 'valor_real', z.valor_real) order by z.pagar_em)
      from (select s.pagar_em, count(*) n,
                   count(*) filter (where t.teste) n_teste,
                   coalesce(round(sum(t.valido), 2), 0) valor,
                   coalesce(round(sum(t.valido) filter (where not t.teste), 2), 0) valor_real
              from public.parc_saques s
              cross join lateral (select coalesce(sum(cb.comissao) filter (where cb.status = 'confirmada'), 0) valido,
                                         not exists (select 1 from public.parc_cobrancas x where x.saque_id = s.id and x.purchase_id not like 'TESTE-%') teste
                                    from public.parc_cobrancas cb where cb.saque_id = s.id) t
             where s.status in ('solicitado', 'aprovado')
             group by s.pagar_em) z), '[]'::jsonb));
end $$;

revoke all on function public.crm_indica_saques(), public.crm_indica_resumo(date, date, text) from public, anon;
grant execute on function public.crm_indica_saques(), public.crm_indica_resumo(date, date, text) to authenticated;
