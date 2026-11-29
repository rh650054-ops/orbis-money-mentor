/* Custo pelas notas (29/11/2026): the bank outflow of a receipt is chosen by the vendor
   (custo_notas_confirmar), never matched by value alone. */
import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/shared/api";

export { notasAConferir, type CandidatoBanco, type NotaAConferir } from "./notas-conferir";

type Rpc = (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: Error | null }>;

export function useConfirmarNotaBanco() {
  return useMutation({
    mutationFn: async (txId: string): Promise<boolean> => {
      // newer than the generated types
      const { data, error } = await (supabase.rpc as unknown as Rpc)("custo_notas_confirmar", { p_tx: txId });
      if (error) throw error;
      return data === true;
    },
  });
}
