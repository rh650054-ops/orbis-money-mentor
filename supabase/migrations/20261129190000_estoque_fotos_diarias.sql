-- ============================================================================================
-- VANT Financial Core, E6 prep (Rick, 29/11/2026: "Aprovo preparar a captura diária do estoque
-- desde hoje"): one photo per account per day of the stock value, so that later the CMV can be
-- estimated as opening stock + purchases − closing stock.
--
-- The photo of day D is taken at 04:40 Brasília of D+1: after vendors who work past midnight
-- (their session is still day D) and after the abandoned-sessions job (04:10). If anything of the
-- NEXT day (a sale of a session dated D+1, a purchase or a production made on D+1) already
-- happened before the photo, the photo is marked "parcial" and says so.
-- Automatic, idempotent (one row per account and day; running again
-- the same day refreshes that day's photo, never adds one). Never invents a past value: the first
-- photo is today's. An item without cost is NOT counted as zero: it is counted apart and the photo
-- is marked "parcial". Read-only for the app (each account reads its own photos); nothing else is
-- changed. Value per product: the finished-stock average (custo_estoque, E4) when known, else the
-- product cost; per ingredient: its weighted average cost.
-- ============================================================================================

create table if not exists public.estoque_fotos (
  user_id uuid not null references auth.users(id) on delete cascade,
  dia date not null,
  valor_produtos numeric not null,
  valor_insumos numeric not null,
  itens integer not null,
  itens_sem_custo integer not null,
  unidades_sem_custo numeric not null,
  qualidade text not null check (qualidade in ('completo', 'parcial')),
  movimentos_dia_seguinte integer not null default 0,
  itens_json jsonb not null,
  capturado_em timestamptz not null default now(),
  primary key (user_id, dia)
);
alter table public.estoque_fotos enable row level security;
drop policy if exists "dono le fotos do estoque" on public.estoque_fotos;
create policy "dono le fotos do estoque" on public.estoque_fotos for select using (user_id = auth.uid());
revoke all on public.estoque_fotos from public, anon, authenticated;
grant select on public.estoque_fotos to authenticated;

create or replace function public.estoque_fotografar(p_dia date default null) returns integer
language plpgsql security definer set search_path to 'public' as $$
declare v_dia date := coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date - 1); n int;
        v_inicio_seguinte timestamptz := ((coalesce(p_dia, (now() at time zone 'America/Sao_Paulo')::date - 1) + 1)::timestamp at time zone 'America/Sao_Paulo');
begin
  with itens as (
    select p.user_id, 'produto' as tipo, p.id, p.name as nome, greatest(coalesce(p.stock_quantity, 0), 0)::numeric as qtd,
           -- custo_estoque comes with E4 (#410); read through jsonb so this works before and after it
           nullif(coalesce(nullif((to_jsonb(p) ->> 'custo_estoque')::numeric, 0), p.cost, 0), 0) as custo
      from public.products p
     where coalesce(p.is_active, true) and coalesce(p.controla_estoque, true) and coalesce(p.stock_quantity, 0) > 0
    union all
    select i.user_id, 'insumo', i.id, i.name, greatest(coalesce(i.stock_quantity, 0), 0), nullif(coalesce(i.cost_per_unit, 0), 0)
      from public.ingredients i where coalesce(i.stock_quantity, 0) > 0
  ), por_conta as (
    select user_id,
           round(coalesce(sum(qtd * custo) filter (where tipo = 'produto'), 0), 2) as vp,
           round(coalesce(sum(qtd * custo) filter (where tipo = 'insumo'), 0), 2) as vi,
           count(*)::int as itens, count(*) filter (where custo is null)::int as sem,
           coalesce(sum(qtd) filter (where custo is null), 0) as un_sem,
           jsonb_agg(jsonb_build_object('tipo', tipo, 'id', id, 'nome', left(nome, 60), 'qtd', qtd, 'custo', custo) order by tipo, nome) as js
      from itens where exists (select 1 from auth.users a where a.id = itens.user_id)
     group by user_id
  ), depois as (
    select u.user_id, count(*)::int as n from (
      select s.user_id from public.defcon_sales s join public.challenge_sessions cs on cs.id = s.session_id
       where cs.date > v_dia and s.created_at >= v_inicio_seguinte
      union all select c.user_id from public.compras_mercadoria c where c.created_at >= v_inicio_seguinte
      union all select m.user_id from public.producao_movimentos m where m.criado_em >= v_inicio_seguinte) u
    group by u.user_id
  )
  insert into public.estoque_fotos as f (user_id, dia, valor_produtos, valor_insumos, itens, itens_sem_custo, unidades_sem_custo, qualidade, movimentos_dia_seguinte, itens_json, capturado_em)
  select pc.user_id, v_dia, vp, vi, itens, sem, un_sem, case when sem = 0 and coalesce(d.n, 0) = 0 then 'completo' else 'parcial' end,
         coalesce(d.n, 0), js, now()
    from por_conta pc left join depois d on d.user_id = pc.user_id
  on conflict (user_id, dia) do update
     set valor_produtos = excluded.valor_produtos, valor_insumos = excluded.valor_insumos, itens = excluded.itens,
         itens_sem_custo = excluded.itens_sem_custo, unidades_sem_custo = excluded.unidades_sem_custo,
         qualidade = excluded.qualidade, movimentos_dia_seguinte = excluded.movimentos_dia_seguinte, itens_json = excluded.itens_json, capturado_em = excluded.capturado_em;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.estoque_fotografar(date) from public, anon, authenticated;

-- 07:40 UTC = 04:40 Brasília: the closing stock of the previous day
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'estoque-foto-diaria';
    perform cron.schedule('estoque-foto-diaria', '40 7 * * *', $c$ select public.estoque_fotografar(); $c$);
  end if;
end $$;
