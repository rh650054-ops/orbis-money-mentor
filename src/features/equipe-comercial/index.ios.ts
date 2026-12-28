/* The sales team's shortcut to a lead's WhatsApp is not part of the iPhone app (28/12/2026): only accounts of
 * the team saw it. It stays on the site. */
export const useEquipeComercialQuery = (_userId: string | undefined) => ({ data: false }) as const;
export const useWhatsappLeadMutation = () => ({ isPending: false, mutate: (_userId: string, _opcoes?: unknown): void => undefined }) as const;
export const linkWhatsappLead = (_numero: string, _nome: string | null): string => "";
