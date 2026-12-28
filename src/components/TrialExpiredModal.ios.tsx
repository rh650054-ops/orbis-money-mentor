/* End of the trial or of the plan, on the iPhone: Apple's full-screen plans. Who already pays (through Apple
 * or outside the app) uses "Já paguei, verificar acesso" and goes in with the same account. */
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/shared/hooks/use-toast";
import { verificarAcessoPago } from "@/shared/lib/verificar-acesso";
import { EVENTO_APPLE_LIBEROU } from "@/shared/lib/cobranca-loja";
import { TelaAssinarPelaApple } from "@/shared/components/assinatura-loja";

export default function TrialExpiredModal({ isOpen }: { isOpen: boolean; onClose?: () => void }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [conferindo, setConferindo] = useState(false);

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
  return <TelaAssinarPelaApple telaCheia onLiberada={() => void verificar()} aoTerPlano={() => void verificar()} onVerificar={() => void verificar()} verificando={conferindo} onSair={() => void sair()} />;
}
