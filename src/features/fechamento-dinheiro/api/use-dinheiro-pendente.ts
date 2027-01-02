import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { createQueryKeys, supabase } from "@/shared/api";
import { salvarDinheiroDoDia } from "@/components/relatorio/salvar-dinheiro-do-dia";

const DiaSchema = z.object({ dia: z.string(), vendeu: z.coerce.number(), aberto: z.coerce.number() });
export type DiaSemDinheiro = z.infer<typeof DiaSchema>;
export const fechamentoDinheiroKeys = createQueryKeys("fechamento-dinheiro");

/** The latest day (never today) with VANT Quick sales and no cash typed. Null = nothing to ask. */
export function useDinheiroPendente(userId: string) {
  return useQuery({
    queryKey: fechamentoDinheiroKeys.list({ userId }),
    queryFn: async (): Promise<DiaSemDinheiro | null> => {
      const rpc = supabase.rpc as unknown as (n: string) => Promise<{ data: unknown; error: { message: string } | null }>;
      const { data, error } = await rpc.call(supabase, "quick_dinheiro_pendente");
      if (error) return null;   // an answer that did not come is never a question on the screen
      return DiaSchema.nullable().catch(null).parse((data as unknown[] | null)?.[0] ?? null);
    },
    enabled: !!userId,
  });
}

export function useResponderDinheiro(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ dia, valor }: { dia: string; valor: number }) => {
      const r = await salvarDinheiroDoDia(userId, dia, valor);
      if (r.acimaDoVendido > 0) throw new Error("acima_do_vendido");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: fechamentoDinheiroKeys.all }),
  });
}
