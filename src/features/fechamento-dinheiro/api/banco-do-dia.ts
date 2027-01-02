/* The reading of the day from the seller's connections (RLS: only his own). */
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/shared/api";
import { fechamentoDinheiroKeys } from "./chaves";
import { leuODia, type Conexao } from "../lib/banco-leu";

export async function lerConexoes(userId: string): Promise<Conexao[] | null> {
  const { data, error } = await supabase.from("bank_connections" as never).select("status, papel, leitura_ok_em, pausado_em").eq("user_id", userId);
  return error ? null : ((data as unknown as Conexao[] | null) ?? []);
}

/** true only when we KNOW the bank did not read the day; no answer keeps the screen as it is. */
export function useBancoSemLeitura(userId: string | null | undefined, dia: string, temBanco: boolean) {
  const q = useQuery({
    queryKey: fechamentoDinheiroKeys.list({ userId, dia, q: "conexoes" }),
    enabled: !!userId && temBanco,
    refetchInterval: 60_000,
    queryFn: () => lerConexoes(userId!),
  });
  return temBanco && !!q.data && !leuODia(q.data, dia, dia);
}
