-- ============================================================================================
-- Contagem do dia (Rick, 02/01/2027): stock per flavour without asking the flavour at the sale.
--
-- Morning: how many of each flavour are taken (defcon_daily_loadout, plus `sabores` for a product
-- with flavours inside it). Street: a sale only says 1 or 2 units. End of the day: the seller
-- counts what came back of each flavour, and THAT settles the stock.
--
-- Until the count, a sale still takes its units from one product at once, as today (so the total is
-- always right and nobody gets a new mandatory step). The count then replaces that guess:
--     stock = stock + what the day's sales had taken - (taken in the morning - came back)
-- It never takes the same unit twice: what the sales took goes back before the real number leaves.
-- Counting again, undoing a sale or adding a forgotten one only re-applies the same formula.
--
-- Also fixed here:
--  * a sale on stock 1 of 2 units left 0, and undoing it gave 2 back (stock out of nowhere):
--    product_sales_log now keeps what really left (baixou / baixou_sabor);
--  * (20270102190000) the lock screen shows 1 and 2 units of one price, not one button per flavour.
--
-- Additive: one table and four nullable columns. No row of any seller is changed.
-- Undo: supabase/rollback/rollback_20270102160000_contagem_do_dia.sql
-- ============================================================================================

alter table public.defcon_daily_loadout add column if not exists sabores jsonb;
comment on column public.defcon_daily_loadout.sabores is 'How many of each flavour (product_variants) were taken: [{"id","nome","qtd"}]; null = not split.';

alter table public.product_sales_log
  add column if not exists baixou numeric,
  add column if not exists baixou_sabor numeric,
  add column if not exists acerto_dia date;
comment on column public.product_sales_log.baixou is 'Units that really left products.stock_quantity (less than quantity when the stock hit 0). Null = row from before 02/01/2027.';
comment on column public.product_sales_log.acerto_dia is 'Not a sale: the day''s count moved units (and their cost) between products of the same price. Null = a sale.';
create index if not exists product_sales_log_acerto_idx on public.product_sales_log (user_id, acerto_dia) where acerto_dia is not null;

create table if not exists public.mercadoria_contagem (
  user_id uuid not null references auth.users (id) on delete cascade,
  dia date not null,
  itens jsonb not null,                     -- [{product_id, variant_id, levou, voltou}]
  motivo text check (motivo in ('brinde_perda', 'venda_esquecida', 'nao_sei')),
  aplicado jsonb not null default '{}'::jsonb,   -- what this count moved, so it can be redone or undone
  contado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.mercadoria_contagem enable row level security;
drop policy if exists mercadoria_contagem_ver on public.mercadoria_contagem;
create policy mercadoria_contagem_ver on public.mercadoria_contagem for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.mercadoria_contagem from public, anon, authenticated;
grant select on public.mercadoria_contagem to authenticated;   -- written only by the functions below

-- ------------------------------------------------------------------ 1) the sale and its undo
-- Same as 20261026180000, plus: how much REALLY left the stock is kept, and the undo gives back that.
create or replace function public.defcon_venda_baixa_estoque() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare
  v_dia date; p record; v_custo numeric; v_log record; v_modo text; v_controla boolean; v_vid uuid;
  v_antes numeric; v_baixou numeric := 0; v_baixou_sabor numeric;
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
        select coalesce(stock_quantity, 0) into v_antes from public.products where id = new.product_id for update;
        update public.products
           set stock_quantity = greatest(coalesce(stock_quantity, 0) - new.qty, 0)::int,
               updated_at = now()
         where id = new.product_id;
        v_baixou := least(greatest(v_antes, 0), new.qty);
        -- sabores (26/10): o escolhido, senão o que tem mais
        v_vid := new.variant_id;
        if v_vid is null then
          select v.id into v_vid from public.product_variants v
           where v.product_id = new.product_id and v.stock_quantity > 0
           order by v.stock_quantity desc, v.posicao limit 1;
        end if;
        if v_vid is not null then
          select coalesce(stock_quantity, 0) into v_antes from public.product_variants where id = v_vid and product_id = new.product_id for update;
          update public.product_variants set stock_quantity = greatest(stock_quantity - new.qty, 0), updated_at = now()
           where id = v_vid and product_id = new.product_id;
          v_baixou_sabor := least(greatest(coalesce(v_antes, 0), 0), new.qty);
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

      insert into public.product_sales_log (user_id, product_id, quantity, total_amount, defcon_sale_id, unit_cost, baixou, baixou_sabor)
      values (new.user_id, new.product_id, new.qty, coalesce(new.amount, 0), new.id, p.cost, v_baixou, v_baixou_sabor);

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
      select l.id, coalesce(l.unit_cost, 0) as unit_cost, coalesce(l.baixou, old.qty) as baixou, coalesce(l.baixou_sabor, old.qty) as baixou_sabor
        into v_log
        from public.product_sales_log l where l.defcon_sale_id = old.id and l.acerto_dia is null limit 1;

      if coalesce(v_controla, false) then
        -- only what this sale really took comes back (a row from before 02/01/2027 has no number: its quantity)
        update public.products
           set stock_quantity = (coalesce(stock_quantity, 0) + coalesce(v_log.baixou, old.qty))::int, updated_at = now()
         where id = old.product_id;
        if old.variant_id is not null then
          update public.product_variants set stock_quantity = stock_quantity + coalesce(v_log.baixou_sabor, old.qty), updated_at = now()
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

      if v_log.id is not null then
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
end $$;
revoke all on function public.defcon_venda_baixa_estoque() from public, anon, authenticated;

