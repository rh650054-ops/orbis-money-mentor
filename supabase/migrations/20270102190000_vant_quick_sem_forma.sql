-- ============================================================================================
-- VANT Quick stops guessing the payment method (Rick, 02/01/2027).
--
-- The bug: the lock screen button never asked how the customer paid, and the server filled it in:
-- last sale of the same value today, else the VANT Quick configuration, else CASH. The first sale of
-- each value was born as cash and every following one copied it. For a seller with a bank, the same
-- sale then counted twice at midnight when he did not type the cash of the day: once as cash (the
-- guess) and once as the Pix the bank showed.
--
-- Rick's decision: "no one-click, a gente deixa somente uma venda e 2 vendas. Ai no final do dia, se
-- ele tem um banco conectado, vai mostrar o tanto que ele vendeu no Pix e ele vai colocar o tanto que
-- ele fez no dinheiro".
--
-- Now:
--  1. a sale from VANT Quick is stored with the form OPEN (defcon_sales.forma_aberta), inside the Pix
--     bucket: revenue, goal, ranking and Foco count it at once, exactly as before, and the closing
--     ("dinheiro" typed, the rest is Pix) is the one that already exists. It is decided in ONE place
--     (defcon_lancar_conta, by the origin), so the iPhones already installed, which may still send a
--     method, and the sales kept offline follow it with no new version;
--  2. the buttons are 1 and 2 units of ONE price (same-price flavours together): no other tier, no second price;
--  3. a day left without the cash typed can be asked for later (quick_dinheiro_pendente).
-- Unchanged: sales launched in the app with the method chosen, banco_reconciliar, the ranking, the
-- edge function vant-quick, comeco_config. Sales already written are NOT touched here.
-- Order: this migration BEFORE the site (the new screens read forma_aberta).
-- Undo: supabase/rollback/rollback_20270102190000_vant_quick_sem_forma.sql
-- ============================================================================================

-- nullable on purpose: defcon_venda_restaurar puts back rows archived before this column existed
alter table public.defcon_sales add column if not exists forma_aberta boolean default false;
comment on column public.defcon_sales.forma_aberta is
  'true = VANT Quick sale: nobody said how the customer paid. It sits in method = pix (the rest) until the cash of the day is typed.';

-- 1. one place decides the form, by where the sale came from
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
    insert into public.defcon_sales (id, user_id, session_id, block_index, amount, method, late, product_id, qty, created_at, forma_aberta)
    values (p_id, uid, p_sessao, p_bloco, round(p_valor, 2),
            -- 02/01/2027 (Rick): VANT Quick never asks how the customer paid, so it never claims it. Whatever a
            -- phone sends as the method is ignored: the sale goes in with the form open (the "rest" bucket, Pix).
            case when p_tipo = 'gorjeta' then 'gorjeta' when p_tipo = 'venda_tardia' or p_origem in ('widget','atividade') then 'pix'
                 else coalesce(nullif(p_metodo,''),'dinheiro') end,
            p_tipo = 'venda_tardia', p_produto, greatest(1, coalesce(p_qtd, 1)), v_quando, p_tipo = 'venda' and p_origem in ('widget','atividade'))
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

