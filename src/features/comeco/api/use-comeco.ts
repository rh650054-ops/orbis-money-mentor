/* Reads and writes of the marked day. The tables are closed to the app: only the comeco_* functions. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { estadoComecoSchema, type EstadoComeco } from "../types";

export const comecoKeys = createQueryKeys("comeco");
type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc(fn, args);

/** null = the server does not have the new start yet: the app stays exactly as it is today. */
export async function lerEstadoDoComeco(): Promise<EstadoComeco | null> {
  const { data, error } = await rpc("comeco_estado");
  if (error) { if (error.code === "PGRST202") return null; throw error; }
  return data == null ? null : estadoComecoSchema.parse(data);
}

export function useComeco(userId: string | undefined) {
  return useQuery({ queryKey: comecoKeys.byUser(userId ?? ""), enabled: !!userId, retry: 1,
    // the app stays in memory overnight: on the marked morning "amanhã" has to become "hoje"
    refetchOnWindowFocus: "always", queryFn: lerEstadoDoComeco });
}

export function useMarcarDia(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ dia, hora }: { dia: string; hora: number }) => {
      const { data, error } = await rpc("comeco_marcar", { p_dia: dia, p_hora: hora });
      if (error) throw error;
      return estadoComecoSchema.parse(data);
    },
    onSuccess: (estado) => qc.setQueryData(comecoKeys.byUser(userId ?? ""), estado),
    // midnight may have passed with the screen open: the list of days is read again
    onError: () => qc.invalidateQueries({ queryKey: comecoKeys.byUser(userId ?? "") }),
  });
}

export function useGuardarAviso(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (endpoint: string) => { const { error } = await rpc("comeco_guardar_aviso", { p_endpoint: endpoint }); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: comecoKeys.byUser(userId ?? "") }),
  });
}