-- The count's rows carry the cost the sales already used: the stock cost must not overwrite them.
create or replace function public.custo_da_venda_pelo_estoque() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v numeric;
begin
  if new.acerto_dia is not null then return new; end if;
  if not public.financeiro_core_liberada(new.user_id) then return new; end if;
  v := public.custo_aplicavel(new.product_id);
  if coalesce(v, 0) > 0 then new.unit_cost := v; end if;
  new.custo_tipo := public.custo_aplicavel_tipo(new.product_id);
  return new;
end $$;
revoke all on function public.custo_da_venda_pelo_estoque() from public, anon, authenticated;

-- ------------------------------------------------------------------ 2) the count
-- Every sale row of a working day (the session's day, so after midnight it is still "today").
create or replace function public.mercadoria_vendas_do_dia(p_user uuid, p_dia date)
returns table (sale_id uuid, product_id uuid, variant_id uuid, qty numeric, conta boolean, em timestamptz)
language sql stable security definer set search_path to 'public' as $$
  select s.id, s.product_id, s.variant_id, coalesce(s.qty, 1), not coalesce(s.late, false) and coalesce(s.method, '') <> 'gorjeta', s.created_at
    from public.defcon_sales s
   where s.user_id = p_user
     and s.created_at >= (p_dia - 1)::timestamp at time zone 'America/Sao_Paulo'
     and s.created_at <  (p_dia + 2)::timestamp at time zone 'America/Sao_Paulo'
     and coalesce((select cs.date from public.challenge_sessions cs where cs.id = s.session_id),
                  (s.created_at at time zone 'America/Sao_Paulo')::date) = p_dia
$$;
revoke all on function public.mercadoria_vendas_do_dia(uuid, date) from public, anon, authenticated;

-- Takes a count's effect on the stock back. p_estoque = {"p:<product>" | "v:<flavour>": {"mexeu": n}}
create or replace function public.mercadoria_estoque_devolver(p_user uuid, p_estoque jsonb) returns void
language plpgsql security definer set search_path to 'public' as $$
declare k text; v jsonb;
begin
  for k, v in select * from jsonb_each(coalesce(p_estoque, '{}'::jsonb)) loop
    continue when (v ->> 'mexeu')::numeric = 0;
    if left(k, 2) = 'p:' then
      update public.products set stock_quantity = greatest(coalesce(stock_quantity, 0) - (v ->> 'mexeu')::numeric, 0)::int, updated_at = now() where id = substr(k, 3)::uuid and user_id = p_user;
    else
      update public.product_variants set stock_quantity = greatest(stock_quantity - (v ->> 'mexeu')::numeric, 0)::int, updated_at = now() where id = substr(k, 3)::uuid and user_id = p_user;
    end if;
  end loop;
end $$;
revoke all on function public.mercadoria_estoque_devolver(uuid, jsonb) from public, anon, authenticated;

-- Applies the saved count from scratch. Called when it is saved and again when a sale of that day
-- appears or disappears: what was counted stays true, only the guess it replaces has changed.
create or replace function public.mercadoria_contagem_aplicar(p_user uuid, p_dia date) returns void
language plpgsql security definer set search_path to 'public' as $$
declare c record; a record; g record; r record; v_antes jsonb; v_estoque jsonb := '{}'; v_sobra jsonb; v_hoje boolean;
        v_agora numeric; v_base numeric; v_alvo numeric; v_extra numeric; v_custo numeric := 0; v_sale uuid; v_resta numeric;
begin
  select * into c from public.mercadoria_contagem where user_id = p_user and dia = p_dia for update;
  if not found then return; end if;
  v_sobra := coalesce(c.aplicado -> 'sobra', '{}'::jsonb);
  v_antes := coalesce(c.aplicado -> 'estoque', '{}'::jsonb);
  delete from public.product_sales_log where user_id = p_user and acerto_dia = p_dia;
  -- still the last working day: nothing of a later day has moved the stock, so what came back is there
  v_hoje := not exists (select 1 from public.defcon_daily_loadout d where d.user_id = p_user and d.date > p_dia);

  for a in
    with it as (select (e ->> 'product_id')::uuid pid, nullif(e ->> 'variant_id', '')::uuid vid, (e ->> 'levou')::numeric levou, (e ->> 'voltou')::numeric voltou
                  from jsonb_array_elements(c.itens) e),
    vd as (select * from public.mercadoria_vendas_do_dia(p_user, p_dia)),
    lg as (select vd.product_id pid, vd.variant_id vid, coalesce(l.baixou, l.quantity) b, coalesce(l.baixou_sabor, l.quantity) bs
             from vd join public.product_sales_log l on l.defcon_sale_id = vd.sale_id and l.acerto_dia is null)
    select 'p:' || it.pid as chave, it.pid as id, true as produto, sum(it.levou) levou, sum(it.voltou) voltou,
           coalesce((select sum(lg.b) from lg where lg.pid = it.pid), 0) as baixou
      from it join public.products p on p.id = it.pid and p.user_id = p_user and coalesce(p.controla_estoque, true) group by it.pid
    union all
    select 'v:' || v.id, v.id, false, coalesce((select sum(i2.levou) from it i2 where i2.vid = v.id), 0), coalesce((select sum(i2.voltou) from it i2 where i2.vid = v.id), 0),
           coalesce((select sum(lg.bs) from lg where lg.vid = v.id), 0)
      from public.product_variants v join public.products p on p.id = v.product_id and coalesce(p.controla_estoque, true)
     where v.user_id = p_user and v.product_id in (select pid from it where vid is not null)
     order by 1
  loop
    if a.produto then select coalesce(stock_quantity, 0) into v_agora from public.products where id = a.id for update;
    else select coalesce(stock_quantity, 0) into v_agora from public.product_variants where id = a.id for update; end if;
    -- without what this count had moved before (may be below 0 for a moment: only the result is stored)
    v_base := v_agora - coalesce((v_antes -> a.chave ->> 'mexeu')::numeric, 0);
    v_antes := v_antes - a.chave;
    v_alvo := v_base + a.baixou - (a.levou - a.voltou);
    -- what came back is in his hands: the stock cannot say less (he took more than it knew about)
    v_extra := case when v_hoje then greatest(a.voltou - v_alvo, 0) else coalesce((v_sobra ->> a.chave)::numeric, 0) end;
    v_alvo := greatest(v_alvo + v_extra, 0);
    if v_hoje then v_sobra := v_sobra || jsonb_build_object(a.chave, v_extra); end if;
    if v_alvo <> v_agora then
      if a.produto then update public.products set stock_quantity = v_alvo::int, updated_at = now() where id = a.id;
      else update public.product_variants set stock_quantity = v_alvo::int, updated_at = now() where id = a.id; end if;
    end if;
    v_estoque := v_estoque || jsonb_build_object(a.chave, jsonb_build_object('mexeu', v_alvo - v_base));
  end loop;
  -- an item that was in the previous count and is not in this one: its effect leaves
  perform public.mercadoria_estoque_devolver(p_user, v_antes);

  -- The cost of the day follows the flavours that really left. Only between products sold at the same
  -- prices (a sale of R$ 20 may have been any of them), only for the units that were SOLD (a gift or a
  -- loss is not cost of goods sold, as in the close), and never with an unknown cost taken as zero.
  select vd.sale_id into v_sale from public.mercadoria_vendas_do_dia(p_user, p_dia) vd where vd.product_id is not null and vd.conta order by vd.em desc limit 1;
  if v_sale is not null then
    for g in
      with it as (select (e ->> 'product_id')::uuid pid, sum(greatest((e ->> 'levou')::numeric - (e ->> 'voltou')::numeric, 0)) saiu from jsonb_array_elements(c.itens) e group by 1),
      lg as (select l.product_id pid, sum(l.quantity) q, sum(l.quantity * coalesce(l.unit_cost, 0)) v
               from public.mercadoria_vendas_do_dia(p_user, p_dia) vd join public.product_sales_log l on l.defcon_sale_id = vd.sale_id and l.acerto_dia is null
              where vd.conta group by 1),
      ps as (select it.pid, it.saiu, coalesce(lg.q, 0) q, case when lg.q > 0 and lg.v > 0 then lg.v / lg.q else coalesce(public.custo_aplicavel(it.pid), 0) end custo,
                    round(p.sale_price, 2)::text || coalesce((select string_agg(t.qty || 'x' || round(t.price, 2), ',' order by t.qty) from public.product_price_tiers t where t.product_id = p.id), '') as precos
               from it join public.products p on p.id = it.pid and p.user_id = p_user left join lg on lg.pid = it.pid)
      select precos, sum(q) vendidas, sum(saiu) saiu, jsonb_agg(jsonb_build_object('pid', pid, 'saiu', saiu, 'q', q, 'custo', custo)) itens
        from ps group by precos
      having count(*) > 1 and sum(q) > 0 and sum(saiu) > 0 and bool_and(custo > 0 or (saiu = 0 and q = 0))
    loop
      -- the units sold, shared as they left; the leftover of the division goes to the largest fraction
      select g.vendidas - sum(floor(g.vendidas * (e ->> 'saiu')::numeric / g.saiu)) into v_resta from jsonb_array_elements(g.itens) e;
      for r in
        select (e ->> 'pid')::uuid pid, (e ->> 'custo')::numeric custo,
               floor(x.cota) + case when row_number() over (order by x.cota - floor(x.cota) desc, e ->> 'pid') <= v_resta then 1 else 0 end - (e ->> 'q')::numeric as dif
          from jsonb_array_elements(g.itens) e cross join lateral (select g.vendidas * (e ->> 'saiu')::numeric / g.saiu as cota) x
      loop
        if r.dif <> 0 then
          insert into public.product_sales_log (user_id, product_id, quantity, total_amount, defcon_sale_id, unit_cost, custo_tipo, baixou, acerto_dia)
          values (p_user, r.pid, r.dif, 0, v_sale, r.custo, public.custo_aplicavel_tipo(r.pid), 0, p_dia);
          v_custo := v_custo + r.dif * r.custo;
        end if;
      end loop;
    end loop;
  end if;
  v_custo := round(v_custo, 2);
  if v_custo <> coalesce((c.aplicado ->> 'custo')::numeric, 0) then
    update public.daily_sales set cost = greatest(round(coalesce(cost, 0) - coalesce((c.aplicado ->> 'custo')::numeric, 0) + v_custo, 2), 0) where user_id = p_user and date = p_dia;
    if not found then v_custo := 0; end if;
  end if;
  update public.mercadoria_contagem set aplicado = jsonb_build_object('estoque', v_estoque, 'sobra', v_sobra, 'custo', v_custo), atualizado_em = now()
   where user_id = p_user and dia = p_dia;
end $$;
revoke all on function public.mercadoria_contagem_aplicar(uuid, date) from public, anon, authenticated;

-- A sale of an already counted day appeared (forgotten, or came up later from the phone) or was undone.
create or replace function public.mercadoria_contagem_acompanha() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_dia date; v_user uuid; v_sessao uuid; v_em timestamptz;
begin
  if tg_op = 'DELETE' then v_user := old.user_id; v_sessao := old.session_id; v_em := old.created_at;
  else v_user := new.user_id; v_sessao := new.session_id; v_em := new.created_at; end if;
  begin
    v_dia := coalesce((select cs.date from public.challenge_sessions cs where cs.id = v_sessao), (v_em at time zone 'America/Sao_Paulo')::date);
    if exists (select 1 from public.mercadoria_contagem m where m.user_id = v_user and m.dia = v_dia) then
      perform public.mercadoria_contagem_aplicar(v_user, v_dia);
    end if;
  exception when others then raise warning 'mercadoria_contagem_acompanha: %', sqlerrm;   -- never holds a sale
  end;
  return null;
end $$;
revoke all on function public.mercadoria_contagem_acompanha() from public, anon, authenticated;
drop trigger if exists zz_mercadoria_contagem on public.defcon_sales;   -- after defcon_venda_estoque
create trigger zz_mercadoria_contagem after insert or delete on public.defcon_sales
  for each row execute function public.mercadoria_contagem_acompanha();

-- ------------------------------------------------------------------ 3) what the app calls
-- One line per flavour of the day's load (a product, or a flavour inside it), and what was sold.
create or replace function public.mercadoria_contagem_estado(p_user uuid, p_dia date) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  with ld as (select d.*, p.sale_price, coalesce(p.controla_estoque, true) controla from public.defcon_daily_loadout d join public.products p on p.id = d.product_id
               where d.user_id = p_user and d.date = p_dia),
  linhas as (
    -- split by flavour only while the split adds up to the load (an older app changes only the total)
    select ld.product_id, (s ->> 'id')::uuid as variant_id, ld.product_name || ' ' || coalesce(v.name, s ->> 'nome') as nome, (s ->> 'qtd')::numeric as levou,
           coalesce((select sum(x.qty) from public.mercadoria_vendas_do_dia(p_user, p_dia) x where x.conta and x.variant_id = (s ->> 'id')::uuid), 0) as vendidas, ld.sale_price, ld.created_at, v.posicao
      from ld cross join lateral jsonb_array_elements(case when jsonb_typeof(ld.sabores) = 'array' then ld.sabores else '[]' end) s left join public.product_variants v on v.id = (s ->> 'id')::uuid
     where jsonb_typeof(ld.sabores) = 'array' and (select sum((z ->> 'qtd')::numeric) from jsonb_array_elements(ld.sabores) z) = ld.qty_initial
    union all
    select ld.product_id, null, ld.product_name, ld.qty_initial, ld.qty_sold, ld.sale_price, ld.created_at, 0
      from ld where ld.sabores is null or jsonb_typeof(ld.sabores) <> 'array' or coalesce((select sum((z ->> 'qtd')::numeric) from jsonb_array_elements(ld.sabores) z), -1) <> ld.qty_initial)
  select jsonb_build_object('dia', p_dia,
    'itens', coalesce((select jsonb_agg(jsonb_build_object('product_id', product_id, 'variant_id', variant_id, 'nome', nome, 'levou', levou, 'vendidas', vendidas, 'preco', sale_price)
                        order by created_at, posicao, nome) from linhas where levou > 0 or vendidas > 0), '[]'::jsonb),
    'lancadas', coalesce((select sum(qty) from public.mercadoria_vendas_do_dia(p_user, p_dia) where conta), 0),
    'contagem', (select jsonb_build_object('itens', m.itens, 'motivo', m.motivo, 'contado_em', m.contado_em) from public.mercadoria_contagem m where m.user_id = p_user and m.dia = p_dia))
