-- The faster versions answer exactly what the old ones did (01/01/2027). Fictional data.
-- The old ones come from the rollback file, kept under other names.
\set ON_ERROR_STOP on
set client_min_messages = warning;
create or replace function public.faturamento_regra_desde() returns date language sql stable set search_path = '' as $$ select ((now() at time zone 'America/Sao_Paulo')::date - 70) $$;
alter function public.banco_mesma_pessoa(text, text) rename to nova_mesma_pessoa;
alter function public.banco_recebimentos_vinculados(uuid, date, date) rename to novo_recebimentos_vinculados;
\ir ../../rollback/rollback_20270101110000_conferencia_no_tempo.sql
alter function public.banco_mesma_pessoa(text, text) rename to antiga_mesma_pessoa;
alter function public.banco_recebimentos_vinculados(uuid, date, date) rename to antigo_recebimentos_vinculados;
alter function public.nova_mesma_pessoa(text, text) rename to banco_mesma_pessoa;
alter function public.novo_recebimentos_vinculados(uuid, date, date) rename to banco_recebimentos_vinculados;

-- 1) names: every pair of a list full of traps (order, case, accents, connectives, short words, tabs, double
-- and non-breaking spaces, leading blanks, company endings, punctuation, empty)
create temp table nomes as
  select unnest(array['Ana Paula Souza','ANA PAULA SOUZA','souza ana paula','Ana Souza','Ana Paula','Ana','ana  paula   souza',' Ana Paula Souza',
    E'Ana\tPaula\tSouza', E'Ana\u00a0Paula Souza', E'Ana Paula\nSouza','Maria de Souza','Maria Souza','MARIA DA SOUZA','de souza maria','Mei Maria Souza','João Conceição','JOÃO CONCEIÇÃO',
    'Joao Conceicao','Jo Li Silva','Li Jo Silva Prado','Silva Prado','Prado Silva Ltda','LTDA Prado Silva','Dos Santos José','José dos Santos','Santos José','J. Santos José',
    'Anabela Paulada','Ana Paulada','Paula Ana','Comercial Prado & Silva ME','Prado Silva Comercial','','   ','x','Łukasz Nowak','Nowak Łukasz','İbrahim Kaya','Kaya İbrahim','Pix recebido de Ana','sa de me']) as n
  union all select null;
insert into nomes  -- and 150 random ones made from few words, so many pairs do match
  select string_agg((array['ana','Paula','SOUZA','silva','de','da','dos','José','jose','Li','Prado','ltda','Maria','Santos','me','Conceição','das','Rê'])[1 + floor(random() * 18)::int], (array[' ','  ',E'\t',' ',' '])[1 + floor(random() * 5)::int])
    from generate_series(1, 150) g, generate_series(1, 2 + g % 4) k group by g;
select t.igual('N1 same answer for every pair of names', (select count(*) from nomes a, nomes b where public.banco_mesma_pessoa(a.n, b.n) is distinct from public.antiga_mesma_pessoa(a.n, b.n)), 0);
select t.verdade('N2 the list does exercise both answers', (select count(*) filter (where public.antiga_mesma_pessoa(a.n, b.n)) > 300 and count(*) filter (where not public.antiga_mesma_pessoa(a.n, b.n)) > 10000 from nomes a, nomes b));

-- 2) linked receipts: 30 random sellers, customers and Pix spread over 70 days, asked in several windows
begin;
create temp table gente (u uuid, c uuid);
insert into gente select u, t.conexao(u, 'Nubank', t.hora(80, '09:00')) from (select t.vendedor('Gente ' || g) as u from generate_series(1, 30) g offset 0) x;
insert into public.defcon_clients (user_id, date, amount, method, customer_name, created_at)
  select u, t.dia(d), 10 * (1 + floor(random() * 4)), case when random() < 0.8 then 'pix' else 'dinheiro' end,
         (array['Ana Prado','Bia Reis','Caio','Davi Luz','Davi Luz Neto', null])[1 + floor(random() * 6)::int], t.hora(d, '10:00')
    from (select u, floor(random() * 70)::int as d from gente, generate_series(1, 4) k where random() < 0.6) x;
select t.pix(c, t.hora(d, '11:00'), v::numeric, nome) from (
  select c, floor(random() * 70)::int as d, 10 * (1 + floor(random() * 4)) as v, (array['ANA PRADO','BIA REIS LIMA','CAIO MELO','DAVI LUZ NETO','OUTRA PESSOA'])[1 + floor(random() * 5)::int] as nome
    from gente, generate_series(1, 12) k) x;
commit;
create temp table janelas (de int, ate int);
insert into janelas values (70, 0), (30, 0), (6, 0), (1, 1), (0, 0), (40, 20), (65, 50);
select t.igual('V1 same links in every window', (
  select count(*) from gente g cross join janelas j
   where (select coalesce(jsonb_agg(to_jsonb(x) order by x.transaction_id, x.cliente_id), '[]') from public.banco_recebimentos_vinculados(g.u, t.dia(j.de), t.dia(j.ate)) x)
      is distinct from (select coalesce(jsonb_agg(to_jsonb(x) order by x.transaction_id, x.cliente_id), '[]') from public.antigo_recebimentos_vinculados(g.u, t.dia(j.de), t.dia(j.ate)) x)), 0);
select t.verdade('V2 there were links to compare', (select count(*) from gente g, public.antigo_recebimentos_vinculados(g.u, t.dia(70), t.dia(0)) x) > 10);
-- a customer 60 days before the window still counts for what was already paid; 61 does not exist for it
select t.verdade('V3 permissions did not change', not has_function_privilege('authenticated', 'public.banco_recebimentos_vinculados(uuid, date, date)', 'execute'));
