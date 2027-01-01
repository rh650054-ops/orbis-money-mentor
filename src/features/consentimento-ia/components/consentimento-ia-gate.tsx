/* AI permission (23/11/2026, all platforms). Normally asked on the Terms acceptance screen
   (AceiteTermosModal, separate unchecked box). This sheet covers the rest:
   - Terms already current but AI never answered (e.g. accepted at sign-up) → asks once;
   - EVENTO_IA_DESLIGADA: a user-started AI feature was blocked → explain and offer to turn it on.
     A vendor who allowed an older text that still counts is only asked here, when using a feature
     that entered the text later (never out of the blue). */
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "@/shared/hooks/use-toast";
import { EVENTO_IA_DESLIGADA } from "@/shared/lib/consentimento-ia";
import { useConsentimentoIa, useResponderConsentimentoIa } from "../api/use-consentimento-ia";
import { useTermosEmDia } from "../api/use-termos-em-dia";
import { PedidoIa } from "./pedido-ia";

/* Never on top of these: the onboarding (it has its own inputs and the sheet stole their focus,
   so the iPhone keyboard jumped open and shut), the login and the documents being read. */
const FORA = ["/onboarding-novo", "/auth", "/force-password-change", "/termos", "/privacidade"];

export function ConsentimentoIaGate() {
  const { user } = useAuth();
  const consentimento = useConsentimentoIa(user?.id);
  const responder = useResponderConsentimentoIa(user?.id);
  const termos = useTermosEmDia(user?.id);
  const { pathname } = useLocation();
  const [desligadaAberta, setDesligadaAberta] = useState(false);
  const [depois, setDepois] = useState(false); // closed without an answer: nothing is sent, asked again next time the app opens

  useEffect(() => {
    const abrir = () => setDesligadaAberta(true);
    window.addEventListener(EVENTO_IA_DESLIGADA, abrir);
    return () => window.removeEventListener(EVENTO_IA_DESLIGADA, abrir);
  }, []);

  // Terms not current → AceiteTermosModal asks both on one screen; never two screens in a row.
  const naoRespondeu = !!user && consentimento.isSuccess && consentimento.data === null && termos.data === true && !FORA.includes(pathname);
  const aberta = (naoRespondeu && !depois) || desligadaAberta;
  // already allowed, but on an older text: the blocked feature is one the current text added
  const funcaoNova = desligadaAberta && consentimento.data === true && !consentimento.textoAtual;
  // iPhone: a text field still focused underneath kept the keyboard up behind the sheet
  useEffect(() => { if (aberta) (document.activeElement as HTMLElement | null)?.blur?.(); }, [aberta]);

  if (!user) return null;

  const escolher = (permitido: boolean) =>
    responder.mutate(permitido, {
      onSuccess: () => {
        setDesligadaAberta(false);
        toast({ title: permitido ? "IA ativada" : "IA desligada", description: permitido ? undefined : "Dá pra ativar em Minha Conta quando quiser." });
      },
      onError: () => toast({ title: "Não deu pra salvar", description: "Tenta de novo.", variant: "destructive" }),
    });

  const fechar = () => { setDesligadaAberta(false); setDepois(true); };
  const fala = naoRespondeu
    ? { titulo: "Posso usar IA", ouro: "pra te ajudar?", sub: "Ela lê seus números e te dá dicas, relatórios e respostas. Só com a sua autorização." }
    : funcaoNova
      ? { titulo: "Essa função é", ouro: "nova na IA", sub: "Ela entrou na lista depois da sua autorização. Pra usar, autorize de novo." }
      : { titulo: "A IA está", ouro: "desligada", sub: "Essa função usa IA. Pra usar, autorize abaixo." };
  return <PedidoIa aberta={aberta} {...fala} salvando={responder.isPending} onFechar={fechar} onEscolher={escolher} />;
}