$$;
revoke all on function public.mercadoria_contagem_estado(uuid, date) from public, anon, authenticated;

create or replace function public.mercadoria_contagem_do_dia(p_dia date) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
begin
  if auth.uid() is null then raise exception 'sem_login'; end if;
  return public.mercadoria_contagem_estado(auth.uid(), p_dia);
end $$;

create or replace function public.mercadoria_contagem_salvar(p_dia date, p_itens jsonb, p_motivo text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); e jsonb; v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_lev numeric; v_vol numeric; v_pid uuid; v_vid uuid; v_lim jsonb := '[]'; r record;
begin
  if u is null then raise exception 'sem_login'; end if;
  if p_dia is null or p_dia > v_hoje or p_dia < v_hoje - 7 then raise exception 'dia_invalido'; end if;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) not between 1 and 60 then raise exception 'itens_invalidos'; end if;
  if p_motivo is not null and p_motivo not in ('brinde_perda', 'venda_esquecida', 'nao_sei') then raise exception 'motivo_invalido'; end if;
  for e in select value from jsonb_array_elements(p_itens) loop
    begin
      v_pid := (e ->> 'product_id')::uuid; v_vid := nullif(e ->> 'variant_id', '')::uuid; v_lev := (e ->> 'levou')::numeric; v_vol := (e ->> 'voltou')::numeric;
    exception when others then raise exception 'itens_invalidos'; end;
    if not exists (select 1 from public.products p where p.id = v_pid and p.user_id = u)
       or (v_vid is not null and not exists (select 1 from public.product_variants v where v.id = v_vid and v.product_id = v_pid and v.user_id = u)) then raise exception 'produto_invalido'; end if;
    if v_lev is null or v_vol is null or v_lev <> trunc(v_lev) or v_vol <> trunc(v_vol) or v_lev < 0 or v_vol < 0 or v_lev > 9999 then raise exception 'quantidade_invalida'; end if;
    if v_vol > v_lev then raise exception 'voltou_mais_que_levou'; end if;
    if exists (select 1 from jsonb_array_elements(v_lim) x where x ->> 'product_id' = v_pid::text and coalesce(x ->> 'variant_id', '') = coalesce(v_vid::text, '')) then raise exception 'item_repetido'; end if;
    v_lim := v_lim || jsonb_build_object('product_id', v_pid, 'variant_id', v_vid, 'levou', v_lev, 'voltou', v_vol);
  end loop;
  insert into public.mercadoria_contagem (user_id, dia, itens, motivo) values (u, p_dia, v_lim, p_motivo)
  on conflict (user_id, dia) do update set itens = excluded.itens, motivo = excluded.motivo, contado_em = now(), atualizado_em = now();
  -- "peguei mais no meio do dia": the load of the day is what he really took
  for r in select (x ->> 'product_id')::uuid pid, sum((x ->> 'levou')::numeric) q,
                  jsonb_agg(jsonb_build_object('id', x ->> 'variant_id', 'qtd', (x ->> 'levou')::numeric)) filter (where x ->> 'variant_id' is not null) sab
             from jsonb_array_elements(v_lim) x group by 1 loop
    update public.defcon_daily_loadout set qty_initial = r.q, sabores = coalesce(r.sab, sabores)
     where user_id = u and date = p_dia and product_id = r.pid and qty_initial <> r.q;
  end loop;
  perform public.mercadoria_contagem_aplicar(u, p_dia);
  return public.mercadoria_contagem_estado(u, p_dia);
