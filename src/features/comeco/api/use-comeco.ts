/* Reads and writes of the new start. The tables are closed to the app: only the comeco_* functions. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { ALVO_IOS } from "@/shared/lib/alvo";
import { estadoComecoSchema, resumoComecoSchema, type EstadoComeco, type ResumoComeco } from "../types";

export const comecoKeys = createQueryKeys("comeco");
type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
const rpc: Rpc = (fn, args) => (supabase as unknown as { rpc: Rpc }).rpc(fn, args);
const chaveResumo = (userId: string | undefined) => comecoKeys.list({ q: "resumo", userId });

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

/** Numbers of the days with VANT. null for every account that is not on the new start. */
export function useResumoDoComeco(userId: string | undefined, ativo = true) {
  return useQuery({ queryKey: chaveResumo(userId), enabled: !!userId && ativo, retry: 1, staleTime: 0,
    queryFn: async (): Promise<ResumoComeco | null> => {
      const { data, error } = await rpc("comeco_resumo");
      if (error) { if (error.code === "PGRST202") return null; throw error; }
      return data == null ? null : resumoComecoSchema.parse(data);
    } });
}

/** Every way of answering "quando você vai vender?" goes through one of these three functions. */
export type RespostaQuando = { tipo: "dia"; dia: string; hora: number } | { tipo: "agora"; hora: number } | { tipo: "perguntar"; quando: "amanha" | "fim_de_semana"; hora: number };

export function useResponderQuando(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (r: RespostaQuando) => {
      const { data, error } = r.tipo === "dia" ? await rpc("comeco_marcar", { p_dia: r.dia, p_hora: r.hora })
        : r.tipo === "agora" ? await rpc("comeco_agora", { p_hora: r.hora })
        : ALVO_IOS ? { data: null, error: { message: "so_no_site" } } // asking later is a browser notice
        : await rpc("comeco_perguntar", { p_quando: r.quando, p_hora: r.hora });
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

/** One extra day, once per account, only for whoever never sold (the server decides). */
export function useDiaExtra() {
  return useMutation({ mutationFn: async (hora: number) => { const { error } = await rpc("comeco_dia_extra", { p_hora: hora }); if (error) throw error; } });
}
