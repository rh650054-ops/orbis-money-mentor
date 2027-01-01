/* Reads and writes of "VANT calls you back". The table is closed to the app: only the volta_* functions. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { garantirPlanoDoDia } from "@/shared/lib/plano-do-dia";
import { voltaSchema, type Volta } from "../types";

export const voltaKeys = createQueryKeys("volta");
type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc(fn, args);

/** null also when the server does not have it yet: the app stays exactly as it is today. */
export async function lerVolta(): Promise<Volta | null> {
  const { data, error } = await rpc("volta_estado");
  if (error) { if (error.code === "PGRST202") return null; throw error; }
  return data == null ? null : voltaSchema.parse(data);
}

export function useVolta(userId: string | undefined) {
  return useQuery({ queryKey: voltaKeys.byUser(userId ?? ""), enabled: !!userId, retry: 1,
    // the app stays in memory overnight: the count changes with the day
    refetchOnWindowFocus: "always", queryFn: lerVolta });
}

/** Today's goal, the same one Início and the DEFCON show. 0 = not known yet. */
export function useMetaDeHoje(userId: string | undefined) {
  const hoje = getBrazilDate();
  const q = useQuery({ queryKey: voltaKeys.list({ q: "meta", userId, hoje }), enabled: !!userId, retry: 1,
    queryFn: async () => Number((await garantirPlanoDoDia(userId ?? "", hoje))?.daily_goal) || 0 });
  return q.data ?? 0;
}

export type RespostaVolta = { tipo: "dia"; dia: string; hora: number } | { tipo: "parada" } | { tipo: "limpar" };

export function useResponderVolta(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (r: RespostaVolta) => {
      const { data, error } = await rpc("volta_responder", { p_resposta: r.tipo, p_dia: r.tipo === "dia" ? r.dia : null, p_hora: r.tipo === "dia" ? r.hora : null });
      if (error) throw error;
      return voltaSchema.nullable().parse(data);
    },
    onSuccess: (v) => qc.setQueryData(voltaKeys.byUser(userId ?? ""), v),
    onError: () => qc.invalidateQueries({ queryKey: voltaKeys.byUser(userId ?? "") }),
  });
}

export function useLigarVolta(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ ligado, endpoint }: { ligado: boolean; endpoint?: string }) => {
      const { error } = await rpc("volta_ligar", { p_ligado: ligado, p_endpoint: endpoint ?? null });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: voltaKeys.byUser(userId ?? "") }),
  });
}
