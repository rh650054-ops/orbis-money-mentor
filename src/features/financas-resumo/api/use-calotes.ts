/* E7 (Rick, 29/11/2026): what is still to receive, day by day, and the two answers: "Recebi"
   (cash on today's date, never a new sale) and "Não vai pagar" (a loss, once). Both undoable.
   null = account not released. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { createQueryKeys, supabase } from "@/shared/api";
import { financasResumoKeys } from "./use-financeiro-mes";
import { caloteDiaSchema, type Baixa, type CaloteDia } from "./calotes-schema";

export { caloteDiaSchema, type Baixa, type CaloteDia };

const relatorioKeys = createQueryKeys("relatorio"); // same key as the Relatório feature
type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase.rpc as unknown as Rpc)(fn, args); // newer than the generated types

export function useCalotesPendentes(de: string, enabled: boolean) {
  return useQuery({
    queryKey: financasResumoKeys.list({ calotes: true, de }),
    enabled,
    queryFn: async (): Promise<CaloteDia[] | null> => {
      const { data, error } = await rpc("calotes_pendentes", { p_de: de });
      if (error || data == null) return null;
      return z.array(caloteDiaSchema).catch([]).parse(data);
    },
  });
}

export function useBaixarCalote() {
  const qc = useQueryClient();
  const atualizar = () => Promise.all([qc.invalidateQueries({ queryKey: financasResumoKeys.all }), qc.invalidateQueries({ queryKey: relatorioKeys.all })]);
  const baixar = useMutation({
    mutationFn: async (v: { d: CaloteDia; tipo: Baixa; valor: number }): Promise<string> => {
      const { data, error } = await rpc("calote_baixar", { p_dia: v.d.dia, p_tipo: v.tipo, p_valor: v.valor });
      if (error) throw error;
      return String(data);
    },
    onSuccess: atualizar,
  });
  const desfazer = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await rpc("calote_desfazer", { p_id: id });
      if (error) throw error;
    },
    onSuccess: atualizar,
  });
  return { baixar, desfazer };
}
