-- ============================================================================================
-- Daily stock photo, fix (Rick, 29/11/2026: "a fotografia das 04h40 representa efetivamente o
-- fechamento do dia anterior, sem incorporar movimentações da madrugada?").
--
-- Before: the 04:40 photo read the stock as it was at 04:40. Anything done between midnight and
-- 04:40 (a purchase, a production, a "Carga do dia", a stock edit, which several screens write
-- with no movement log) was inside the photo of the previous day; it was only flagged "parcial".
--
-- Now: the first time an item's stock changes on a new day (Brasília), its value just before that
-- change is kept (estoque_abertura). That value IS the close of the previous day, whoever made the
-- change and whether or not it left a log. The photo of day D uses it when it exists; when the item
-- did not move after midnight, the current value is the close. Items created after midnight are not
-- in the photo of D. A vendor still selling past midnight: while a DEFCON of an earlier day is
-- running, changes are that day's sales and do not open the new day; if that DEFCON is still running
-- at 04:40, the photo is "parcial" (its last sales may come after the photo).
-- Applies to every account with stock, like the photo. Nothing else is changed.
-- ============================================================================================

create table if not exists public.estoque_abertura (
  user_id uuid not null references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('produto', 'insumo')),
  item_id uuid not null,
  dia date not null,
  qtd numeric not null,
  custo numeric,
  em timestamptz not null default now(),
  primary key (tipo, item_id, dia)
);
create index if not exists estoque_abertura_user_dia on public.estoque_abertura (user_id, dia);
alter table public.estoque_abertura enable row level security;  -- internal: no policy, no grant
revoke all on public.estoque_abertura from public, anon, authenticated;

create or replace function public.estoque_abertura_registrar() returns trigger
language plpgsql security definer set search_path to 'public' as $$
declare v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if exists (select 1 from public.challenge_sessions cs
              where cs.user_id = new.user_id and cs.date < v_dia and cs.started_at is not null and cs.ended_at is null
                and cs.started_at > now() - interval '20 hours') then
    return null;  -- a DEFCON of an earlier day is still running: this is that day's movement
  end if;
  -- never in the way of a sale or a stock change: if this note cannot be written, the change goes on
  begin
    insert into public.estoque_abertura (user_id, tipo, item_id, dia, qtd, custo)
    values (new.user_id, tg_argv[0], new.id, v_dia, greatest(coalesce(old.stock_quantity, 0), 0),
            case when tg_argv[0] = 'produto' then nullif(coalesce(nullif((to_jsonb(old) ->> 'custo_estoque')::numeric, 0), (to_jsonb(old) ->> 'cost')::numeric, 0), 0)
                 else nullif(coalesce((to_jsonb(old) ->> 'cost_per_unit')::numeric, 0), 0) end)
    on conflict (tipo, item_id, dia) do nothing;
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.estoque_abertura_registrar() from public, anon, authenticated;
drop trigger if exists products_estoque_abertura on public.products;
create trigger products_estoque_abertura after update of stock_quantity on public.products
  for each row when (old.stock_quantity is distinct from new.stock_quantity) execute function public.estoque_abertura_registrar('produto');
drop trigger if exists ingredients_estoque_abertura on public.ingredients;
create trigger ingredients_estoque_abertura after update of stock_quantity on public.ingredients
  for each row when (old.stock_quantity is distinct from new.stock_quantity) execute function public.estoque_abertura_registrar('insumo');

create or replace function public.estoque_fotografar(p_dia date default null) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_dia date := coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date - 1); n int;
        v_corte timestamptz := ((coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date - 1) + 1)::timestamp at time zone 'America/Sao_Paulo');
begin
  with itens as (
    select p.user_id, 'produto' as tipo, p.id, p.name as nome,
           greatest(coalesce(a.qtd, p.stock_quantity, 0), 0)::numeric as qtd, a.qtd is not null as reconstruido,
           case when a.qtd is not null then a.custo
                else nullif(coalesce(nullif((to_jsonb(p) ->> 'custo_estoque')::numeric, 0), p.cost, 0), 0) end as custo
      from public.products p
      left join public.estoque_abertura a on a.tipo = 'produto' and a.item_id = p.id and a.dia = v_dia + 1
     where coalesce(p.is_active, true) and coalesce(p.controla_estoque, true) and p.created_at < v_corte
    union all
    select i.user_id, 'insumo', i.id, i.name, greatest(coalesce(a.qtd, i.stock_quantity, 0), 0), a.qtd is not null,
           case when a.qtd is not null then a.custo else nullif(coalesce(i.cost_per_unit, 0), 0) end
      from public.ingredients i
      left join public.estoque_abertura a on a.tipo = 'insumo' and a.item_id = i.id and a.dia = v_dia + 1
     where i.created_at < v_corte
  ), com_estoque as (select * from itens where qtd > 0),
  por_conta as (
    select user_id,
           round(coalesce(sum(qtd * custo) filter (where tipo = 'produto'), 0), 2) as vp,
           round(coalesce(sum(qtd * custo) filter (where tipo = 'insumo'), 0), 2) as vi,
           count(*)::int as itens, count(*) filter (where custo is null)::int as sem,
           coalesce(sum(qtd) filter (where custo is null), 0) as un_sem,
           count(*) filter (where reconstruido)::int as reconstruidos,
           jsonb_agg(jsonb_build_object('tipo', tipo, 'id', id, 'nome', left(nome, 60), 'qtd', qtd, 'custo', custo, 'reconstruido', reconstruido)
                     order by tipo, nome) as js
      from com_estoque where exists (select 1 from auth.users a where a.id = com_estoque.user_id)
     group by user_id
  )
  insert into public.estoque_fotos as f (user_id, dia, valor_produtos, valor_insumos, itens, itens_sem_custo, unidades_sem_custo, qualidade, movimentos_dia_seguinte, itens_json, capturado_em)
  select pc.user_id, v_dia, vp, vi, itens, sem, un_sem,
         case when sem = 0 and not exists (
                select 1 from public.challenge_sessions cs where cs.user_id = pc.user_id and cs.date <= v_dia
                   and cs.started_at is not null and cs.ended_at is null and cs.started_at > now() - interval '20 hours')
              then 'completo' else 'parcial' end,
         reconstruidos, js, now()
    from por_conta pc
  on conflict (user_id, dia) do update
     set valor_produtos = excluded.valor_produtos, valor_insumos = excluded.valor_insumos, itens = excluded.itens,
         itens_sem_custo = excluded.itens_sem_custo, unidades_sem_custo = excluded.unidades_sem_custo,
         qualidade = excluded.qualidade, movimentos_dia_seguinte = excluded.movimentos_dia_seguinte, itens_json = excluded.itens_json, capturado_em = excluded.capturado_em;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.estoque_fotografar(date) from public, anon, authenticated;
comment on column public.estoque_fotos.movimentos_dia_seguinte is 'items whose value was rebuilt from the value before their first change after midnight';
