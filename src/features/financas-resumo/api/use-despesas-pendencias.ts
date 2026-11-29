/* E5 (Rick, 29/11/2026): bank expenses waiting for the seller ("foi trabalho?") and possible
   duplicates of something typed or registered ("é o mesmo gasto?"). null = account not released. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { createQueryKeys, supabase } from "@/shared/api";
import { financasResumoKeys } from "./use-financeiro-mes";
import { pendenciaSchema, type Decisao, type Pendencia } from "./despesas-pendencias-schema";

export { pendenciaSchema, type Pendencia, type Decisao };

// same key as the Relatório feature (relatorioKeys), without importing across features
const relatorioKeys = createQueryKeys("relatorio");

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
const rpc = (fn: string, args?: Record<string, unknown>) => (supabase.rpc as unknown as Rpc)(fn, args); // newer than the generated types

export const pendenciasKey = (de: string, ate: string) => financasResumoKeys.list({ pendencias: true, de, ate });

export function useDespesasPendencias(de: string, ate: string, enabled: boolean) {
  return useQuery({
    queryKey: pendenciasKey(de, ate),
    enabled,
    queryFn: async (): Promise<Pendencia[] | null> => {
      const { data, error } = await rpc("despesas_conciliadas", { p_de: de, p_ate: ate });
      if (error || data == null) return null;
      return z.array(pendenciaSchema).catch([]).parse((data as { pendencias?: unknown }).pendencias ?? []);
    },
  });
}

/** Answer or undo. Every financial number of the Resumo and the Relatório refreshes afterwards. */
export function useDecidirDespesa() {
  const qc = useQueryClient();
  const atualizar = () => Promise.all([qc.invalidateQueries({ queryKey: financasResumoKeys.all }), qc.invalidateQueries({ queryKey: relatorioKeys.all })]);
  const decidir = useMutation({
    mutationFn: async (v: { p: Pendencia; decisao: Decisao }) => {
      const { error } = await rpc("despesa_decidir", { p_banco: v.p.banco_id, p_decisao: v.decisao, p_manual: v.decisao === "mesma" ? v.p.manual?.ref ?? null : null });
      if (error) throw error;
    },
    onSuccess: atualizar,
  });
  const desfazer = useMutation({
    mutationFn: async (v: { p: Pendencia; decisao: Decisao }) => {
      const parte = v.decisao === "trabalho" || v.decisao === "pessoal" ? "natureza" : "par";
      const { error } = await rpc("despesa_desfazer", { p_banco: v.p.banco_id, p_parte: parte });
      if (error) throw error;
    },
    onSuccess: atualizar,
  });
  return { decidir, desfazer };
}
