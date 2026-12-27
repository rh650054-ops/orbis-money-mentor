/* What the new start writes in the tables the app already uses: the first product and the day's costs. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/shared/api";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { comecoKeys } from "./use-comeco";

export interface PrimeiroProduto { nome: string; emoji: string; preco: number }

/** Name and price only. Cost and stock stay open: they are asked later, where they already are. */
export function useCriarPrimeiroProduto(userId: string | undefined) {
  return useMutation({
    mutationFn: async (p: PrimeiroProduto) => {
      if (!userId) throw new Error("sem_login");
      // going back and forward in the start does not create the product twice
      const { data: tem, error: e1 } = await supabase.from("products").select("id").eq("user_id", userId).eq("is_active", true).limit(1);
      if (e1) throw e1;
      const linha = { name: p.nome, emoji: p.emoji, sale_price: p.preco };
      const { error } = tem?.[0]
        ? await supabase.from("products").update(linha).eq("id", tem[0].id)
        : await supabase.from("products").insert({ ...linha, user_id: userId, cost: 0, controla_estoque: false, stock_quantity: 0 });
      if (error) throw error;
    },
  });
}

export interface CustoDigitado { nome: string; categoria: string; icone: string; valor: number }

/** Same rows the "Custo" button of the Foco writes (personal_expenses of the day). */
export function useGravarCustos(userId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (custos: CustoDigitado[]) => {
      const linhas = custos.filter((c) => c.valor > 0);
      if (!userId || linhas.length === 0) return;
      const { error } = await supabase.from("personal_expenses").insert(linhas.map((c) => ({
        user_id: userId, name: c.nome, category: c.categoria, icon: c.icone, amount: c.valor, type: "variable", date: getBrazilDate(),
      })));
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: comecoKeys.all }),
  });
}
