/* Today's bank movements for the Resumo: the SAME source and the SAME "counts" rule as the month's
   cash flow (financas_home → extrato_base where conta): transfers between the seller's own accounts
   and a card invoice already itemised are left out, so nothing is counted twice. These are bank
   entries and exits, not revenue nor business costs. */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api";
import { getBrazilDate } from "@/shared/lib/date-utils";
import { financasResumoKeys } from "./use-financeiro-mes";

interface Linha { valor: number | string | null; tipo: string | null; conta: boolean | null }
export interface MovimentoHoje { entradas: number; saidas: number; qtd: number }

export function somarMovimento(linhas: Linha[]): MovimentoHoje {
  let entradas = 0; let saidas = 0; let qtd = 0;
  for (const l of linhas) {
    if (!l.conta) continue;
    const v = Math.abs(Number(l.valor) || 0);
    if (l.tipo === "entrada") { entradas += v; qtd++; } else if (l.tipo === "saida") { saidas += v; qtd++; }
  }
  return { entradas: Math.round(entradas * 100) / 100, saidas: Math.round(saidas * 100) / 100, qtd };
}

const amanha = (d: string) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };

export function useMovimentoHoje(ativo: boolean) {
  const hoje = getBrazilDate();
  return useQuery({
    queryKey: financasResumoKeys.list({ q: "movimento-hoje", dia: hoje }),
    enabled: ativo,
    queryFn: async (): Promise<MovimentoHoje> => {
      const { data, error } = await (supabase.rpc as unknown as (f: string, a: object) => PromiseLike<{ data: unknown; error: { message?: string } | null }>)(
        "extrato_base", { p_ini: hoje, p_fim: amanha(hoje) });
      if (error) throw new Error(error.message || "extrato_base");
      return somarMovimento(Array.isArray(data) ? (data as Linha[]) : []);
    },
  });
}
