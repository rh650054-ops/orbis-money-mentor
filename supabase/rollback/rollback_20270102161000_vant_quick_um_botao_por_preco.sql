-- Undo of 20270102161000: the lock screen goes back to one button per product (rule of 28/11, 20261128180000).
-- If another migration changed vant_quick_opcoes after this one, take the body from that one instead.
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
    select o.*, (select count(*) from public.defcon_sales ds where ds.session_id = v_sessao and ds.product_id = o.produto
                   and ds.qty = o.qtd and abs(ds.amount - o.valor) < 0.005) as usos
      from opc o order by usos desc, qtd asc, valor asc, nome asc
  loop
    -- one option per product and quantity: two products at the same price stay two options
    exit when jsonb_array_length(lista) >= 3;
    lista := lista || jsonb_build_object('id', 'p:' || r.produto || ':' || r.qtd, 'valor', r.valor, 'qtd', r.qtd,
      'produto', r.produto, 'nome', r.nome, 'metodo', public.vant_quick_metodo(p_uid, v_sessao, r.valor, r.produto), 'fonte', 'produto');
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

  -- the label on each button: with more than one product among the options, the product's name
  -- tells them apart ("Trufa · 1 un"); with one, "1 unidade" / "2 unidades" (Rick's mockup)
  return (select coalesce(jsonb_agg(e || jsonb_build_object('rotulo',
            case when e ->> 'fonte' <> 'produto' then 'Venda rápida'
                 when (select count(distinct x ->> 'produto') from jsonb_array_elements(lista) x where x ->> 'fonte' = 'produto') > 1
                   then (e ->> 'nome') || ' · ' || (e ->> 'qtd') || ' un'
                 when (e ->> 'qtd')::int = 1 then '1 unidade'
                 else (e ->> 'qtd') || ' unidades' end) order by n), '[]'::jsonb)
            from jsonb_array_elements(lista) with ordinality as y(e, n));
end $$;
revoke all on function public.vant_quick_opcoes(uuid) from public, anon, authenticated;