end $$;

-- "Apagar a contagem": stock and cost go back to what the sales alone had done.
create or replace function public.mercadoria_contagem_apagar(p_dia date) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'sem_login'; end if;
  delete from public.mercadoria_contagem where user_id = auth.uid() and dia = p_dia returning aplicado into v;
  if found then
    perform public.mercadoria_estoque_devolver(auth.uid(), v -> 'estoque');
    delete from public.product_sales_log where user_id = auth.uid() and acerto_dia = p_dia;
    update public.daily_sales set cost = greatest(round(coalesce(cost, 0) - (v ->> 'custo')::numeric, 2), 0)
     where user_id = auth.uid() and date = p_dia and coalesce((v ->> 'custo')::numeric, 0) <> 0;
  end if;
  return public.mercadoria_contagem_estado(auth.uid(), p_dia);
end $$;

-- For the morning: the last counted days (what left and what came back of each flavour) and the last
-- working day that still waits for its count. Waits only with 2+ flavours: with one, the sales are right.
create or replace function public.mercadoria_contagens_recentes() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); v_hoje date := (now() at time zone 'America/Sao_Paulo')::date; v_pend date;
begin
  if u is null then raise exception 'sem_login'; end if;
  select d.date into v_pend from public.defcon_daily_loadout d
   where d.user_id = u and d.date < v_hoje and d.date >= v_hoje - 3
     and not exists (select 1 from public.mercadoria_contagem m where m.user_id = u and m.dia = d.date)
   group by d.date
  having sum(d.qty_sold) > 0 and sum(case when d.qty_initial <= 0 then 0 when jsonb_typeof(d.sabores) = 'array' then jsonb_array_length(d.sabores) else 1 end) > 1
   order by d.date desc limit 1;
  return jsonb_build_object('pendente', v_pend,
    'dias', coalesce((select jsonb_agg(jsonb_build_object('dia', m.dia, 'itens', m.itens) order by m.dia desc)
                        from (select * from public.mercadoria_contagem where user_id = u and dia < v_hoje order by dia desc limit 8) m), '[]'::jsonb));
end $$;

revoke all on function public.mercadoria_contagem_do_dia(date), public.mercadoria_contagem_salvar(date, jsonb, text),
  public.mercadoria_contagem_apagar(date), public.mercadoria_contagens_recentes() from public, anon;
grant execute on function public.mercadoria_contagem_do_dia(date), public.mercadoria_contagem_salvar(date, jsonb, text),
  public.mercadoria_contagem_apagar(date), public.mercadoria_contagens_recentes() to authenticated;
