/* The day's count. A server without the functions yet (PGRST202) answers null: the step does not appear. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { contagemDoDiaSchema, recentesSchema, type ContagemDoDia, type ContagensRecentes, type ItemContado, type Motivo } from "../types";

export const contagemKeys = createQueryKeys("contagem-do-dia");

type Erro = { message?: string; code?: string } | null;
type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: Erro }>;
const rpc: Rpc = (fn, args) => (supabase.rpc as unknown as Rpc)(fn, args);
const semFuncao = (e: Erro) => !!e && (e.code === "PGRST202" || e.code === "42883");

export function useContagemDoDia(userId: string | undefined, dia: string, ativo = true) {
  return useQuery({
    queryKey: contagemKeys.list({ userId, dia }),
    enabled: !!userId && !!dia && ativo,
    queryFn: async (): Promise<ContagemDoDia | null> => {
      const { data, error } = await rpc("mercadoria_contagem_do_dia", { p_dia: dia });
      if (semFuncao(error)) return null;
      if (error) throw new Error(error.message || "mercadoria_contagem_do_dia");
      return data == null ? null : contagemDoDiaSchema.parse(data);
    },
  });
}

export function useContagensRecentes(userId: string | undefined) {
  return useQuery({
    queryKey: contagemKeys.list({ userId, q: "recentes" }),
    enabled: !!userId,
    queryFn: async (): Promise<ContagensRecentes | null> => {
      const { data, error } = await rpc("mercadoria_contagens_recentes");
      if (semFuncao(error)) return null;
      if (error) throw new Error(error.message || "mercadoria_contagens_recentes");
      return data == null ? null : recentesSchema.parse(data);
    },
  });
}

export function useSalvarContagem() {
  const qc = useQueryClient();
  return useMutation({
    networkMode: "always", // no signal: answer now (the draft stays on the phone), never a button that spins
    mutationFn: async (v: { dia: string; itens: ItemContado[]; motivo: Motivo | null }) => {
      const { data, error } = await rpc("mercadoria_contagem_salvar", { p_dia: v.dia, p_itens: v.itens, p_motivo: v.motivo });
      if (error) throw new Error(error.message || "mercadoria_contagem_salvar");
      return contagemDoDiaSchema.parse(data);
    },
    onSuccess: () => {
      // stock, the cost of the day and everything that shows them
      for (const k of ["contagem-do-dia", "fechamento-custos", "produtos", "financas-resumo"]) void qc.invalidateQueries({ queryKey: [k] });
    },
  });
}
