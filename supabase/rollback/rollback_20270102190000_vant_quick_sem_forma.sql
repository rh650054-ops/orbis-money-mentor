-- Undo of 20270102190000 (VANT Quick without guessing the payment method).
-- Publish the previous site FIRST (its screens do not read forma_aberta), then run this.
-- The functions go back exactly as they were. Sales already written keep their value and stay in Pix;
-- the column stays, on purpose: it is the only record of which sales had no form.
drop function if exists public.quick_dinheiro_pendente();
drop function if exists public.quick_sem_forma(uuid, date);
create or replace function public.vant_quick_metodo(p_uid uuid, p_sessao uuid, p_valor numeric, p_produto uuid) returns text
language sql stable security definer set search_path to 'public' as $$
  select coalesce(
    (select ds.method from public.defcon_sales ds
      where ds.session_id = p_sessao and ds.user_id = p_uid and not ds.late and ds.method in ('dinheiro','pix','cartao')
        and abs(ds.amount - p_valor) < 0.005 and (p_produto is null or ds.product_id = p_produto)
      order by ds.created_at desc limit 1),
    (select c.metodo from public.vant_quick_config c where c.user_id = p_uid),
    'dinheiro')
$$;
revoke all on function public.vant_quick_metodo(uuid, uuid, numeric, uuid) from public, anon, authenticated;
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
create or replace function public.defcon_lancar_conta(uid uuid, p_id uuid, p_tipo text, p_sessao uuid, p_bloco integer,
  p_valor numeric default null, p_metodo text default null, p_produto uuid default null, p_qtd numeric default null,
  p_split jsonb default null, p_origem text default 'app', p_criado_em timestamptz default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare s record; d record; atual record; feito boolean := true; v_quando timestamptz;
begin
  if uid is null then raise exception 'nao_autenticado'; end if;
  if p_id is null then raise exception 'id_obrigatorio'; end if;
  if p_origem not in ('app','widget','atividade') then raise exception 'origem_invalida'; end if;
  select * into s from public.challenge_sessions where id = p_sessao for update;
  if not found or s.user_id <> uid then raise exception 'sessao_invalida'; end if;
  if not s.totais_servidor then raise exception 'sessao_nao_servidor'; end if;  -- the client keeps today's path
  if p_bloco is null or p_bloco < 0 then raise exception 'bloco_invalido'; end if;
  -- when it happened on the phone (an offline sale goes up later and keeps its hour): never in the
  -- future, never before the session's day
  v_quando := least(now(), greatest(coalesce(p_criado_em, now()), s.date::timestamptz - interval '1 day'));

  -- an id already closed (deleted, or answered "not registered") never becomes a sale/approach
  if p_tipo in ('venda','venda_tardia','gorjeta','abordagem') and exists (select 1 from public.defcon_ids_encerrados where id = p_id) then
    return jsonb_build_object('aplicado', false, 'encerrado', true, 'id', p_id);
  end if;

  if p_tipo in ('venda','venda_tardia','gorjeta') then
    if p_valor is null or p_valor <= 0 or p_valor > 5000 then raise exception 'valor_invalido'; end if;
    insert into public.defcon_sales (id, user_id, session_id, block_index, amount, method, late, product_id, qty, created_at)
    values (p_id, uid, p_sessao, p_bloco, round(p_valor, 2),
            case p_tipo when 'gorjeta' then 'gorjeta' when 'venda_tardia' then 'pix' else coalesce(nullif(p_metodo,''),'dinheiro') end,
            p_tipo = 'venda_tardia', p_produto, greatest(1, coalesce(p_qtd, 1)), v_quando)
    on conflict (id) do nothing;
    feito := found;
  elsif p_tipo = 'apagar_venda' then
    delete from public.defcon_sales where id = p_id and user_id = uid and session_id = p_sessao;
    feito := found;
    -- whether it was there or not (still on its way): this id is closed for good
    insert into public.defcon_ids_encerrados (id, user_id, motivo) values (p_id, uid, 'apagada') on conflict (id) do nothing;
  elsif p_tipo = 'abordagem' then
    insert into public.defcon_abordagens (id, user_id, session_id, block_index, origem, criado_em)
    values (p_id, uid, p_sessao, p_bloco, p_origem, v_quando) on conflict (id) do nothing;
    feito := found;
  elsif p_tipo = 'redistribuir' then
    -- p_split = the block's target split {dinheiro, cartao, pix, calote}; the difference to the derived
    -- one is stored once under p_id (a replay of the same id adds nothing)
    if exists (select 1 from public.defcon_ajustes where id = p_id) then feito := false;
    else
      atual := public.defcon_derivar(p_sessao, p_bloco);
      if abs((coalesce((p_split->>'dinheiro')::numeric,0) + coalesce((p_split->>'cartao')::numeric,0) + coalesce((p_split->>'pix')::numeric,0)
             + coalesce((p_split->>'calote')::numeric,0)) - (atual.dinheiro + atual.cartao + atual.pix + atual.calote)) >= 0.005 then
        raise exception 'redistribuicao_muda_total';
      end if;
      insert into public.defcon_ajustes (id, user_id, session_id, block_index, tipo, dinheiro, cartao, pix, calote, origem)
      values (p_id, uid, p_sessao, p_bloco, 'redistribuicao',
              round(coalesce((p_split->>'dinheiro')::numeric,0) - atual.dinheiro, 2), round(coalesce((p_split->>'cartao')::numeric,0) - atual.cartao, 2),
              round(coalesce((p_split->>'pix')::numeric,0) - atual.pix, 2), round(coalesce((p_split->>'calote')::numeric,0) - atual.calote, 2), 'app');
    end if;
  elsif p_tipo = 'valor_manual' then
    if p_valor is null or p_valor = 0 or abs(p_valor) > 5000 then raise exception 'valor_invalido'; end if;
    insert into public.defcon_ajustes (id, user_id, session_id, block_index, tipo, extra, origem)
    values (p_id, uid, p_sessao, p_bloco, 'valor_manual', round(p_valor, 2), 'app') on conflict (id) do nothing;
    feito := found;
  else
    raise exception 'tipo_invalido';
  end if;

  d := public.defcon_derivar(p_sessao, p_bloco);
  return jsonb_build_object(
    'aplicado', feito, 'id', p_id,
    'bloco', jsonb_build_object('indice', p_bloco, 'dinheiro', d.dinheiro, 'cartao', d.cartao, 'pix', d.pix, 'calote', d.calote,
                                'gorjeta', d.gorjeta, 'total', d.achieved, 'vendas', d.vendas, 'abordagens', d.abordagens),
    'sessao', (select jsonb_build_object('total', total_sold) from public.challenge_sessions where id = p_sessao),
    'dia', (select jsonb_build_object('vendas', count(*) filter (where not late and coalesce(method,'') <> 'gorjeta'))
              from public.defcon_sales where session_id = p_sessao)
            || jsonb_build_object('abordagens',
                 (select count(*) from public.defcon_sales where session_id = p_sessao and not late and coalesce(method,'') <> 'gorjeta')
               + (select count(*) from public.defcon_abordagens where session_id = p_sessao)));
end $$;
create or replace function public.banco_pix_atrasado_decidir(p_user uuid, p_desde date default null)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare
  hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_de date;   -- first day that may receive a late Pix
  n integer;
begin
  v_de := greatest(coalesce(p_desde, hoje - 6), public.banco_pix_atrasado_desde(), public.ranking_banco_desde(),
                   public.banco_ligou_em(p_user), public.ranking_congelado_ate() + 1);
  if p_user is null or v_de > hoje - 2 then return 0; end if;

  with b as materialized (
    select * from public.banco_entradas_base(p_user, v_de, hoje - 1)
  ),
  ses as (
    select cs.date as d, min(cs.started_at) as ini
      from public.challenge_sessions cs
     where cs.user_id = p_user and cs.date between v_de and hoje - 1
     group by cs.date
    having bool_or(cs.ended_at is not null)
  ),
  taps as (
    select cs.date as d, min(s.created_at) filter (where s.method <> 'gorjeta') as primeira,
           coalesce(sum(s.amount) filter (where s.method = 'dinheiro'), 0) as dinheiro
      from public.challenge_sessions cs join public.defcon_sales s on s.session_id = cs.id and not coalesce(s.late, false)
     where cs.user_id = p_user and cs.date between v_de and hoje - 1
     group by cs.date
  ),
  -- three Pix within one hour: he was already selling, even without opening the day
  movimento as (
    select x.dia as d, min(x.quando) as ini
      from (select b.dia, b.quando, lead(b.quando, 2) over (partition by b.dia order by b.quando) as terceiro
              from b where not b.maq and b.quando >= ((b.dia::timestamp + time '06:00') at time zone 'America/Sao_Paulo')) x
     where x.terceiro - x.quando <= interval '1 hour'
     group by x.dia
  ),
  banco as (select b.dia as d, sum(b.amount) as total from b group by b.dia),
  dias as (
    select ds.date as d, least(ses.ini, taps.primeira, movimento.ini) as ini,
           public.banco_lancado_dia(p_user, ds.date) as lancado,
           coalesce(ds.cash_sales, 0) as din, coalesce(taps.dinheiro, 0) as din_tocado,
           coalesce(banco.total, 0) as caiu
      from public.daily_sales ds
      join ses on ses.d = ds.date
      left join taps on taps.d = ds.date
      left join movimento on movimento.d = ds.date
      left join banco on banco.d = ds.date
     where ds.user_id = p_user and ds.date between v_de and hoje - 1 and not ds.pix_manual
       and exists (select 1 from public.bank_connections c
                    where c.user_id = p_user and coalesce(c.status, '') <> 'deleted'
                      and c.leitura_ok_em >= (((ds.date + 1)::timestamp) at time zone 'America/Sao_Paulo'))
  ),
  pares as (
    select e.d as entrada, v.d as venda, e.ini,
           round(v.lancado - v.din - v.caiu - coalesce((
             select sum(r.valor) from public.banco_recebimentos_vinculados(p_user, v.d + 1, hoje) r where r.dia_venda = v.d), 0), 2) as falta,
           -- cash the seller moved from Pix is the same sale the bank shows: it is not left over
           round(e.caiu - (e.lancado - least(e.din, e.din_tocado)), 2) as sobra
      from dias e join dias v on v.d = e.d - 1
     where e.lancado > 0 and v.lancado > 0
       and v.lancado - v.din - v.caiu > 0.005
       and e.caiu - (e.lancado - least(e.din, e.din_tocado)) > 0.005
  ),
  candidatos as (
    select b.transaction_id, b.amount, p.entrada, p.venda, p.falta, p.sobra,
           sum(b.amount) over (partition by p.entrada order by b.quando, b.transaction_id) as acumulado
      from pares p
      join b on b.dia = p.entrada
     where not b.maq and b.hora_real
       and b.quando >= ((p.entrada::timestamp + time '06:00') at time zone 'America/Sao_Paulo')
       and b.quando < p.ini
       and b.amount <= least(p.falta, p.sobra) + 0.005
  ),
  novo as materialized (
    select * from candidatos c where c.acumulado <= least(c.falta, c.sobra) + 0.005
  ),
  desfeito as (
    delete from public.banco_pix_atrasado l
     where l.user_id = p_user and l.dia_venda between v_de and hoje - 2
       and not exists (select 1 from novo where novo.transaction_id = l.transaction_id)
  )
  insert into public.banco_pix_atrasado as l (user_id, transaction_id, dia_entrada, dia_venda, valor, faltava, sobrava)
  select p_user, novo.transaction_id, novo.entrada, novo.venda, novo.amount, novo.falta, novo.sobra from novo
  on conflict (user_id, transaction_id) do update
    set dia_entrada = excluded.dia_entrada, dia_venda = excluded.dia_venda, valor = excluded.valor,
        faltava = excluded.faltava, sobrava = excluded.sobrava, decidido_em = now()
    where (l.dia_entrada, l.valor) is distinct from (excluded.dia_entrada, excluded.valor);
  get diagnostics n = row_count;
  return n;
end $function$;
create or replace function public.comeco_resumo()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare u uuid := auth.uid(); hoje date := (now() at time zone 'America/Sao_Paulo')::date; p record; v record; d record; h jsonb;
begin
  if u is null or not public._comeco_conta_nova(u) then return null; end if;
  select trial_end, plan_status into p from public.profiles where user_id = u;
  select coalesce(sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)), 0) as vendido, coalesce(sum(cost), 0) as mercadoria,
         coalesce(sum(coalesce(total_profit, 0) + coalesce(total_debt, 0)) filter (where date = hoje), 0) as vendido_hoje,
         coalesce(sum(cost) filter (where date = hoje), 0) as mercadoria_hoje
    into v from public.daily_sales where user_id = u;
  select count(*) as vendas, count(*) filter (where method = 'pix') as no_pix into d
    from public.defcon_sales where user_id = u and coalesce(method, '') <> 'gorjeta' and amount > 0;
  select coalesce(jsonb_agg(jsonb_build_object('hora', x.hora, 'total', x.total) order by x.hora), '[]'::jsonb) into h from (
    select extract(hour from created_at at time zone 'America/Sao_Paulo')::int as hora, round(sum(amount), 2) as total
      from public.defcon_sales where user_id = u and coalesce(method, '') <> 'gorjeta' and not late and amount > 0 group by 1) x;
  return jsonb_build_object(
    'hoje', hoje, 'fim', p.trial_end, 'assinante', p.plan_status = 'active',
    'dias_vendidos', public._comeco_dias_vendidos(u),
    'vendido', round(v.vendido, 2), 'vendido_hoje', round(v.vendido_hoje, 2),
    'gasto', round(v.mercadoria + coalesce((select sum(amount) from public.personal_expenses where user_id = u), 0), 2),
    'gasto_hoje', round(v.mercadoria_hoje + coalesce((select sum(amount) from public.personal_expenses where user_id = u and date = hoje), 0), 2),
    'vendas', d.vendas, 'no_pix', d.no_pix, 'horas', h,
    'abordagens_hoje', coalesce((select sum(b.approaches_count) from public.challenge_blocks b join public.challenge_sessions s on s.id = b.session_id where s.user_id = u and s.date = hoje), 0),
    'lugar', (select l.posicao_faturamento from public.leaderboard_stats l where l.user_id = u and l.mes_referencia = to_char(hoje, 'YYYY-MM') and l.dias_trabalhados_mes > 0),
    'pode_dia_extra', public._comeco_pode_dia_extra(u));
end $$;
