/* The DEFCON close's cost of the goods sold (30/11/2026). null = account not released (or a server
   without the function): the old Fechamento keeps working exactly as before. Any other failure is
   an ERROR, never "not released": a released account must not fall back to the old overwrite. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { fechamentoCustosSchema, type FechamentoCustos } from "./fechamento-custos-schema";

export const fechamentoCustosKeys = createQueryKeys("fechamento-custos");

type Erro = { message?: string; code?: string } | null;
type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: Erro }>;
const rpc: Rpc = (fn, args) => (supabase.rpc as unknown as Rpc)(fn, args);

/** The function does not exist on this server (migration not applied): same as not released. */
export const semFuncao = (e: Erro) => !!e && (e.code === "PGRST202" || e.code === "42883");

export function useFechamentoCustos(userId: string | undefined, dia: string) {
  return useQuery({
    queryKey: fechamentoCustosKeys.list({ userId, dia }),
    enabled: !!userId && !!dia,
    retry: 2,
    queryFn: async (): Promise<FechamentoCustos | null> => {
      const { data, error } = await rpc("fechamento_custos_do_dia", { p_dia: dia });
      if (semFuncao(error)) return null;
      if (error) throw new Error(error.message || "fechamento_custos_do_dia");
      return data == null ? null : fechamentoCustosSchema.parse(data);
    },
  });
}

export interface SalvarCustos { p_dia: string; p_metodo: string; p_itens: unknown[]; p_todos: boolean; p_valor: number | null }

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
