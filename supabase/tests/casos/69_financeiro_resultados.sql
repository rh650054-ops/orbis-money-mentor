-- VANT Financial Core E6 (Rick, 29/11/2026): profit measured, profit estimated and cash result,
-- never mixed. Fictional sellers, all on today's date.
\set ON_ERROR_STOP on
create or replace function pg_temp.u(p text) returns uuid language sql immutable as $$ select md5('e6-' || p)::uuid $$;
create or replace function pg_temp.r(p text) returns jsonb language sql stable as $$
  select public.financeiro_periodo_de(pg_temp.u(p), t.dia(0), t.dia(0)) -> 'resultados' $$;
insert into auth.users (id) select pg_temp.u(x) from unnest(array['ok','parc','zero','pend']) x on conflict do nothing;
insert into public.financeiro_core_contas (user_id) select pg_temp.u(x) from unnest(array['ok','parc','zero','pend']) x;

-- "ok": resale, every sale with cost. 200 bought for R$ 200, 100 sold at R$ 3 (Pix), R$ 12 of bus typed.
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p-ok'), pg_temp.u('ok'), 'Bala', 0, 3, 0);
insert into public.compras_mercadoria (user_id, item_tipo, product_id, quantidade, total_pago, lancar_custo_dia, data)
values (pg_temp.u('ok'), 'produto', pg_temp.u('p-ok'), 200, 200, false, t.dia(0));
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.u('ok'), 3, 'pix', pg_temp.u('p-ok'), 1 from generate_series(1, 100);
insert into public.personal_expenses (user_id, category, name, amount, date) values (pg_temp.u('ok'), 'Transporte', 'Ônibus', 12, t.dia(0));
select t.verdade('A1 nothing missing: profit MEASURED = 300 − 100 − 12 = 188, the estimate is the same number',
  (pg_temp.r('ok') ->> 'apurado')::numeric = 188 and (pg_temp.r('ok') -> 'estimado' ->> 'valor')::numeric = 188
  and jsonb_array_length(pg_temp.r('ok') -> 'falta') = 0);
select t.verdade('A2 cash result: received R$ 300 − bus R$ 12 − purchase R$ 200 = R$ 88 (the purchase is cash, never profit)',
  (pg_temp.r('ok') -> 'caixa' ->> 'recebido')::numeric = 300 and (pg_temp.r('ok') -> 'caixa' ->> 'compras')::numeric = 200
  and (pg_temp.r('ok') -> 'caixa' ->> 'valor')::numeric = 88 and pg_temp.r('ok') -> 'caixa' ->> 'status' = 'completo');

-- "parc": R$ 100 sold with cost (CMV R$ 40) and R$ 50 sold without saying the product
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p-parc'), pg_temp.u('parc'), 'Trufa', 4, 10, 50);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.u('parc'), 10, 'dinheiro', pg_temp.u('p-parc'), 1 from generate_series(1, 10);
insert into public.defcon_sales (user_id, amount, method) values (pg_temp.u('parc'), 50, 'pix');
select t.verdade('B1 a sale without cost: NO measured profit (null, never a provisional number)', pg_temp.r('parc') -> 'apurado' = 'null'::jsonb);
-- 30/11 (fluxo simplificado, Rick): the missing cost is never inferred from the margin of other sales
select t.verdade('B2 incomplete: no estimate by the margin of the other sales (unknown stays unknown), and it says why',
  pg_temp.r('parc') -> 'estimado' -> 'valor' = 'null'::jsonb
  and pg_temp.r('parc') -> 'falta' -> 0 ->> 'tipo' = 'vendas_sem_custo' and (pg_temp.r('parc') -> 'falta' -> 0 ->> 'valor')::numeric = 50);

-- "zero": sales and no cost at all: no base to estimate
insert into public.defcon_sales (user_id, amount, method) values (pg_temp.u('zero'), 80, 'pix');
select t.verdade('C1 no sale with cost: no measured and no estimated profit (unknown is never zero), cash still known',
  pg_temp.r('zero') -> 'apurado' = 'null'::jsonb and pg_temp.r('zero') -> 'estimado' -> 'valor' = 'null'::jsonb
  and pg_temp.r('zero') -> 'falta' -> 0 ->> 'como' = 'custo desconhecido' and (pg_temp.r('zero') -> 'caixa' ->> 'valor')::numeric = 80);

