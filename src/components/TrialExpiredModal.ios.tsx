/* End of the trial or of the plan, on the iPhone: Apple's full-screen plans. New accounts first see what the
 * site shows them (27/12/2026): never sold, one extra free day; sold, what is kept. Who already pays (through Apple
 * or outside the app) uses "Já paguei, verificar acesso" and goes in with the same account. */
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { useToast } from "@/shared/hooks/use-toast";
import { DiaExtra, VendasGuardadas, useResumoDoComeco } from "@/features/comeco";
import { verificarAcessoPago } from "@/shared/lib/verificar-acesso";
import { EVENTO_APPLE_LIBEROU } from "@/shared/lib/cobranca-loja";
import { TelaAssinarPelaApple } from "@/shared/components/assinatura-loja";

export default function TrialExpiredModal({ isOpen }: { isOpen: boolean; onClose?: () => void }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [conferindo, setConferindo] = useState(false);
  const { user } = useAuth();
  const { status: assinatura } = useSubscription(user?.id);
  const exAssinante = ["expired", "canceled", "cancelled", "past_due"].includes(String(assinatura.status));
  const comeco = useResumoDoComeco(user?.id, isOpen && !exAssinante).data ?? null;
  const [verPlanos, setVerPlanos] = useState(false);

  // a purchase recovered in the background (RecuperadorApple) released the access: leave this screen
  useEffect(() => {
    if (!isOpen) return;
    const liberou = () => window.location.reload();
    window.addEventListener(EVENTO_APPLE_LIBEROU, liberou);
    return () => window.removeEventListener(EVENTO_APPLE_LIBEROU, liberou);
  }, [isOpen]);

  const verificar = useCallback(async () => {
    setConferindo(true);
    try {
      // same rule as useSubscription (shared/lib/assinatura)
      if (await verificarAcessoPago()) {
        toast({ title: "✅ Acesso liberado!", description: "Seu plano foi ativado com sucesso." });
        window.location.reload();
      } else {
        toast({ title: "Pagamento não confirmado", description: "Aguarde alguns minutos. Se já pagou, em breve será liberado.", variant: "destructive" });
      }
    } catch {
      toast({ title: "Erro ao verificar", description: "Não foi possível verificar seu acesso. Tente novamente.", variant: "destructive" });
    } finally {
      setConferindo(false);
    }
  }, [toast]);

  const sair = async () => { await supabase.auth.signOut(); navigate("/auth"); };

  if (!isOpen) return null;
  if (user && !verPlanos && comeco && (comeco.pode_dia_extra || comeco.vendido > 0)) {
    return (
      <div role="dialog" aria-modal="true" aria-label="Seu teste acabou" className="fixed inset-0 z-[210] overflow-y-auto bg-black text-[#F4F1EA]">
        <div className="mx-auto w-full max-w-[440px] min-h-full px-6 flex flex-col justify-center" style={{ paddingTop: "calc(env(safe-area-inset-top) + 24px)", paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)" }}>
          {comeco.pode_dia_extra
            ? <DiaExtra userId={user.id} onPlanos={() => setVerPlanos(true)} onLiberado={() => window.location.replace("/")} />
            : <><VendasGuardadas resumo={comeco} /><button type="button" className="orbis-cta w-full" onClick={() => setVerPlanos(true)}>VER OS PLANOS</button></>}
        </div>
      </div>
    );
  }
  return <TelaAssinarPelaApple telaCheia onLiberada={() => void verificar()} aoTerPlano={() => void verificar()} onVerificar={() => void verificar()} verificando={conferindo} onSair={() => void sair()} />;
}
