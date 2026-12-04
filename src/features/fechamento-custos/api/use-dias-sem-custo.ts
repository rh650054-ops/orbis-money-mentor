/* Days of the last 31 that were sold without a known cost (04/12/2026): the end screen never showed
   the cost step to the released accounts, and a Foco closed automatically never shows it. Read on
   demand only (when the seller opens "Completar custos"), through the same fechamento_custos_do_dia. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api";
import { getBrazilDateDaysAgo } from "@/shared/lib/date-utils";
import { fechamentoCustosSchema, type FechamentoCustos } from "./fechamento-custos-schema";
import { fechamentoCustosKeys, semFuncao } from "./use-fechamento-custos";

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
const rpc: Rpc = (fn, args) => (supabase.rpc as unknown as Rpc)(fn, args);

export function useDiasSemCusto(userId: string | undefined, ativo: boolean) {
  return useQuery({
    queryKey: fechamentoCustosKeys.list({ q: "dias-sem-custo", userId }),
    enabled: !!userId && ativo,
    queryFn: async (): Promise<FechamentoCustos[]> => {
      const { data, error } = await supabase.from("daily_sales").select("date, total_profit, total_debt")
        .eq("user_id", userId!).gte("date", getBrazilDateDaysAgo(31)).order("date", { ascending: false });
      if (error) throw new Error(error.message);
      const dias = ((data ?? []) as { date: string; total_profit: number | null; total_debt: number | null }[])
        .filter((d) => (Number(d.total_profit) || 0) + (Number(d.total_debt) || 0) > 0).map((d) => d.date);
      const estados = await Promise.all(dias.map(async (dia) => {
        const r = await rpc("fechamento_custos_do_dia", { p_dia: dia });
        if (semFuncao(r.error) || r.data == null) return null;
        if (r.error) throw new Error(r.error.message || "fechamento_custos_do_dia");
        return fechamentoCustosSchema.parse(r.data);
      }));
      return estados.filter((e): e is FechamentoCustos => !!e && e.precisa_perguntar && !e.coberto);
    },
  });
}
