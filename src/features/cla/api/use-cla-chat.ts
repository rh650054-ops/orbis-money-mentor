/* The clan chat. null = the server does not have it yet; -1 new messages = it is closed there. Either way, no balloon. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { MotivoDenuncia } from "@/features/moderacao";
import { chatSchema } from "../types";
import { claKeys, ler, rpc } from "./use-cla";
import { useAcao } from "./use-cla-mutations";

const semServidor = (e: { code?: string }) => { if (e.code === "PGRST202") return null; throw e; };

/** While the conversation is open it looks for news every 5 seconds. */
export function useClaChat() {
  return useQuery({ queryKey: claKeys.detail("chat"), refetchInterval: 5_000, retry: false, queryFn: () => ler(chatSchema, "cla_chat").catch(semServidor) });
}

/** How many messages of the others I have not opened. */
export function useClaNovas(ligado: boolean) {
  return useQuery({ queryKey: claKeys.detail("novas"), enabled: ligado, refetchInterval: 30_000, retry: false, queryFn: () => ler(z.number(), "cla_chat_novas").catch(semServidor) });
}

export function useVerChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ate: number) => { const { error } = await rpc("cla_chat_visto", { p_ate: ate }); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: claKeys.detail("novas") }),
  });
}

export const useEnviarMensagem = () => useAcao<string>("cla_chat_enviar", (texto) => ({ p_texto: texto }));
export const useDenunciarMensagem = () => useAcao<{ id: number; motivo: MotivoDenuncia }>("cla_chat_denunciar", (a) => ({ p_mensagem: a.id, p_motivo: a.motivo }));
export const useDenunciarNome = () => useAcao<{ cla: string; motivo: MotivoDenuncia }>("cla_denunciar_nome", (a) => ({ p_cla: a.cla, p_motivo: a.motivo }));
export const useBloquear = () => useAcao<{ user: string; bloquear: boolean }>("cla_chat_bloquear", (a) => ({ p_user: a.user, p_bloquear: a.bloquear }));
