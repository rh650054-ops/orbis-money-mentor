/* The DEFCON close's cost of the goods sold (30/11/2026). null = account not released: the old
   Fechamento keeps working exactly as before. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { fechamentoCustosSchema, type FechamentoCustos } from "./fechamento-custos-schema";

export const fechamentoCustosKeys = createQueryKeys("fechamento-custos");

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
const rpc: Rpc = (fn, args) => (supabase.rpc as unknown as Rpc)(fn, args);

export function useFechamentoCustos(userId: string | undefined, dia: string) {
  return useQuery({
    queryKey: fechamentoCustosKeys.list({ userId, dia }),
    enabled: !!userId && !!dia,
    queryFn: async (): Promise<FechamentoCustos | null> => {
      const { data, error } = await rpc("fechamento_custos_do_dia", { p_dia: dia });
      if (error || data == null) return null; // older server or not released: the old close
      return fechamentoCustosSchema.parse(data);
    },
  });
}

export interface SalvarCustos { p_dia: string; p_itens: unknown[]; p_custo_manual: number | null; p_gasto_mercadoria: number | null }

export function useSalvarFechamentoCustos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (args: SalvarCustos) => {
      const { data, error } = await rpc("fechamento_custos_salvar", { ...args });
      if (error) throw new Error(error.message || "fechamento_custos_salvar");
      return data == null ? null : fechamentoCustosSchema.parse(data);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: fechamentoCustosKeys.all });
      void qc.invalidateQueries({ queryKey: ["financas-resumo"] });
    },
  });
}