-- "pend": everything with cost, but a typed day total that does not match the bank (the one real doubt left)
insert into public.products (id, user_id, name, cost, sale_price, stock_quantity) values (pg_temp.u('p-pend'), pg_temp.u('pend'), 'Cremo', 5, 20, 10);
insert into public.defcon_sales (user_id, amount, method, product_id, qty) select pg_temp.u('pend'), 20, 'pix', pg_temp.u('p-pend'), 1 from generate_series(1, 5);
select t.conexao(pg_temp.u('pend'), 'Nubank', now() - interval '30 days') is not null as ok \gset
insert into public.daily_sales (user_id, date, transport_cost) values (pg_temp.u('pend'), t.dia(0), 20)
  on conflict (user_id, date) do update set transport_cost = 20;
update public.despesa_manuais set criado_em = now() - interval '30 days' where user_id = pg_temp.u('pend');
insert into public.extrato_lancamentos (user_id, data, hora, descricao, descricao_norm, comerciante, valor, tipo, categoria, esfera, banco)
values (pg_temp.u('pend'), t.dia(0), '12:00', 'ONIBUS', 'onibus e6', 'VIACAO', -15, 'saida', 'onibus', 'corre', 'Nubank');
select t.verdade('D1 a doubt left open: no measured profit; estimate 100 − 25 − 20 (the larger side) = 55',
  pg_temp.r('pend') -> 'apurado' = 'null'::jsonb and (pg_temp.r('pend') -> 'estimado' ->> 'valor')::numeric = 55
  and pg_temp.r('pend') -> 'falta' -> 0 ->> 'tipo' = 'gastos_para_conferir');
select t.verdade('D2 the cash result says it has something pending', pg_temp.r('pend') -> 'caixa' ->> 'status' = 'com_pendencias');

-- E. the stock photos check the CMV when both exist and are complete
select t.verdade('E1 without photos: no stock check (nothing invented)', pg_temp.r('ok') -> 'conferencia_estoque' = 'null'::jsonb);
insert into public.estoque_fotos (user_id, dia, valor_produtos, valor_insumos, itens, itens_sem_custo, unidades_sem_custo, qualidade, itens_json)
values (pg_temp.u('ok'), t.dia(1), 0, 0, 0, 0, 0, 'completo', '[]'), (pg_temp.u('ok'), t.dia(0), 100, 0, 1, 0, 0, 'completo', '[]');
select t.verdade('E2 opening 0 + bought 200 − closing 100 = CMV by stock 100, equal to the frozen CMV (difference 0)',
  (pg_temp.r('ok') -> 'conferencia_estoque' ->> 'cmv_por_estoque')::numeric = 100 and (pg_temp.r('ok') -> 'conferencia_estoque' ->> 'diferenca')::numeric = 0);
update public.estoque_fotos set qualidade = 'parcial' where user_id = pg_temp.u('ok') and dia = t.dia(1);
select t.verdade('E3 a partial photo is not used for the check', pg_temp.r('ok') -> 'conferencia_estoque' = 'null'::jsonb);

-- F. nothing else changes and the app cannot call the internals
select t.verdade('F1 the base numbers are the same as before E6 (same function, one block more)',
  (select (public.financeiro_periodo_de(pg_temp.u('ok'), t.dia(0), t.dia(0)) - 'resultados' - 'calotes' - 'despesas_categorias') = public.financeiro_periodo_base_de(pg_temp.u('ok'), t.dia(0), t.dia(0))));  -- E7 adds 'calotes'
select t.verdade('F2 the month view gets the results too', public.financeiro_mes_de(pg_temp.u('ok'), t.dia(0)) ? 'resultados');
select t.verdade('F3 the app cannot call the base function', t.erro('select public.financeiro_periodo_base_de(''' || pg_temp.u('ok') || ''', current_date, current_date)', 'authenticated', pg_temp.u('ok')) like '42501|%');
