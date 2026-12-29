-- ============================================================================================
-- VANT Quick: the lock screen buttons for EVERY account that uses the VANT on an iPhone.
--
-- Rick, 29/12/2026: "O Vant-Click nao ta funcionando, nao aparece esses botoes la" (build 64, an
-- account created the same day). Root cause: vant_quick_disponivel() answered true only for the
-- accounts of the 28/11 gradual release (7 in total). Every other account saw the DEFCON on the lock
-- screen with an empty row where the buttons go. A free-trial account could never enter a wave
-- either (waves asked for a paid Pro).
--
-- Now the question itself switches the account on. Only the iPhone app asks it (VigiaQuick, at sign-in
-- and whenever the app comes back), so accounts that use only the web or Android are not touched:
--   * no list and no plan rule: whoever can run a DEFCON has the buttons. A tap is only accepted
--     inside a DEFCON session started in the app, and the app itself asks for a plan when the free
--     days end;
--   * a session created BEFORE the account was switched on is not server-derived and the server
--     refuses its taps ('defcon_nao_habilitado'): that day keeps no buttons instead of buttons that
--     fail. The next DEFCON day has them;
--   * kept as they were: the global switches, the block by hand (vant_quick_bloquear_conta), an
--     account switched off by hand (defcon_desligar_conta), limits, credentials, the ledger.
-- No sale, session or total is changed.
--
-- Rollback: re-run vant_quick_disponivel from 20261128160000 and schedule 'vant-quick-plano' again
-- (20261129120000). Accounts switched on meanwhile: observacao = 'VANT Quick para todos'.
-- ============================================================================================

create or replace function public.vant_quick_disponivel() returns jsonb
language plpgsql volatile security definer set search_path to 'public' as $$
declare uid uuid := auth.uid(); v_ativo boolean;
begin
  if uid is null
     or not coalesce((select vant_quick and marcar_novas from public.defcon_persistencia_config), false)
     or public.vant_quick_bloqueada(uid) then
    return jsonb_build_object('interativo', false);
  end if;
  insert into public.defcon_persistencia_contas (user_id, ativo, observacao)
  values (uid, true, 'VANT Quick para todos')
  on conflict (user_id) do nothing;
  select ativo into v_ativo from public.defcon_persistencia_contas where user_id = uid;
  return jsonb_build_object('interativo', coalesce(v_ativo, false) and not exists (
    select 1 from public.challenge_sessions s
     where s.user_id = uid and s.date = (now() at time zone 'America/Sao_Paulo')::date
       and not s.totais_servidor));   -- any status: an ended DEFCON started again today is the same row
end $$;
revoke all on function public.vant_quick_disponivel() from public, anon;
grant execute on function public.vant_quick_disponivel() to authenticated;

-- The buttons are no longer a paid benefit: the daily job that paused them when the plan ended stops,
-- and whoever it had paused comes back (blocks by hand stay).
do $$
declare r record;
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'vant-quick-plano';
  end if;
  for r in select user_id from public.vant_quick_liberacao where pausado_por_plano_em is not null and recolhido_em is null loop
    perform public.vant_quick_bloquear_conta(r.user_id, false);
    update public.vant_quick_liberacao set pausado_por_plano_em = null where user_id = r.user_id;
  end loop;
end $$;
