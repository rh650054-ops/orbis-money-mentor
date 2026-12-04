import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createQueryKeys } from "@/shared/api";
import { materialSchema, painelSchema, type Material, type Painel, type TipoPix } from "../types";
import { chamar } from "./rpc";

export const indicaKeys = createQueryKeys("indica");

/** The seller's own VANT Indica state: not joined (rules) or the whole panel. */
export function useIndicaPainel() {
  return useQuery({
    queryKey: indicaKeys.detail("painel"),
    queryFn: async (): Promise<Painel | null> => {
      const d = await chamar("indica_painel");
      return d ? painelSchema.parse(d) : null;
    },
  });
}

export function useIndicaKit(enabled: boolean) {
  return useQuery({
    queryKey: indicaKeys.detail("kit"),
    enabled,
    queryFn: async (): Promise<Material[]> => {
      const d = await chamar("indica_kit");
      return Array.isArray(d) ? d.map((m) => materialSchema.parse(m)) : [];
    },
  });
}

export function useParticipar() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (termosVersao: string) => chamar("indica_participar", { p_termos_versao: termosVersao }),
    onSuccess: () => qc.invalidateQueries({ queryKey: indicaKeys.all }),
  });
}

/** The whole available balance; an empty key reuses the one saved in the last withdrawal. */
export function usePedirSaque() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { tipo: TipoPix | ""; chave: string }) => chamar("indica_pedir_saque", { p_pix_tipo: p.tipo, p_pix_chave: p.chave }),
    onSuccess: () => qc.invalidateQueries({ queryKey: indicaKeys.all }),
  });
}
