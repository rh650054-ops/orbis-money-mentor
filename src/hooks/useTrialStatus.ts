import { useState, useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { planoLiberado } from "@/shared/lib/assinatura";
import { getBrazilDate } from "@/shared/lib/date-utils";

interface TrialStatus {
  isTrialActive: boolean;
  trialEnd: string | null;
  planStatus: string;
  daysRemaining: number;
  isExpired: boolean;
}

function toTrialStatusFields(profile: {
  is_trial_active: boolean | null;
  trial_end: string | null;
  plan_status: string | null;
}) {
  return {
    isTrialActive: profile.is_trial_active ?? false,
    trialEnd: profile.trial_end,
    planStatus: profile.plan_status ?? "trial",
  };
}

export function useTrialStatus(userId: string | undefined) {
  const [trialStatus, setTrialStatus] = useState<TrialStatus>({
    isTrialActive: false,
    trialEnd: null,
    planStatus: 'trial',
    daysRemaining: 0,
    isExpired: false,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!userId) {
      setLoading(false);
      return;
    }

    checkTrialStatus();
  }, [userId]);

  const checkTrialStatus = async () => {
    if (!userId) return;
    try {
      // Get current profile data
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('trial_end, is_trial_active, plan_status, is_demo, billing_exempt, created_at')
        .eq('user_id', userId)
        .maybeSingle();

      if (error) throw error;

      if (!profile) {
        setLoading(false);
        return;
      }

      // Contas demo têm acesso ilimitado
      if (profile.is_demo && profile.billing_exempt) {
        setTrialStatus({
          isTrialActive: true,
          trialEnd: null,
          planStatus: 'active',
          daysRemaining: 999,
          isExpired: false,
        });
        setLoading(false);
        return;
      }

      // Check if trial expired for non-demo users
      const { error: trialErr } = await supabase.rpc('check_trial_expired', { user_uuid: userId });
      if (trialErr) avisar.erro("useTrialStatus: check_trial_expired", trialErr);

      // Compara datas no fuso de Brasília para evitar leituras erradas perto da meia-noite
      const trialEndDate = profile.trial_end
        ? new Date(profile.trial_end + "T23:59:59-03:00")
        : null;

      // Fim de teste EFETIVO: se o trial_end ficou nulo (ex.: cadastro por e-mail em que
      // o trigger de proteção reverteu a gravação), cai pra data de criação + 3 dias.
      // Assim ninguém ganha "teste infinito" só por estar sem trial_end no banco.
      const createdAt = (profile as any).created_at ? new Date((profile as any).created_at) : null;
      const effectiveTrialEnd = trialEndDate
        ?? (createdAt ? new Date(createdAt.getTime() + 3 * 24 * 60 * 60 * 1000) : null);

      const daysRemaining = effectiveTrialEnd
        ? Math.ceil((effectiveTrialEnd.getTime() - Date.now()) / (1000 * 60 * 60 * 24))
        : 0;

      // Bloqueio robusto: NÃO depende só do flag plan_status==='expired' (que pode nunca
      // ter sido setado se o trial_end ficou nulo). Considera o acesso REAL — conta demo,
      // plano ativo, ou teste ainda dentro da data. Qualquer outro caso = expirado.
      const isDemoAccess = !!(profile.is_demo && profile.billing_exempt);
      // 25/12/2026: the subscription row decides (planoLiberado). plan_status alone let an
      // expired subscriber with a forgotten manual "active" keep using the app for free.
      const { data: sub, error: subErr } = await supabase
        .from('subscriptions')
        .select('status, grace_until')
        .eq('user_id', userId)
        .maybeSingle();
      if (subErr) avisar.erro("useTrialStatus: assinatura", subErr);
      const hasActivePlan = planoLiberado(profile, sub ?? null);
      const trialStillValid = effectiveTrialEnd ? Date.now() <= effectiveTrialEnd.getTime() : false;
      const isExpired = !isDemoAccess && !hasActivePlan && (profile.plan_status === 'expired' || !trialStillValid);

      setTrialStatus({
        ...toTrialStatusFields(profile),
        daysRemaining: Math.max(0, daysRemaining),
        isExpired,
      });

      // Avisos de "falta 1 dia" removidos (06/10): repetiam a cada tela e diziam "amanhã"
      // no último dia. A jornada do teste mostra o dia certo no selo e na missão.
    } catch (error) {
      console.error('Error checking trial status:', error);
    } finally {
      setLoading(false);
    }
  };

  return { trialStatus, loading, refreshTrialStatus: checkTrialStatus };
}
