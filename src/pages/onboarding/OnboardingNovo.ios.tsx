/* iPhone app: one start only (features/comeco), for every account that has not finished it. The screens of
 * the previous start, which the site keeps for whoever the server leaves out of the new one, are not compiled in. */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { avisar } from "@/shared/lib/avisar";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { marcarPlanoRevelado } from "@/shared/onboarding/plano";
import { ComecoNovo, marcarComecoTerminado, useComeco, useOndeParou } from "@/features/comeco";

const ESPERA = 3000;

export default function OnboardingNovo() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { data, isPending } = useComeco(user?.id);
  const { data: parou, isPending: esperandoParou } = useOndeParou(user?.id);
  const [cansou, setCansou] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setCansou(true), ESPERA); return () => window.clearTimeout(t); }, []);

  const gravar = async (campos: { onboarding_step: number; onboarding_completed?: boolean }) => {
    if (!user?.id) return;
    try {
      const { error } = await supabase.from("profiles").update(campos).eq("user_id", user.id);
      if (error) throw error;
    } catch (e) { avisar.erro("OnboardingNovo: gravar passo", e); }
  };
  const concluir = async (rota: string) => {
    if (user?.id) marcarComecoTerminado(user.id);
    await gravar({ onboarding_completed: true, onboarding_step: 6 });
    navigate(rota, { replace: true });
  };

  // without an answer from the server the start goes on; only the question of the day is left for Início
  const comecou = useRef(false);
  if ((!isPending && !esperandoParou) || cansou) comecou.current = true;
  // whoever goes on from a later step keeps it
  const doInicio = comecou.current && !data?.combinado && (parou?.passo ?? "produto") === "produto";
  useEffect(() => { if (doInicio) void gravar({ onboarding_step: 1 }); }, [user?.id, doInicio]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!user?.id || !comecou.current) return <div className="fixed inset-0 z-50 bg-black" aria-busy="true" />;
  const estado = data ?? { pode_marcar: false, novo: true, hoje: getBrazilDate(), combinado: null };
  return (
    <>
      <ComecoNovo userId={user.id} estado={estado} parou={parou} fixar={null} onPasso={(n) => void gravar({ onboarding_step: n })}
        onTreino={(depois) => { marcarPlanoRevelado(user.id); void concluir(`/defcon?treino=1&primeiro=1&depois=${depois}`); }} />
      <div className="fixed inset-x-0 top-0 z-[60] h-0">
        <button type="button" onClick={() => void concluir("/defcon?treino=1&primeiro=1")} className="absolute top-14 right-6 z-10 text-[12.5px] font-semibold" style={{ color: "#5C574D" }}>Pular</button>
      </div>
    </>
  );
}
