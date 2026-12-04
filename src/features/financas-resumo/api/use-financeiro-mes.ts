/* VANT Financial Core (Entrega 1, 29/11/2026): the month's result from the server.
   null = this account is not released yet (the page keeps the old card). */
import { useQuery } from "@tanstack/react-query";
import { financeiroMesSchema, type FinanceiroMes } from "./financeiro-mes-schema";
import { createQueryKeys, supabase } from "@/shared/api";

export const financasResumoKeys = createQueryKeys("financas-resumo");

export { financeiroMesSchema, type FinanceiroMes } from "./financeiro-mes-schema";


type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

export function useFinanceiroMes(userId: string | undefined) {
  return useQuery({
    queryKey: financasResumoKeys.byUser(userId ?? ""),
    enabled: !!userId,
    queryFn: async (): Promise<FinanceiroMes | null> => {
      // newer than the generated types
      const { data, error } = await (supabase.rpc as unknown as Rpc)("financeiro_mes");
      if (error) throw error;
      return data == null ? null : financeiroMesSchema.parse(data);
    },
  });
}
