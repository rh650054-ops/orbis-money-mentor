-- ============================================================================================
-- VANT Quick (09/12/2026, Rick): "a mesma regra independentemente da conexão".
-- Requires 20261205130000 (vant_quick_sincronizar, vant_quick_revisao) and 20261209120000.
--
-- With a connection, a Quick tap after the block's hour is refused (bloco_concluido, 20261209120000).
-- Without one, builds 46/47 KEPT the sale on the phone and this function later wrote it in the block
-- that had already ended. The next build no longer keeps such a tap. For a sale an older build did
-- keep in that situation, this function now:
--   * never writes it (not in the ended block, not in the next one);
--   * never drops it: it goes to vant_quick_revisao (motive 'bloco_concluido') with the time, price,
--     product, quantity, method, session and block of the tap, and the phone keeps it as
--     "precisa de revisão" (answer 'revisao_bloco_concluido', handled by every build as a review);
--   * answers the same on every resend (the existing "already in review" rule).
-- Unchanged: a sale tapped INSIDE its block's hour and synced later is written in that block at its
-- original time (even after the app closed the block); every other check, in the same order; sales
-- already written are not touched by this migration.
-- Rollback: run again the function of 20261205130000_vant_quick_venda_guardada.sql (rows already in
-- vant_quick_revisao stay there; nothing else is written by this change).
-- The body below is the one in production (20261205130000) plus the block marked "09/12".
-- ============================================================================================
create or replace function public.vant_quick_sincronizar(
  p_token text, p_id uuid, p_origem text, p_quando timestamptz, p_valor numeric,
  p_metodo text default null, p_produto uuid default null, p_qtd numeric default null,
  p_sessao uuid default null, p_bloco integer default null, p_opcao text default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare cr record; s record; v_dia date; v_motivo text; r jsonb; v_bloco int; v_inicio timestamptz;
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
  -- 09/12 (Rick): the same rule with or without a connection. A sale tapped AFTER its block's hour
  -- was over is never written, in that block or in the next one: it waits for review with all its
  -- data. The block's end is timer_started_at + 1 hour (a pause moves the start forward, so the end
  -- only ever moves later: a sale tapped inside the hour is never caught). 1 minute of tolerance,
  -- because p_quando is the phone's clock. No block from the phone: the session's current one.
  if v_motivo is null then
    select hb.timer_started_at into v_inicio from public.hourly_goal_blocks hb
     where hb.id = public.defcon_bloco_do_plano(s.id, coalesce(p_bloco, s.current_block_index, 0));
    if v_inicio is not null and p_quando >= v_inicio + interval '1 hour' + interval '1 minute' then
      v_motivo := 'bloco_concluido';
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
