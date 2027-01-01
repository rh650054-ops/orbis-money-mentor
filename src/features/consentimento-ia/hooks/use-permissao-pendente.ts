/* One question at a time (01/01/2027): the daily mission (and the first planning) opened ON TOP of
   the AI permission. While the Terms or the AI permission wait for an answer (or are still being
   read), no other window opens by itself. Closing the AI sheet on the X also frees the others. */
import { useSyncExternalStore } from "react";
import { useLocation } from "react-router-dom";
import { useConsentimentoLido } from "../api/use-consentimento-ia";
import { useTermosEmDia } from "../api/use-termos-em-dia";

/* The AI sheet never shows here: the onboarding (it has its own inputs and the sheet stole their
   focus, so the iPhone keyboard jumped open and shut), the login and the documents being read. */
export const SEM_PEDIDO_IA = ["/onboarding-novo", "/auth", "/force-password-change", "/termos", "/privacidade"];

// closed on the X without an answer: nothing is sent, and it is asked again the next time the app opens
let adiadoPor: string | null = null;
const ouvintes = new Set<() => void>();
export function adiarPedidoIa(userId: string | null): void { adiadoPor = userId; ouvintes.forEach((f) => f()); }
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const usePedidoIaAdiado = (userId: string | undefined): boolean =>
  useSyncExternalStore(assinar, () => adiadoPor) === userId && !!userId;

export function usePermissaoPendente(userId: string | undefined): boolean {
  const { pathname } = useLocation();
  const termos = useTermosEmDia(userId);
  const ia = useConsentimentoLido(userId);
  const adiado = usePedidoIaAdiado(userId);
  if (!userId || SEM_PEDIDO_IA.includes(pathname)) return false;
  // isLoading = first read under way. Without network or after a failed read nothing is asked, so nothing waits.
  if (termos.isLoading || ia.isLoading) return true;
  if (termos.data === false) return true;
  return termos.data === true && ia.data?.resposta === null && !adiado;
}
