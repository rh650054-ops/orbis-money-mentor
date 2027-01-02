-- ============================================================================================
-- VANT Quick — a quick sale kept on the phone without a connection (Rick, 05/12/2026, P0-2).
--
-- The widget / Live Activity now writes the tap on the phone (App Group) when the server does not
-- answer, and sends it later with everything of the moment of the tap: id, original time, price,
-- product, quantity, method, session and block. This function receives it:
--   * idempotent: the tap's id is the sale's id; a resend of a sale already there answers "repetido";
--   * the price is the one of the moment of the tap (Rick: "o preço válido é o preço no momento da
--     venda"), within the same sanity limits as every sale (> 0, <= 5000), product of the account;
--   * up to 48 h after the tap, a valid sale is written at its original time in its session and block
--     (defcon_lancar_conta with p_criado_em: same totals, stock, ranking and audit paths as any sale);
--   * after 48 h, a time in the future, a session that is not the account's / not of that day / gone,
--     a month whose ranking is closed, a frozen weekly/monthly prize or an ended competition over that
--     day, or an id already closed: never written, never dropped —
--     kept in vant_quick_revisao for review (the phone shows "precisa de revisão");
--   * the usage limits of live taps (interval, per day) do not apply: a queue of real sales sent
--     together is not a burst of taps.
-- Rollback: drop function vant_quick_sincronizar; drop table vant_quick_revisao (no sale is written there).
-- ============================================================================================

create table if not exists public.vant_quick_revisao (
  id uuid primary key,                       -- the tap's id (the sale id it would have had)
  user_id uuid not null references auth.users(id) on delete cascade,
  motivo text not null,
  dados jsonb not null,
  recebida_em timestamptz not null default now(),
  decidida_em timestamptz,
  decisao text check (decisao in ('lancada', 'recusada'))
);
create index if not exists vant_quick_revisao_conta on public.vant_quick_revisao (user_id, recebida_em desc);
alter table public.vant_quick_revisao enable row level security;
revoke all on public.vant_quick_revisao from public, anon, authenticated;
grant select on public.vant_quick_revisao to authenticated;
drop policy if exists vant_quick_revisao_dono on public.vant_quick_revisao;
create policy vant_quick_revisao_dono on public.vant_quick_revisao for select to authenticated using (user_id = auth.uid());

create or replace function public.vant_quick_sincronizar(
  p_token text, p_id uuid, p_origem text, p_quando timestamptz, p_valor numeric,
  p_metodo text default null, p_produto uuid default null, p_qtd numeric default null,
  p_sessao uuid default null, p_bloco integer default null, p_opcao text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare cr record; s record; v_dia date; v_motivo text; r jsonb; v_bloco int;
        v_dados jsonb := jsonb_build_object('quando', p_quando, 'valor', p_valor, 'metodo', p_metodo, 'produto', p_produto,
                                            'qtd', p_qtd, 'sessao', p_sessao, 'bloco', p_bloco, 'opcao', p_opcao, 'origem', p_origem);
begin
  if p_origem not in ('widget','atividade') then return jsonb_build_object('ok', false, 'motivo', 'origem_invalida'); end if;
  if p_token is null or p_token !~ '^vq1_[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'motivo', 'credencial_invalida'); end if;
  select * into cr from public.vant_quick_credenciais where hash = sha256(convert_to(p_token, 'UTF8'));
  if not found or cr.revogado_em is not null then return jsonb_build_object('ok', false, 'motivo', 'credencial_invalida'); end if;
  if cr.expira_em <= now() then return jsonb_build_object('ok', false, 'motivo', 'credencial_expirada'); end if;
  if public.vant_quick_bloqueada(cr.user_id) then return jsonb_build_object('ok', false, 'motivo', 'bloqueado'); end if;
  if p_id is null then return jsonb_build_object('ok', false, 'motivo', 'id_obrigatorio'); end if;
  perform pg_advisory_xact_lock(hashtextextended('vant_quick:' || p_id::text, 0));

  -- the same tap again (the first send did land, or this is a retry): once
  if exists (select 1 from public.defcon_sales where id = p_id and user_id = cr.user_id) then
    return jsonb_build_object('ok', true, 'aplicado', false, 'repetido', true, 'painel', public.vant_quick_painel(cr.user_id));
  end if;
  if exists (select 1 from public.vant_quick_revisao where id = p_id and user_id = cr.user_id) then
    return jsonb_build_object('ok', false, 'motivo', (select 'revisao_' || motivo from public.vant_quick_revisao where id = p_id));
  end if;

  v_dia := (p_quando at time zone 'America/Sao_Paulo')::date;
  v_motivo := case
    when p_quando is null or p_quando > now() + interval '5 minutes' then 'horario'
    when now() - p_quando > interval '48 hours' then 'mais_de_48h'
    when exists (select 1 from public.defcon_ids_encerrados where id = p_id) then 'sessao'
    when p_valor is null or p_valor <= 0 or p_valor > 5000 then 'valor'
    when p_produto is not null and not exists (select 1 from public.products pr where pr.id = p_produto and pr.user_id = cr.user_id) then 'produto'
    -- a month whose ranking already closed is never changed by a late sale
    when date_trunc('month', v_dia) < date_trunc('month', (now() at time zone 'America/Sao_Paulo')::date) then 'ranking_encerrado'
    -- a weekly / monthly prize already frozen for a period containing that day (Desafio Avante)
    when exists (select 1 from public.premio_fechamento pf where v_dia between pf.inicio and pf.fim and pf.congelado_em is not null) then 'ranking_encerrado'
    -- a competition of this seller that already ended over that day
    when exists (select 1 from public.competitions c join public.competition_participants cp on cp.competition_id = c.id and cp.user_id = cr.user_id
                  where v_dia between (c.starts_at at time zone 'America/Sao_Paulo')::date and (c.ends_at at time zone 'America/Sao_Paulo')::date
                    and c.ends_at < now()) then 'ranking_encerrado'
  end;
  if v_motivo is null then
    select * into s from public.challenge_sessions where id = p_sessao for update;
    if not found or s.user_id <> cr.user_id or not s.totais_servidor or s.date not in (v_dia, v_dia - 1) then
      v_motivo := 'sessao';
    end if;
  end if;
  if v_motivo is not null then
    insert into public.vant_quick_revisao (id, user_id, motivo, dados) values (p_id, cr.user_id, v_motivo, v_dados)
    on conflict (id) do nothing;
    return jsonb_build_object('ok', false, 'motivo', 'revisao_' || v_motivo, 'painel', public.vant_quick_painel(cr.user_id));
  end if;

  v_bloco := coalesce(p_bloco, s.current_block_index, 0);
  r := public.defcon_lancar_conta(cr.user_id, p_id, 'venda', s.id, v_bloco, round(p_valor, 2), coalesce(nullif(p_metodo, ''), 'pix'),
                                  p_produto, greatest(1, coalesce(p_qtd, 1)), null, p_origem, p_quando);
  if coalesce((r ->> 'encerrado')::boolean, false) then
    insert into public.vant_quick_revisao (id, user_id, motivo, dados) values (p_id, cr.user_id, 'sessao', v_dados) on conflict (id) do nothing;
    return jsonb_build_object('ok', false, 'motivo', 'revisao_sessao');
  end if;
  -- "synced" only when the sale is really there: otherwise the phone would drop a sale that was not written
  if not exists (select 1 from public.defcon_sales where id = p_id and user_id = cr.user_id) then
    insert into public.vant_quick_revisao (id, user_id, motivo, dados) values (p_id, cr.user_id, 'nao_gravada', v_dados) on conflict (id) do nothing;
    return jsonb_build_object('ok', false, 'motivo', 'revisao_nao_gravada');
  end if;
  return jsonb_build_object('ok', true, 'aplicado', coalesce((r ->> 'aplicado')::boolean, true), 'painel', public.vant_quick_painel(cr.user_id));
end $function$;
revoke all on function public.vant_quick_sincronizar(text, uuid, text, timestamptz, numeric, text, uuid, numeric, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.vant_quick_sincronizar(text, uuid, text, timestamptz, numeric, text, uuid, numeric, uuid, integer, text) to service_role;
