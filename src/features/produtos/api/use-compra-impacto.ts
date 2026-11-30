/* 30/11/2026: what a Mercado purchase did to the planned cost and margin of each product
   (compra_impacto). null/[] = not released or nothing changed: the screen shows nothing. */
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/shared/api";
import { produtosKeys } from "./use-produtos-query";

const n = z.coerce.number();
const nn = z.coerce.number().nullable().optional().transform((v) => v ?? null);
const impactoSchema = z.array(z.object({
  item: z.string(),
  unidade: z.string(),
  pacote: n,
  preco_anterior: nn,
  preco_novo: nn,
  variacao: nn,
  produtos: z.array(z.object({ nome: z.string(), custo_antes: nn, custo_depois: nn, preco_venda: nn, margem_antes: nn, margem_depois: nn })),
}));
export type ImpactoCompra = z.infer<typeof impactoSchema>;

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

export function useCompraImpacto(desde: string | null) {
  return useQuery({
    queryKey: [...produtosKeys.all, "compra-impacto", desde] as const,
    enabled: !!desde,
    queryFn: async (): Promise<ImpactoCompra> => {
      const { data, error } = await (supabase.rpc as unknown as Rpc)("compra_impacto", { p_desde: desde });
      if (error || data == null) return [];
      return impactoSchema.parse(data);
    },
  });
}
