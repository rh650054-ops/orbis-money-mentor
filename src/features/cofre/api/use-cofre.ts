/* Reads and writes of the vault (functions financas_cofre*). If the database does not have them yet, or the read
   fails, there is no vault and the screens stay as they are today. Never calls the bank. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys, supabase } from "@/shared/api";
import { carregarCaixinhas, type Caixinha } from "@/components/conectar/pluggy";
import { avisar } from "@/shared/lib/avisar";
import { cofreSchema, type Cofre, type TipoCofre } from "../types";

export const cofreKeys = createQueryKeys("cofre");
type Rpc = (f: string, a?: object) => PromiseLike<{ data: unknown; error: { message: string } | null }>;
/** disponivel = false: the functions do not exist in this database, so nothing of the vault is offered */
export interface RespostaCofre { disponivel: boolean; cofre: Cofre | null }

async function chamar(f: string, args?: object): Promise<RespostaCofre> {
  const { data, error } = await (supabase.rpc as unknown as Rpc)(f, args);
  if (error) throw new Error(error.message);
  return { disponivel: true, cofre: data == null ? null : cofreSchema.parse(data) };
}

export function useCofreQuery(userId: string | undefined, ativo: boolean) {
  return useQuery({
    queryKey: cofreKeys.byUser(userId ?? ""),
    enabled: !!userId && ativo,
    refetchOnWindowFocus: true, // back from the bank's app: the robot may have read a new balance
    queryFn: () => chamar("financas_cofre").catch((e: unknown): RespostaCofre => {
      avisar.silencioso("cofre: ler", e);
      return { disponivel: false, cofre: null };
    }),
  });
}

export function useCaixinhasQuery(userId: string | undefined, ativo: boolean) {
  return useQuery<Caixinha[]>({ queryKey: [...cofreKeys.all, "caixinhas", userId ?? ""], enabled: !!userId && ativo, queryFn: carregarCaixinhas });
}

function useGravar<A>(userId: string | undefined, fn: (a: A) => Promise<RespostaCofre>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, retry: 1, onSuccess: (r) => qc.setQueryData(cofreKeys.byUser(userId ?? ""), r) });
}
export const useEscolherCofre = (userId?: string) =>
  useGravar(userId, (a: { tipo: TipoCofre; conexao: string | null }) => chamar("financas_cofre_escolher", { p_tipo: a.tipo, p_conexao: a.conexao }));
export const useMarcarCofre = (userId?: string) =>
  useGravar(userId, (a: { valor: number; motivo: "guardou" | "pagou" }) => chamar("financas_cofre_marcar", { p_valor: a.valor, p_motivo: a.motivo }));
export const useCienteCofre = (userId?: string) =>
  useGravar(userId, (a: { falta: number; saldo: number | null }) => chamar("financas_cofre_ciente", { p_falta: a.falta, p_saldo: a.saldo }));
