import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { faturamentoDoPlano, mapaDeFolga } from "@/features/objetivo-lucro";
import { supabase } from "@/shared/api";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { vendidoDoDia } from "@/shared/lib/vendido";
import { quickKeys } from "./credencial";

/** The active profit mission, as far as the widget needs it (objetivo_lucro_atual). */
const MissaoSchema = z.object({
  status: z.string(),
  alvo: z.coerce.number(),
  custo_unid: z.coerce.number(),
  lucro_unid: z.coerce.number(),
  plano: z.array(z.object({ d: z.string(), t: z.boolean(), u: z.coerce.number() })).catch([]),
}).nullable().catch(null);
type Rpc = (n: string, a?: Record<string, unknown>) => Promise<{ data: unknown; error: { message: string } | null }>;
const rpc: Rpc = (n, a) => (supabase.rpc as unknown as Rpc).call(supabase, n, a);

/** What the month goal widget needs, from the same sources as the Home: the profile's month goal and
    working days, and this month's daily_sales ("vendido" = caiu + faltou cair). With an active profit
    mission ("lucro no bolso"), the revenue it asks for and its work days, like the month card (02/12).
    Read in THIS per-account query, so an account switch never shows another account's mission. */
export function useDadosMes(conta: string | null) {
  return useQuery({
    queryKey: [...quickKeys.byUser(conta ?? "-"), "mes"],
    enabled: !!conta,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    queryFn: async () => {
      const hoje = getBrazilDate();
      const inicio = `${hoje.slice(0, 7)}-01`;
      const [perfil, dias, desafio] = await Promise.all([
        supabase.from("profiles").select("monthly_goal, working_days").eq("user_id", conta!).maybeSingle(),
        supabase.from("daily_sales").select("date, total_profit, total_debt").eq("user_id", conta!).gte("date", inicio).lte("date", hoje),
        rpc("objetivo_lucro_atual"),
      ]);
      if (perfil.error) throw perfil.error;
      if (dias.error) throw dias.error;
      const vendidoPorDia: Record<string, number> = {};
      for (const d of dias.data ?? []) {
        const k = String(d.date).slice(0, 10);
        vendidoPorDia[k] = (vendidoPorDia[k] ?? 0) + vendidoDoDia(d);
      }
      // a mission that cannot be read never breaks the widget: it falls back to the profile goal
      const m = desafio.error ? null : MissaoSchema.parse(desafio.data ?? null);
      const missao = m && m.status === "ativo" && m.plano.length > 0
        ? { faturamento: faturamentoDoPlano(m.plano, m.custo_unid, m.lucro_unid), alvo: m.alvo, folgas: mapaDeFolga(m.plano) }
        : null;
      return {
        hoje, missao,
        meta: Number(perfil.data?.monthly_goal) || 0,
        diasTrabalho: (perfil.data?.working_days as string[] | null) ?? null,
        vendidoPorDia,
      };
    },
  });
}
