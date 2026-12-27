import { useQuery } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { corridaSchema, type Corrida } from "../types";

export const corridaKeys = createQueryKeys("corrida-ranking");
type Rpc = (fn: string) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;

/** null = nothing to show (switched off, no sale this month, or outside the ranking). `vez` changes at each closing. */
export function useCorridaRanking(userId: string | undefined, vez: number, ativo = true) {
  return useQuery({
    queryKey: corridaKeys.list({ userId, vez }), enabled: !!userId && ativo, retry: 1, staleTime: Infinity,
    queryFn: async (): Promise<Corrida | null> => {
      const { data, error } = await (supabase as unknown as { rpc: Rpc }).rpc("ranking_corrida");
      if (error) { if (error.code === "PGRST202") return null; throw error; }
      return data == null ? null : corridaSchema.parse(data);
    },
  });
}
