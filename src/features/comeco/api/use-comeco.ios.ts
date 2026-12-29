/* iPhone app: WHO lives the new start is decided here, by the date the account was created, and never by the
 * server's switch (App Store 2.5.19), so nothing set on the server turns a screen on. The server still answers
 * with the account's own dates (free days, marked day) and says whether a day can still be marked. */
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/hooks/useAuth";
import type { EstadoComeco } from "../types";
import { comecoKeys, lerEstadoDoComeco } from "./use-comeco";

// everything else as on the site; useComeco below stands for the original
export * from "./use-comeco";

/** The new start went live (27/12/2026, 19h25 in Brasília). */
const INICIO = Date.parse("2026-12-27T22:25:00Z");

export const contaNova = (criadaEm: string | undefined): boolean => !!criadaEm && Date.parse(criadaEm) >= INICIO;
export const contaDoComeco = (criadaEm: string | undefined, estado: EstadoComeco): EstadoComeco =>
  ({ ...estado, novo: !!estado.combinado || contaNova(criadaEm) });

export function useComeco(userId: string | undefined) {
  const { user } = useAuth();
  const criadaEm = user?.id === userId ? user?.created_at : undefined;
  return useQuery({ queryKey: comecoKeys.byUser(userId ?? ""), enabled: !!userId, retry: 1,
    refetchOnWindowFocus: "always", queryFn: lerEstadoDoComeco, select: (e) => (e ? contaDoComeco(criadaEm, e) : e) });
}
