-- ============================================================================================
-- VANT Quick (09/12/2026): a tap after the block's hour no longer lands in the ended block.
-- Requires 20261128180000 (vant_quick_executar with options) and 20261128190000 (panel with block).
--
-- The bug Rick saw: at 0:00 the lock screen kept "DEFCON ATIVO". The block is only closed by the
-- APP (block report -> break -> next block), and the app is suspended behind a locked phone. Until
-- it is opened, hourly_goal_blocks.timer_status stays 'running', so a sale tapped on the lock
-- screen or on the widget minutes after the hour was written into the block that had already ended.
--
-- Now: when the current block's hour is over (timer_started_at + 1 hour, the same end the panel
-- sends as "blocoFim"; a pause moves timer_started_at, so paused time never counts), a sale or an
-- approach from VANT Quick is refused with 'bloco_concluido' and NOTHING is written. The iPhone
-- says "Bloco concluído — abra a VANT"; the seller opens the app, which closes the block and starts
-- the next one, and the sale is registered there.
--
-- What does NOT change:
--  - how blocks are counted, closed or advanced (still only the app, with its own rules);
--  - sales made inside the app (defcon_lancar and the ledger): untouched;
--  - 'painel' and 'status' (reads) and every other refusal, in the same order as before;
--  - a resend of a tap already applied still answers "repetido" (checked before this rule).
-- 10 s of tolerance: a tap made at 59:59 whose request arrives a moment later is still that block's.
-- The edge function vant-quick forwards the new motive as it is (HTTP 400, like any motive it does
-- not list); the iPhone treats every answer below 500 as a final refusal. No function to publish.
-- The body below is the one in production (20261128180000) plus the new check, marked "09/12".
-- ============================================================================================
create or replace function public.vant_quick_executar(p_token text, p_acao text, p_id uuid default null, p_origem text default 'widget',
  p_opcao text default null, p_valor numeric default null)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare cr record; s record; b record; o jsonb; v_dia date := (now() at time zone 'America/Sao_Paulo')::date;
        lim record; r jsonb;
