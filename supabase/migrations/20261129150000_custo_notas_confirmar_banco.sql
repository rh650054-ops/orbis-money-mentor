-- ============================================================================================
-- Custo pelas notas: the bank match is CONFIRMED by the vendor, never made by value alone
-- (Rick, 28/11/2026: "Não concilie automaticamente apenas pelo valor").
--
-- Before: custo_notas_salvar took the first bank outflow with the same value up to 2 days after
-- the receipt and turned it into "mercadoria" for good (categoria_fixa). A R$ 50 pharmacy bill on
-- the same day could become merchandise, moving money from personal to work in the Raio-X.
-- Now: custo_notas_salvar changes NO bank entry. It returns, for each part paid by card/Pix, up to
-- 3 candidates; the app asks "É essa?" and only custo_notas_confirmar(tx) marks the chosen one.
--
-- Unchanged on purpose (Entrega 2 of the Financial Core): the purchase still goes into the day
-- cost (lancar_custo_dia). Same signature and same result keys ("conciliados" is now always 0,
-- so an old app just shows no bank sentence). No bank call: it reads entries already imported.
-- ============================================================================================

create or replace function public.custo_notas_salvar(p_product_id uuid, p_nome text, p_rendimento numeric, p_notas jsonb)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_prod uuid := p_product_id;
  v_total numeric := 0;
  v_nota jsonb; v_parte jsonb;
  v_valor numeric; v_banco numeric; v_tipo text; v_data date; v_loja text;
  v_n int := 0;
  v_custo numeric;
  v_conferir jsonb := '[]'::jsonb; v_cand jsonb;
begin
  if v_uid is null then raise exception 'login necessario'; end if;
  if p_rendimento is null or p_rendimento <= 0 or p_rendimento > 1000000 then raise exception 'rendimento invalido'; end if;
  if jsonb_typeof(p_notas) <> 'array' or jsonb_array_length(p_notas) = 0 then raise exception 'sem notas'; end if;
  if jsonb_array_length(p_notas) > 20 then raise exception 'notas demais'; end if;

  select coalesce(sum((pt->>'valor')::numeric), 0) into v_total
    from jsonb_array_elements(p_notas) n, jsonb_array_elements(n->'partes') pt
   where (pt->>'valor')::numeric > 0;
  if v_total <= 0 or v_total > 1000000 then raise exception 'total invalido'; end if;

  if v_prod is null then
    if coalesce(trim(p_nome), '') = '' then raise exception 'produto sem nome'; end if;
    insert into public.products (user_id, name, cost, sale_price, stock_quantity, is_active)
    values (v_uid, left(trim(p_nome), 80), 0, 0, 0, true)
    returning id into v_prod;
  elsif not exists (select 1 from public.products where id = v_prod and user_id = v_uid) then
    raise exception 'produto nao encontrado';
  end if;

  for v_nota in select * from jsonb_array_elements(p_notas) loop
    v_loja := left(coalesce(nullif(trim(v_nota->>'loja'), ''), 'Nota fiscal'), 60);
    v_data := case when (v_nota->>'data') ~ '^\d{4}-\d{2}-\d{2}$' then (v_nota->>'data')::date
                   else (now() at time zone 'America/Sao_Paulo')::date end;
    for v_parte in select * from jsonb_array_elements(v_nota->'partes') loop
      v_valor := round((v_parte->>'valor')::numeric, 2);
      v_tipo := coalesce(v_parte->>'tipo', 'outro');
      v_banco := round(coalesce((v_parte->>'valor_banco')::numeric, v_valor), 2);
      continue when v_valor is null or v_valor <= 0;
      insert into public.compras_mercadoria
        (user_id, item_tipo, product_id, quantidade, total_pago, fornecedor, data, notas, lancar_custo_dia)
      values (v_uid, 'produto', v_prod, round(p_rendimento * v_valor / v_total, 4), v_valor,
              v_loja, v_data,
              'Nota fiscal · ' || case v_tipo when 'dinheiro' then 'dinheiro' when 'pix' then 'Pix' else 'cartão' end, true);
      v_n := v_n + 1;

      if v_tipo <> 'dinheiro' then
        -- candidates only: same value, from the receipt day up to 2 days after, not merchandise yet
        select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'data', c.data, 'hora', c.hora, 'valor', c.valor,
                                                     'descricao', c.descricao, 'comerciante', c.comerciante, 'banco', c.banco)
                                  order by abs(c.data - v_data), c.data, c.id), '[]'::jsonb)
          into v_cand
          from (select l.* from public.extrato_lancamentos l
                 where l.user_id = v_uid and l.tipo = 'saida' and abs(l.valor) = v_banco
                   and l.data between v_data and v_data + 2
                   and l.categoria <> 'mercadoria' and l.movimento = 'normal'
                 order by abs(l.data - v_data), l.data, l.id limit 3) c;
        if jsonb_array_length(v_cand) > 0 then
          v_conferir := v_conferir || jsonb_build_object('loja', v_loja, 'data', v_data, 'valor', v_banco, 'candidatos', v_cand);
        end if;
      end if;
    end loop;
  end loop;

  select cost into v_custo from public.products where id = v_prod;
  return jsonb_build_object(
    'product_id', v_prod,
    'total', v_total,
    'rendimento', p_rendimento,
    'custo_unidade', round(v_total / p_rendimento, 2),
    'custo_produto', v_custo,
    'compras', v_n,
    'conciliados', 0,
    'conferir', v_conferir
  );
end $$;

-- "É essa": the vendor picked this bank outflow as the merchandise of a receipt.
create or replace function public.custo_notas_confirmar(p_tx uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare v_uid uuid := auth.uid(); v_n int;
begin
  if v_uid is null then raise exception 'login necessario'; end if;
  perform set_config('vant.mover', '1', true);
  update public.extrato_lancamentos
     set categoria = 'mercadoria', esfera = 'corre', confianca = 'usuario', categoria_fixa = true
   where id = p_tx and user_id = v_uid and tipo = 'saida' and movimento = 'normal' and categoria <> 'mercadoria';
  get diagnostics v_n = row_count;
  perform set_config('vant.mover', '0', true);
  return v_n = 1;
end $$;

revoke all on function public.custo_notas_salvar(uuid, text, numeric, jsonb), public.custo_notas_confirmar(uuid) from public, anon;
grant execute on function public.custo_notas_salvar(uuid, text, numeric, jsonb), public.custo_notas_confirmar(uuid) to authenticated;
