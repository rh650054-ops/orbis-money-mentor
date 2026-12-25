/* "Venda anotada" → "venda aprovada" (TEST, Rick 17/12/2026). Shows nothing on the Foco: it only
 * fires the toasts, the sound and the phone's notification. Mounted only with the test switch on
 * (lib/flag.ts). In the test, each new Pix sale gets a fake Pix after SIMULAR_APOS_MS. */
import { useVendaAprovada } from "../hooks/use-venda-aprovada";

export const SIMULAR_APOS_MS = 8_000;

interface Props { userId: string; sessionSales: readonly unknown[] }

export function AvisosVendaAprovada({ userId, sessionSales }: Props) {
  useVendaAprovada(userId, sessionSales, true, { simularAposMs: SIMULAR_APOS_MS });
  return null;
}
