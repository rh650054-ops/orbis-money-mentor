/* VANT Financial Core (Entrega 2, 29/11/2026): the result of any period (day, week, month,
   custom), same logic as the "Meu negócio" card. null = this account is not released yet. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api";
import { financeiroMesSchema, type FinanceiroMes } from "./financeiro-mes-schema";
import { financasResumoKeys } from "./use-financeiro-mes";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

export function useFinanceiroPeriodo(de: string, ate: string, enabled: boolean) {
  return useQuery({
    queryKey: financasResumoKeys.list({ de, ate }),
    enabled: enabled && !!de && !!ate,
    queryFn: async (): Promise<FinanceiroMes | null> => {
      // newer than the generated types
      const { data, error } = await (supabase.rpc as unknown as Rpc)("financeiro_periodo", { p_de: de, p_ate: ate });
      if (error) return null; // older server or any failure: the screen keeps its own numbers
      return data == null ? null : financeiroMesSchema.parse(data);
    },
  });
}
