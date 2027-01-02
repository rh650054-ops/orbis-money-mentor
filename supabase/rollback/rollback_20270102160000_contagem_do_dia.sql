-- Undo of 20270102160000 (the count of the day): a sale and its undo go back to touching the stock
-- exactly as before (20261026180000 and 20261130120000), and the count leaves the app by itself
-- (without the functions the step is not shown).
-- Nothing a seller counted is lost: the table, the new columns and the corrections already made STAY.
-- They are right (the stock in them is what was really in the box) and nullable, so nobody notices.
-- Released together with 20270102190000: undo that one FIRST, then this one.
drop trigger if exists zz_mercadoria_contagem on public.defcon_sales;
drop function if exists public.mercadoria_contagem_do_dia(date);
drop function if exists public.mercadoria_contagem_salvar(date, jsonb, text);
drop function if exists public.mercadoria_contagem_apagar(date);
drop function if exists public.mercadoria_contagens_recentes();
drop function if exists public.mercadoria_contagem_acompanha();
drop function if exists public.mercadoria_contagem_estado(uuid, date);
drop function if exists public.mercadoria_contagem_aplicar(uuid, date);
drop function if exists public.mercadoria_estoque_devolver(uuid, jsonb);
drop function if exists public.mercadoria_vendas_do_dia(uuid, date);

create or replace function public.defcon_venda_baixa_estoque()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare
  v_dia date;
  p record;
  v_custo numeric;
  v_log record;
  v_modo text;
  v_controla boolean;
  v_vid uuid;
begin
  if tg_op = 'INSERT' then
    if new.product_id is null or coalesce(new.qty, 0) <= 0 then return new; end if;

    select pr.id, pr.name, coalesce(pr.cost, 0) as cost, pr.recipe_mode,
           coalesce(pr.controla_estoque, true) as controla
      into p
      from public.products pr
     where pr.id = new.product_id and pr.user_id = new.user_id;
    if not found then return new; end if;

    v_dia := coalesce(
      (select cs.date from public.challenge_sessions cs where cs.id = new.session_id),
      (new.created_at at time zone 'America/Sao_Paulo')::date);

    begin
      if p.controla then
        update public.products
           set stock_quantity = greatest(coalesce(stock_quantity, 0) - new.qty, 0)::int,
               updated_at = now()
         where id = new.product_id;
        -- sabores (26/10): o escolhido, senão o que tem mais
        v_vid := new.variant_id;
        if v_vid is null then
          select v.id into v_vid from public.product_variants v
           where v.product_id = new.product_id and v.stock_quantity > 0
           order by v.stock_quantity desc, v.posicao limit 1;
        end if;
        if v_vid is not null then
          update public.product_variants set stock_quantity = greatest(stock_quantity - new.qty, 0), updated_at = now()
           where id = v_vid and product_id = new.product_id;
          -- guarda o sabor na venda: apagar a venda devolve pro sabor certo (o gatilho não roda em UPDATE)
          if new.variant_id is null then update public.defcon_sales set variant_id = v_vid where id = new.id; end if;
        end if;
      end if;

      update public.defcon_daily_loadout
         set qty_sold = coalesce(qty_sold, 0) + new.qty, updated_at = now()
       where user_id = new.user_id and product_id = new.product_id and date = v_dia;
      if not found then
        insert into public.defcon_daily_loadout (user_id, date, product_id, product_name, qty_initial, qty_sold)
        values (new.user_id, v_dia, p.id, p.name, 0, new.qty)
        on conflict (user_id, date, product_id) do update
          set qty_sold = coalesce(defcon_daily_loadout.qty_sold, 0) + excluded.qty_sold;
      end if;

      if p.recipe_mode = 'per_unit' then
        update public.ingredients i
           set stock_quantity = greatest(coalesce(i.stock_quantity, 0) - r.quantity * new.qty, 0)
          from public.product_recipes r
         where r.product_id = new.product_id and r.variant_id is null and i.id = r.ingredient_id and i.user_id = new.user_id;
      end if;

      insert into public.product_sales_log (user_id, product_id, quantity, total_amount, defcon_sale_id, unit_cost)
      values (new.user_id, new.product_id, new.qty, coalesce(new.amount, 0), new.id, p.cost);

      if p.cost > 0 then
        insert into public.daily_sales (user_id, date, cost)
        values (new.user_id, v_dia, round(p.cost * new.qty, 2))
        on conflict (user_id, date) do update
          set cost = round(coalesce(daily_sales.cost, 0) + excluded.cost, 2);
      end if;
    exception when others then
      raise warning 'defcon_venda_baixa_estoque (venda %): %', new.id, sqlerrm;
    end;
    return new;

  elsif tg_op = 'DELETE' then
    if old.product_id is null or coalesce(old.qty, 0) <= 0 then return old; end if;

    select pr.recipe_mode, coalesce(pr.controla_estoque, true)
      into v_modo, v_controla
      from public.products pr
     where pr.id = old.product_id and pr.user_id = old.user_id;

    v_dia := coalesce(
      (select cs.date from public.challenge_sessions cs where cs.id = old.session_id),
      (old.created_at at time zone 'America/Sao_Paulo')::date);

    begin
      if coalesce(v_controla, false) then
        update public.products
           set stock_quantity = (coalesce(stock_quantity, 0) + old.qty)::int, updated_at = now()
         where id = old.product_id;
        if old.variant_id is not null then
          update public.product_variants set stock_quantity = stock_quantity + old.qty, updated_at = now()
           where id = old.variant_id and product_id = old.product_id;
        end if;
      end if;

      update public.defcon_daily_loadout
         set qty_sold = greatest(coalesce(qty_sold, 0) - old.qty, 0), updated_at = now()
       where user_id = old.user_id and product_id = old.product_id and date = v_dia;

      if v_modo = 'per_unit' then
        update public.ingredients i
           set stock_quantity = coalesce(i.stock_quantity, 0) + r.quantity * old.qty
          from public.product_recipes r
         where r.product_id = old.product_id and r.variant_id is null and i.id = r.ingredient_id and i.user_id = old.user_id;
      end if;

      select l.id, coalesce(l.unit_cost, 0) as unit_cost into v_log
        from public.product_sales_log l where l.defcon_sale_id = old.id limit 1;
      if found then
        delete from public.product_sales_log where id = v_log.id;
        v_custo := round(v_log.unit_cost * old.qty, 2);
        if v_custo > 0 then
          update public.daily_sales
             set cost = greatest(round(coalesce(cost, 0) - v_custo, 2), 0)
           where user_id = old.user_id and date = v_dia;
        end if;
      end if;
    exception when others then
      raise warning 'defcon_venda_baixa_estoque (apagar %): %', old.id, sqlerrm;
    end;
    return old;
  end if;
  return null;
end $function$;

create or replace function public.custo_da_venda_pelo_estoque() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v numeric;
begin
  if not public.financeiro_core_liberada(new.user_id) then return new; end if;
  v := public.custo_aplicavel(new.product_id);
  if coalesce(v, 0) > 0 then new.unit_cost := v; end if;
  new.custo_tipo := public.custo_aplicavel_tipo(new.product_id);
  return new;
end $$;

revoke all on function public.defcon_venda_baixa_estoque(), public.custo_da_venda_pelo_estoque() from public, anon, authenticated;
