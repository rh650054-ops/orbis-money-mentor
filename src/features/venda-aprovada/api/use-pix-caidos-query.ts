/* Today's Pix credits that the bank reader (pluggy-hora) has already brought in. Read-only, the
 * vendor's own rows (RLS). Same filters the money screens use for the obvious cases: Pix only,
 * money in, not a transfer between his own accounts. TEST: before production this should move to a
 * server function that also keeps only his work accounts (as banco_entradas_detalhe does). */
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { createQueryKeys, supabase } from "@/shared/api";
import type { PixCaiu } from "../lib/parear";

export const vendaAprovadaKeys = createQueryKeys("venda-aprovada");

const linha = z.object({
  transaction_id: z.string(), amount: z.coerce.number(),
  transacted_at: z.string().nullable(), created_at: z.string(),
});

const ontemBR = () => {
  const d = new Date(Date.now() - 86_400_000);
  return d.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
};

export async function carregarPixCaidos(userId: string): Promise<PixCaiu[]> {
  const { data, error } = await supabase.from("auto_detected_sales")
    .select("transaction_id, amount, transacted_at, created_at")
    .eq("user_id", userId).eq("is_pix", true).gt("amount", 0)
    .not("own_transfer", "is", true).gte("transaction_date", ontemBR())
    .order("created_at", { ascending: true }).limit(500);
  if (error) throw error;
  return z.array(linha).parse(data ?? []).map((l) => ({ id: l.transaction_id, valor: l.amount, em: l.transacted_at ?? l.created_at }));
}

export function usePixCaidosQuery(userId: string | undefined, ativo: boolean) {
  return useQuery({
    queryKey: [...vendaAprovadaKeys.byUser(userId ?? ""), "pix-caidos"] as const,
    enabled: !!userId && ativo,
    queryFn: () => carregarPixCaidos(userId ?? ""),
    // the bank itself is read every ~40 min during the Foco; 1 min here only shortens the wait after it
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
  });
}
