import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/shared/api";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { carregarPixDoBanco } from "@/components/conectar/banco-pix";
import { salvarDinheiroDoDia, salvarFormasDoDia } from "@/components/relatorio/salvar-dinheiro-do-dia";
import type { Formas } from "../lib/conta";
import { leuODia } from "../lib/banco-leu";
import { lerConexoes } from "./banco-do-dia";
import { fechamentoDinheiroKeys } from "./chaves";

const DiaSchema = z.object({ dia: z.string(), vendeu: z.coerce.number(), aberto: z.coerce.number() });
/** marcado = null: the bank read that day, so only the cash is asked. Otherwise, what was marked in the app. */
export type DiaSemDinheiro = z.infer<typeof DiaSchema> & { marcado: Formas | null };

async function oQueFaltaNoDia(userId: string, dia: string, aberto: number): Promise<Formas | null> {
  const banco = await carregarPixDoBanco(dia);
  if (banco.temBanco) {
    const c = await lerConexoes(userId);
    if (c == null || leuODia(c, dia, getBrazilDate())) return null;
  }
  const { data } = await supabase.from("daily_sales").select("cash_sales, card_sales, pix_sales").eq("user_id", userId).eq("date", dia).maybeSingle();
  return { dinheiro: Number(data?.cash_sales) || 0, cartao: Number(data?.card_sales) || 0, pix: Math.max(0, Math.round(((Number(data?.pix_sales) || 0) - aberto) * 100) / 100) };
}

/** The latest day (never today) with VANT Quick sales and no cash typed. Null = nothing to ask. */
export function useDinheiroPendente(userId: string) {
  return useQuery({
    queryKey: fechamentoDinheiroKeys.list({ userId }),
    queryFn: async (): Promise<DiaSemDinheiro | null> => {
      const rpc = supabase.rpc as unknown as (n: string) => Promise<{ data: unknown; error: { message: string } | null }>;
      const { data, error } = await rpc.call(supabase, "quick_dinheiro_pendente");
      if (error) return null;   // an answer that did not come is never a question on the screen
      const d = DiaSchema.nullable().catch(null).parse((data as unknown[] | null)?.[0] ?? null);
      return d && { ...d, marcado: await oQueFaltaNoDia(userId, d.dia, d.aberto) };
    },
    enabled: !!userId,
  });
}

export function useResponderDinheiro(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ dia, valor }: { dia: string; valor: number | Formas }) => {
      const r = await (typeof valor === "number" ? salvarDinheiroDoDia(userId, dia, valor) : salvarFormasDoDia(userId, dia, valor));
      if (r.acimaDoVendido > 0) throw new Error("acima_do_vendido");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: fechamentoDinheiroKeys.all }),
  });
}
