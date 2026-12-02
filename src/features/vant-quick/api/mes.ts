import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { vendidoDoDia } from "@/shared/lib/vendido";
import { quickKeys } from "./credencial";

/** What the month goal widget needs, from the same sources as the Home: the profile's month goal and
    working days, and this month's daily_sales ("vendido" = caiu + faltou cair). */
export function useDadosMes(conta: string | null) {
  return useQuery({
    queryKey: [...quickKeys.byUser(conta ?? "-"), "mes"],
    enabled: !!conta,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const hoje = getBrazilDate();
      const inicio = `${hoje.slice(0, 7)}-01`;
      const [perfil, dias] = await Promise.all([
        supabase.from("profiles").select("monthly_goal, working_days").eq("user_id", conta!).maybeSingle(),
        supabase.from("daily_sales").select("date, total_profit, total_debt").eq("user_id", conta!).gte("date", inicio).lte("date", hoje),
      ]);
      if (perfil.error) throw perfil.error;
      if (dias.error) throw dias.error;
      const vendidoPorDia: Record<string, number> = {};
      for (const d of dias.data ?? []) {
        const k = String(d.date).slice(0, 10);
        vendidoPorDia[k] = (vendidoPorDia[k] ?? 0) + vendidoDoDia(d);
      }
      return {
        hoje,
        meta: Number(perfil.data?.monthly_goal) || 0,
        diasTrabalho: (perfil.data?.working_days as string[] | null) ?? null,
        vendidoPorDia,
      };
    },
  });
}
