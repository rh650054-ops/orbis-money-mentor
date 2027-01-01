-- Reading only the bank that can match gives the same links as reading 30 days (01/01/2027). Fictional data.
-- The previous version comes from the rollback file, kept under another name.
\set ON_ERROR_STOP on
set client_min_messages = warning;
select setseed(0.17);
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 60) $$;
alter function public.banco_recebimentos_vinculados(uuid, date, date) rename to novo_recebimentos_vinculados;
\ir ../../rollback/rollback_20270101150000_conferencia_nome_completo.sql
alter function public.banco_recebimentos_vinculados(uuid, date, date) rename to antigo_recebimentos_vinculados;
alter function public.novo_recebimentos_vinculados(uuid, date, date) rename to banco_recebimentos_vinculados;

-- sellers with few customers and sellers with many, payers that repeat (recurring), owe more than one sale,
-- pay in parts, are ignored, or come only in the description
begin;
create temp table gente (g int, u uuid, c uuid);
insert into gente select g, u, t.conexao(u, 'Nubank', t.hora(75, '09:00')) from (select g, t.vendedor('Nomes ' || g) as u from generate_series(1, 40) g offset 0) x;
create temp table nomes (i int, curto text, longo text);
insert into nomes values (1,'Ana Prado','ANA PRADO'),(2,'Bia Reis','BIA REIS LIMA'),(3,'Caio Melo','CAIO MELO'),(4,'Davi Luz','DAVI LUZ NETO'),
  (5,'Davi Luz Neto','DAVI LUZ'),(6,'José da Silva','JOSE SILVA'),(7,'Eva','EVA PINHO'),(8,'Gil Rocha','ROCHA GIL'),(9,'Ivo Nunes','IVO NUNES'),(10,'Lia Costa','LIA COSTA ME');
insert into public.defcon_clients (user_id, date, amount, method, customer_name, created_at)
  select u, t.dia(d), 10 * (1 + floor(random() * 4)), case when random() < 0.9 then 'pix' else 'dinheiro' end, (select curto from nomes where i = n), t.hora(d, '10:00')
    from (select u, floor(random() * 70)::int as d, 1 + floor(random() * 10)::int as n from gente, generate_series(1, 12) k where k <= 1 + g % 12) x;
select t.pix(c, t.hora(d, '11:00') + k * interval '1 minute', v::numeric, coalesce((select longo from nomes where i = n), 'OUTRO PAGADOR ' || chr(65 + k))) from (
  select c, k, floor(random() * 66)::int as d, 10 * (1 + floor(random() * 4)) as v, 1 + floor(random() * 14)::int as n from gente, generate_series(1, 14) k) x;
update public.auto_detected_sales a set status = 'ignored' from gente g where a.user_id = g.u and random() < 0.05;
commit;
-- every single day, every 6-day window and the long ones
create temp table janelas as select d as de, d as ate from generate_series(0, 62) d
  union all select d + 5, d from generate_series(0, 60, 3) d union all select 60, 0 union all select 30, 0 union all select 75, 0;
create temp table comparado as
  select g.u, j.de, j.ate,
         (select coalesce(jsonb_agg(to_jsonb(x) order by x.transaction_id, x.cliente_id), '[]') from public.banco_recebimentos_vinculados(g.u, t.dia(j.de), t.dia(j.ate)) x) as novo,
         (select coalesce(jsonb_agg(to_jsonb(x) order by x.transaction_id, x.cliente_id), '[]') from public.antigo_recebimentos_vinculados(g.u, t.dia(j.de), t.dia(j.ate)) x) as antigo
    from gente g cross join janelas j;
select t.igual('C1 same links in every window of every seller', (select count(*) from comparado where novo is distinct from antigo), 0);
select t.verdade('C2 there were links and empty answers to compare', (select count(*) filter (where antigo <> '[]') > 100 and count(*) filter (where antigo = '[]') > 100 from comparado));
select t.verdade('C3 permissions did not change', not has_function_privilege('authenticated', 'public.banco_recebimentos_vinculados(uuid, date, date)', 'execute'));
