-- ============================================================================================
-- VANT Quick: one button per price, not one per flavour (Rick, 02/01/2027).
-- "Eu levo muita mercadoria de vários sabores... senão vai ficar um monte de botão."
--
-- Before: with Maracujá and Morango in the load (both R$ 20, 2 for R$ 35) the lock screen, which draws
-- two buttons, showed "Maracujá · 1 un" and "Morango · 1 un": the 2-for-35 button disappeared.
-- Now: "1 unidade R$ 20" and "2 unidades R$ 35". The flavour is settled by the count at the end of the
-- day (20270102160000). This REPLACES the rule of 28/11 ("two products at the same price are never
-- merged"). Only vant_quick_opcoes changes: same ids format, same answer shape, installed apps keep working.
-- ============================================================================================

-- The account's quick sale options for today, best first (at most 3).
-- id: 'p:<product>:<qty>' (product / tier), 'v:<cents>' (a value of today's sales), 'c' (config).
create or replace function public.vant_quick_opcoes(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date; v_sessao uuid; r record;
        lista jsonb := '[]'::jsonb; valores numeric[] := '{}'; c record;
begin
  select id into v_sessao from public.challenge_sessions where user_id = p_uid and date = v_dia;

  -- 1. today's products and their quantity tiers
  for r in
    with prods as (
      select p.id, p.name, p.sale_price from public.products p
       where p.user_id = p_uid and p.is_active and not p.open_price and p.sale_price > 0 and p.sale_price <= 5000
         and (exists (select 1 from public.defcon_daily_loadout l where l.user_id = p_uid and l.date = v_dia and l.product_id = p.id)
              or exists (select 1 from public.defcon_sales ds where ds.session_id = v_sessao and ds.product_id = p.id))),
    opc as (
      select id as produto, name as nome, 1 as qtd, round(sale_price, 2) as valor from prods
      union all
      select t.product_id, pr.name, t.qty, round(t.price, 2) from public.product_price_tiers t join prods pr on pr.id = t.product_id
       where t.user_id = p_uid and t.qty > 1 and t.qty <= 100 and t.price > 0 and t.price <= 5000)
    -- one button per quantity and price, whatever the flavour. `ref` names it and does not change during
    -- the day (a button already drawn on the phone keeps working); `produto` is who the sale is booked to
    -- for now: the one with most left of what was taken. The count at the end of the day settles it.
    select o.qtd, o.valor, count(*) as quantos, min(o.produto::text)::uuid as ref, min(o.nome) as nome,
           (array_agg(o.produto order by coalesce(l.qty_initial - l.qty_sold, 0) desc, o.produto::text))[1] as produto,
           sum((select count(*) from public.defcon_sales ds where ds.session_id = v_sessao and ds.product_id = o.produto
                   and ds.qty = o.qtd and abs(ds.amount - o.valor) < 0.005)) as usos
      from opc o left join public.defcon_daily_loadout l on l.user_id = p_uid and l.date = v_dia and l.product_id = o.produto
     group by o.qtd, o.valor
     order by usos desc, qtd asc, valor asc, nome asc
  loop
    exit when jsonb_array_length(lista) >= 3;
    lista := lista || jsonb_build_object('id', 'p:' || r.ref || ':' || r.qtd, 'valor', r.valor, 'qtd', r.qtd,
      'produto', r.produto, 'nome', case when r.quantos = 1 then r.nome end, 'varios', r.quantos > 1,
      'metodo', public.vant_quick_metodo(p_uid, v_sessao, r.valor, case when r.quantos = 1 then r.produto end), 'fonte', 'produto');
    valores := valores || r.valor;
  end loop;

  -- 2. the values of today's DEFCON sales with no product, most used first
  if v_sessao is not null then
    for r in
      select round(ds.amount, 2) as valor, count(*) as usos, max(ds.created_at) as ultima
        from public.defcon_sales ds
       where ds.session_id = v_sessao and ds.user_id = p_uid and not ds.late and ds.product_id is null
         and ds.method in ('dinheiro','pix','cartao') and ds.amount > 0 and ds.amount <= 5000
       group by round(ds.amount, 2) order by usos desc, ultima desc
    loop
      exit when jsonb_array_length(lista) >= 3;
      continue when r.valor = any(valores);
      lista := lista || jsonb_build_object('id', 'v:' || (r.valor * 100)::bigint, 'valor', r.valor, 'qtd', 1,
        'produto', null, 'nome', null, 'metodo', public.vant_quick_metodo(p_uid, v_sessao, r.valor, null), 'fonte', 'historico');
      valores := valores || r.valor;
    end loop;
  end if;

  -- 3. the VANT Quick configuration
  select * into c from public.vant_quick_config where user_id = p_uid;
  if found and jsonb_array_length(lista) < 3 and not (round(c.valor, 2) = any(valores)) then
    lista := lista || jsonb_build_object('id', 'c', 'valor', round(c.valor, 2), 'qtd', 1, 'produto', null, 'nome', null,
      'metodo', c.metodo, 'fonte', 'config');
  end if;

  -- the label on each button: "1 unidade" / "2 unidades" (Rick's mockup). The product's name only when
  -- two buttons of the same quantity need telling apart ("Trufa · 1 un" R$ 20, "Água · 1 un" R$ 5)
  return (select coalesce(jsonb_agg(e || jsonb_build_object('rotulo',
            case when e ->> 'fonte' <> 'produto' then 'Venda rápida'
                 when e ->> 'nome' is not null and (select count(*) from jsonb_array_elements(lista) x where x ->> 'fonte' = 'produto' and x ->> 'qtd' = e ->> 'qtd') > 1
                   then (e ->> 'nome') || ' · ' || (e ->> 'qtd') || ' un'
                 when (e ->> 'qtd')::int = 1 then '1 unidade'
                 else (e ->> 'qtd') || ' unidades' end) order by n), '[]'::jsonb)
            from jsonb_array_elements(lista) with ordinality as y(e, n));
end $$;
revoke all on function public.vant_quick_opcoes(uuid) from public, anon, authenticated;