begin
  if p_acao not in ('venda','abordagem','painel','status') then return jsonb_build_object('ok', false, 'motivo', 'acao_invalida'); end if;
  if p_origem not in ('widget','atividade') then return jsonb_build_object('ok', false, 'motivo', 'origem_invalida'); end if;
  if p_token is null or p_token !~ '^vq1_[0-9a-f]{64}$' then return jsonb_build_object('ok', false, 'motivo', 'credencial_invalida'); end if;

  select * into cr from public.vant_quick_credenciais where hash = sha256(convert_to(p_token, 'UTF8')) for update;
  if not found or cr.revogado_em is not null then return jsonb_build_object('ok', false, 'motivo', 'credencial_invalida'); end if;
  if cr.expira_em <= now() then return jsonb_build_object('ok', false, 'motivo', 'credencial_expirada'); end if;
  if public.vant_quick_bloqueada(cr.user_id) then return jsonb_build_object('ok', false, 'motivo', 'bloqueado'); end if;

  if p_acao = 'painel' then    -- reading never counts against the usage limits
    return jsonb_build_object('ok', true, 'painel', public.vant_quick_painel(cr.user_id));
  end if;
  if p_id is null then return jsonb_build_object('ok', false, 'motivo', 'id_obrigatorio'); end if;
  -- the same tap id is handled one request at a time (a late original vs. the status question)
  perform pg_advisory_xact_lock(hashtextextended('vant_quick:' || p_id::text, 0));

  if p_acao = 'status' then    -- never counts against the limits, never writes a sale
    if exists (select 1 from public.defcon_sales where id = p_id and user_id = cr.user_id)
       or exists (select 1 from public.defcon_abordagens where id = p_id and user_id = cr.user_id) then
      return jsonb_build_object('ok', true, 'existe', true, 'painel', public.vant_quick_painel(cr.user_id));
    end if;
    insert into public.defcon_ids_encerrados (id, user_id, motivo) values (p_id, cr.user_id, 'consultada_sem_registro')
    on conflict (id) do nothing;
    return jsonb_build_object('ok', true, 'existe', false, 'painel', public.vant_quick_painel(cr.user_id));
  end if;

  if not coalesce((select vant_quick from public.defcon_persistencia_config), false) then
    return jsonb_build_object('ok', false, 'motivo', 'desativado');
  end if;
  -- a resend of a tap already applied answers what happened, without counting the use again
  if exists (select 1 from public.defcon_sales where id = p_id and user_id = cr.user_id)
     or exists (select 1 from public.defcon_abordagens where id = p_id and user_id = cr.user_id) then
    return jsonb_build_object('ok', true, 'aplicado', false, 'repetido', true, 'painel', public.vant_quick_painel(cr.user_id));
  end if;
  -- the iPhone was already told "not registered" for this id (status): it stays that way
  if exists (select 1 from public.defcon_ids_encerrados where id = p_id) then
    return jsonb_build_object('ok', false, 'motivo', 'encerrada');
  end if;

  lim := public.vant_quick_limites();
  if cr.ultimo_uso_em is not null and now() - cr.ultimo_uso_em < make_interval(secs => lim.intervalo_ms / 1000.0) then
    return jsonb_build_object('ok', false, 'motivo', 'rapido_demais');
  end if;
  if cr.uso_dia = v_dia and cr.usos_no_dia >= lim.por_dia then
    return jsonb_build_object('ok', false, 'motivo', 'limite_do_dia');
  end if;

  select * into s from public.challenge_sessions where user_id = cr.user_id and date = v_dia for update;
  if not found or s.status <> 'active' then return jsonb_build_object('ok', false, 'motivo', 'sem_defcon'); end if;
  if not s.totais_servidor then return jsonb_build_object('ok', false, 'motivo', 'defcon_nao_habilitado'); end if;
  -- an old build wrote to this session: two writers counting at once could diverge (ADR 0001 §7.1)
  if s.cliente_antigo_em is not null then return jsonb_build_object('ok', false, 'motivo', 'atualize_outro_aparelho'); end if;
  select hb.* into b from public.hourly_goal_blocks hb where hb.id = public.defcon_bloco_do_plano(s.id, s.current_block_index);
  if not found or coalesce(b.timer_status, '') <> 'running' then return jsonb_build_object('ok', false, 'motivo', 'bloco_parado'); end if;
  -- 09/12: the block's hour is over and the app has not closed it yet (phone locked, app closed).
  -- Nothing is written into an ended block; the fresh panel goes back so the phone redraws.
  if b.timer_started_at is not null and now() >= b.timer_started_at + interval '1 hour' + interval '10 seconds' then
    return jsonb_build_object('ok', false, 'motivo', 'bloco_concluido', 'painel', public.vant_quick_painel(cr.user_id));
  end if;

  if p_acao = 'venda' then
    -- the option the button showed, rebuilt here: never a price, product or method from the phone.
    --  - an option id: that option (V2 widget / lock screen);
    --  - no id but a price (a V2 lock screen drawn before the list arrived): the first option, if its
    --    price is the one drawn (checked below);
    --  - neither (build 31): the VANT Quick config only, the value its button shows ("rapida")
    select e into o from jsonb_array_elements(public.vant_quick_opcoes(cr.user_id)) with ordinality as x(e, n)
     where case when p_opcao is not null then e ->> 'id' = p_opcao
                when p_valor is not null then true
                else e ->> 'fonte' = 'config' end
     order by n limit 1;
    -- build 31 with a config whose value is also a product's or today's price (so it is not listed
    -- as its own option): the config itself, never the product or another value
    if o is null and p_opcao is null and p_valor is null then
      select jsonb_build_object('id', 'c', 'valor', round(q.valor, 2), 'qtd', 1, 'produto', null, 'metodo', q.metodo, 'fonte', 'config')
        into o from public.vant_quick_config q where q.user_id = cr.user_id;
    end if;
    if o is null then
      return jsonb_build_object('ok', false, 'motivo', case when p_opcao is null then 'sem_valor' else 'opcao_indisponivel' end,
                                'painel', public.vant_quick_painel(cr.user_id));
    end if;
    if p_valor is not null and abs((o ->> 'valor')::numeric - p_valor) >= 0.005 then
      return jsonb_build_object('ok', false, 'motivo', 'opcao_mudou', 'painel', public.vant_quick_painel(cr.user_id));
    end if;
    r := public.defcon_lancar_conta(cr.user_id, p_id, 'venda', s.id, s.current_block_index, (o ->> 'valor')::numeric, o ->> 'metodo',
                                    nullif(o ->> 'produto', '')::uuid, (o ->> 'qtd')::numeric, null, p_origem);
  else
    r := public.defcon_lancar_conta(cr.user_id, p_id, 'abordagem', s.id, s.current_block_index, null, null, null, null, null, p_origem);
  end if;

  update public.vant_quick_credenciais
     set ultimo_uso_em = now(),
         usos_no_dia = case when uso_dia = v_dia then usos_no_dia + 1 else 1 end, uso_dia = v_dia
   where id = cr.id;
  return jsonb_build_object('ok', true, 'aplicado', (r ->> 'aplicado')::boolean, 'painel', public.vant_quick_painel(cr.user_id));
end $$;
revoke all on function public.vant_quick_executar(text, text, uuid, text, text, numeric) from public, anon, authenticated;
grant execute on function public.vant_quick_executar(text, text, uuid, text, text, numeric) to service_role;
