/* The day's expenses the seller already wrote down (personal_expenses of that day), for the close's
   profit. Read only: they are written where they always were. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api";
import { fechamentoCustosKeys } from "./use-fechamento-custos";

export function useDespesasDoDia(userId: string | undefined, dia: string) {
  return useQuery({
    queryKey: fechamentoCustosKeys.list({ q: "despesas", userId, dia }),
    enabled: !!userId && !!dia,
    queryFn: async (): Promise<{ total: number; n: number }> => {
      const { data, error } = await supabase.from("personal_expenses").select("amount").eq("user_id", userId!).eq("date", dia);
      if (error) throw new Error(error.message);
      const linhas = (data ?? []) as { amount: number | string | null }[];
      return { total: Math.round(linhas.reduce((t, l) => t + (Number(l.amount) || 0), 0) * 100) / 100, n: linhas.length };
    },
  });
}