-- 2. the two buttons: 1 and 2 units of ONE price, whatever the flavour (Rick, 02/01/2027: "somente uma venda
-- e 2 vendas"; "levo muita mercadoria de varios sabores... senao vai ficar um monte de botao"). Products of
-- today with the same price and the same "2 por" price are one group: the group sold the most today, then the
-- cheapest. This REPLACES the rule of 28/11 ("two products at the same price are never merged"). The flavour is
-- settled by the count at the end of the day (20270102160000); until then each sale is booked to the flavour
-- with most left of what was taken. `ref` names the group and does not change with the sales, so a button
-- already drawn on the phone keeps working. No product: the value sold the most today, or the configuration.
-- The price of 2 is the registered "2 por" price; with none, twice the price of 1 (never an invented discount).
create or replace function public.vant_quick_opcoes(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date; v_sessao uuid; r record;
begin
  select id into v_sessao from public.challenge_sessions where user_id = p_uid and date = v_dia;

  with prods as (
    select p.id, p.name, round(p.sale_price, 2) as valor,
           (select min(round(t.price, 2)) from public.product_price_tiers t
             where t.user_id = p_uid and t.product_id = p.id and t.qty = 2 and t.price > 0 and t.price <= 5000) as dois,
           (select count(*) from public.defcon_sales ds where ds.session_id = v_sessao and ds.product_id = p.id and not coalesce(ds.late, false)) as usos,
           coalesce((select l.qty_initial - l.qty_sold from public.defcon_daily_loadout l
                      where l.user_id = p_uid and l.date = v_dia and l.product_id = p.id limit 1), 0) as resta
      from public.products p
     where p.user_id = p_uid and p.is_active and not p.open_price and p.sale_price > 0 and p.sale_price <= 5000
       and (exists (select 1 from public.defcon_daily_loadout l where l.user_id = p_uid and l.date = v_dia and l.product_id = p.id)
            or exists (select 1 from public.defcon_sales ds where ds.session_id = v_sessao and ds.product_id = p.id)))
  select valor, coalesce(dois, valor * 2) as dois, count(*) as quantos, min(name) as nome, min(id::text)::uuid as ref,
         (array_agg(id order by resta desc, id::text))[1] as produto, sum(usos) as usos, count(*) over () as grupos
    into r
    from prods group by prods.valor, coalesce(prods.dois, prods.valor * 2)
   order by usos desc, valor asc, nome asc limit 1;
  if found then
    return (select jsonb_agg(jsonb_build_object('id', 'p:' || r.ref || ':' || q.qtd, 'valor', q.valor, 'qtd', q.qtd, 'produto', r.produto,
                     'nome', case when r.quantos = 1 then r.nome end, 'metodo', null, 'fonte', 'produto',
                     -- the name only when today has other prices and this one is of a single product
                     'rotulo', case when r.grupos > 1 and r.quantos = 1 then r.nome || ' · ' || q.qtd || ' un'
                                    when q.qtd = 1 then '1 unidade' else '2 unidades' end) order by q.qtd)
              from (values (1, r.valor), (2, r.dois)) as q(qtd, valor) where q.valor <= 5000);
  end if;

  -- no product today: the value of one sale (a "2 vendas" tap never becomes the new value of one)
  select round(ds.amount, 2) as valor, 'historico' as fonte, 'v:' || (round(ds.amount, 2) * 100)::bigint as id into r
    from public.defcon_sales ds
   where ds.session_id = v_sessao and ds.user_id = p_uid and not coalesce(ds.late, false) and ds.product_id is null and coalesce(ds.qty, 1) = 1
     and ds.method in ('dinheiro','pix','cartao') and ds.amount > 0 and ds.amount <= 5000
   group by round(ds.amount, 2) order by count(*) desc, max(ds.created_at) desc limit 1;
  if not found then
    select round(c.valor, 2) as valor, 'config' as fonte, 'c' as id into r from public.vant_quick_config c where c.user_id = p_uid;
    if not found then return '[]'::jsonb; end if;
  end if;
  return (select jsonb_agg(jsonb_build_object('id', case when q.qtd = 1 then r.id else 'v:' || (q.valor * 100)::bigint end, 'valor', q.valor,
                   'qtd', q.qtd, 'produto', null, 'nome', null, 'metodo', null,
                   'fonte', case when q.qtd = 1 then r.fonte else 'historico' end,
                   'rotulo', case when q.qtd = 1 then '1 venda' else '2 vendas' end) order by q.qtd)
            from (values (1, r.valor), (2, r.valor * 2)) as q(qtd, valor) where q.valor <= 5000);
end $$;
revoke all on function public.vant_quick_opcoes(uuid) from public, anon, authenticated;
drop function if exists public.vant_quick_metodo(uuid, uuid, numeric, uuid);   -- the guess

-- 3. what is still open on a day: the VANT Quick sales of that day until the cash is typed (or the day
-- is split by hand). Zero = nothing to ask.
create or replace function public.quick_sem_forma(p_user uuid, p_dia date) returns numeric
language sql stable security definer set search_path to 'public' as $$
  select coalesce(round(sum(s.amount), 2), 0)
    from public.challenge_sessions cs join public.defcon_sales s on s.session_id = cs.id and s.forma_aberta
   where cs.user_id = p_user and cs.date = p_dia
     and not exists (select 1 from public.daily_sales d where d.user_id = p_user and d.date = p_dia and (d.dinheiro_informado is not null or d.pix_manual))
     and not exists (select 1 from public.defcon_ajustes j where j.session_id = cs.id and j.tipo = 'redistribuicao')
$$;
revoke all on function public.quick_sem_forma(uuid, date) from public, anon, authenticated;

-- the most recent day of the last 7 (never today: today is asked at the closing) still waiting for the cash
create or replace function public.quick_dinheiro_pendente() returns table(dia date, vendeu numeric, aberto numeric)
language sql stable security definer set search_path to 'public' as $$
  select d.date, round(coalesce(d.total_profit, 0) + coalesce(d.total_debt, 0), 2), q.aberto
    from public.daily_sales d
    cross join lateral (select public.quick_sem_forma(auth.uid(), d.date) as aberto) q
   where d.user_id = auth.uid() and q.aberto > 0
     and d.date between (now() at time zone 'America/Sao_Paulo')::date - 7 and (now() at time zone 'America/Sao_Paulo')::date - 1
     and not exists (select 1 from public.challenge_sessions cs where cs.user_id = auth.uid() and cs.date = d.date and cs.status = 'active')
   order by d.date desc limit 1
$$;
revoke all on function public.quick_dinheiro_pendente() from public, anon;
grant execute on function public.quick_dinheiro_pendente() to authenticated;

-- 4. a Pix that arrives the next morning still goes back to its day when that day has cash typed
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
           -- 02/01/2027: an open VANT Quick sale may have been cash, so the cash typed at the closing fits in it
           coalesce(sum(s.amount) filter (where s.method = 'dinheiro' or s.forma_aberta), 0) as dinheiro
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

-- 5. the new seller's summary: an open sale is not a proven Pix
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
  select count(*) as vendas, count(*) filter (where method = 'pix' and not coalesce(forma_aberta, false)) as no_pix into d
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
