/* Everything the clan writes. The rules live on the server; its sentence is shown as it comes, without the prefix. */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/shared/hooks/use-toast";
import type { Brasao } from "../types";
import { claKeys, rpc } from "./use-cla";

/** "pacto: escolha dias..." -> "Escolha dias..." */
export function fraseDoErro(msg: string | undefined): string {
  if (!msg || /fetch|network/i.test(msg)) return "Sem conexão agora. Tente de novo.";
  const i = msg.indexOf(": ");
  const f = i > 0 && i < 12 ? msg.slice(i + 2) : msg;
  return f.charAt(0).toUpperCase() + f.slice(1);
}

export function useAcao<A>(fn: string, args: (a: A) => Record<string, unknown>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (a: A) => {
      const { data, error } = await rpc(fn, args(a));
      if (error) throw new Error(fraseDoErro(error.message));
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: claKeys.all }),
    onError: (e: Error) => { toast({ title: "Não deu", description: e.message, variant: "destructive" }); },
  });
}

export const useCriarCla = () => useAcao<{ nome: string; brasao: Brasao }>("cla_criar", (a) => ({ p_nome: a.nome, p_brasao: a.brasao }));
export const useEditarCla = () => useAcao<{ nome: string; brasao: Brasao }>("cla_editar", (a) => ({ p_nome: a.nome, p_brasao: a.brasao }));
export const useConvidar = () => useAcao<string>("cla_convidar", (user) => ({ p_user: user }));
export const useResponderConvite = () => useAcao<{ id: string; aceita: boolean }>("cla_responder", (a) => ({ p_convite: a.id, p_aceita: a.aceita }));
export const useEntrarPeloLink = () => useAcao<string>("cla_entrar_codigo", (codigo) => ({ p_codigo: codigo }));
export const useVotar = () => useAcao<{ semana: string; dias: number[] }>("cla_votar", (a) => ({ p_semana: a.semana, p_dias: a.dias }));
export const useCutucar = () => useAcao<string>("cla_cutucar", (user) => ({ p_user: user }));
export const useAvisoVisto = () => useAcao<void>("cla_aviso_visto", () => ({}));
export const useSairDoCla = () => useAcao<void>("cla_sair", () => ({}));
export const useRemoverDoCla = () => useAcao<string>("cla_remover", (user) => ({ p_user: user }));
