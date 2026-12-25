/* META DO DIA — lê metas_dia pelo RPC meta_do_dia(), replaneja por meta_replanejar()
   e troca o modo (padrão / adaptativo) por meta_definir_modo().
   09/12: meta de hoje personalizada (meta_hoje_definir / meta_hoje_restaurar) e qual meta guia o
   DEFCON, planejamento ou missão (meta_referencia_definir). O servidor já alinha o plano de hoje.
   A conta é do servidor (cérebro); aqui é só leitura + invalidação. */
import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { lerMetaDoDia, type MetaDoDia } from "@/shared/lib/meta-viavel";
import { hojeBR, lembrarMetaDia } from "@/shared/lib/offline-day";
import { metaParaOffline } from "@/components/defcon/foco/meta-hoje";

type Rpc = { rpc: (f: string, a?: object) => Promise<{ data: unknown; error: { message: string } | null }> };
const rpc = supabase as unknown as Rpc;

export const metaKeys = { dia: (userId: string | undefined, dia: string) => ["meta-do-dia", userId ?? "", dia] as const };

export async function carregarMetaDoDia(dia?: string): Promise<MetaDoDia | null> {
  const { data, error } = await rpc.rpc("meta_do_dia", dia ? { p_dia: dia } : {});
  if (error) return null;
  return lerMetaDoDia(data);
}

export type TipoReplanejar = "maximo" | "dias" | "blocos" | "realista" | "manter";

export function useMetaDoDia(userId: string | undefined, dia: string) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: metaKeys.dia(userId, dia),
    queryFn: () => carregarMetaDoDia(dia),
    enabled: !!userId,
    staleTime: 60_000,
  });
  const replanejar = useMutation({
    mutationFn: async (tipo: TipoReplanejar) => {
      const { data, error } = await rpc.rpc("meta_replanejar", { p_tipo: tipo });
      if (error) throw new Error(error.message);
      return lerMetaDoDia(data);
    },
    onSuccess: (m) => {
      qc.setQueryData(metaKeys.dia(userId, dia), m);
      void qc.invalidateQueries({ queryKey: ["meta-do-dia"] });
    },
  });
  // 25/10: liga/desliga a meta adaptativa (Mínimo · Meta · Turbo pelo ritmo)
  const definirModo = useMutation({
    mutationFn: async (adaptativa: boolean) => {
      const { data, error } = await rpc.rpc("meta_definir_modo", { p_adaptativa: adaptativa });
      if (error) throw new Error(error.message);
      return lerMetaDoDia(data);
    },
    onSuccess: (m) => {
      qc.setQueryData(metaKeys.dia(userId, dia), m);
      void qc.invalidateQueries({ queryKey: ["meta-do-dia"] });
    },
  });
  // 09/12: every goal change returns the recalculated row; the plan of today is aligned on the server
  const aplicar = (fn: string) => async (args: object) => {
    const { data, error } = await rpc.rpc(fn, args);
    if (error) throw new Error(error.message);
    return lerMetaDoDia(data);
  };
  const aoMudar = {
    onSuccess: (m: MetaDoDia | null) => {
      qc.setQueryData(metaKeys.dia(userId, dia), m);
      // 10/12 (Rick): the new goal is on the phone at once, for the offline DEFCON (no Dashboard visit needed)
      const v = metaParaOffline(m, hojeBR());
      if (userId && v) lembrarMetaDia(userId, v);
      void qc.invalidateQueries({ queryKey: ["meta-do-dia"] });
    },
  };
  const definirHoje = useMutation({ mutationFn: (a: { meta: number; horas: number }) => aplicar("meta_hoje_definir")({ p_meta: a.meta, p_horas: a.horas }), ...aoMudar });
  const restaurarHoje = useMutation({ mutationFn: () => aplicar("meta_hoje_restaurar")({}), ...aoMudar });
  const definirReferencia = useMutation({ mutationFn: (ref: "planejamento" | "missao") => aplicar("meta_referencia_definir")({ p_ref: ref }), ...aoMudar });
  // 09/12 (offline): the goal that leads today (custom > mission > planning) is what the offline DEFCON uses
  useEffect(() => {
    const v = metaParaOffline(q.data ?? null, hojeBR());
    if (userId && v) lembrarMetaDia(userId, v);
  }, [userId, q.data]);
  return { meta: q.data ?? null, carregando: q.isLoading, replanejar, definirModo, definirHoje, restaurarHoje, definirReferencia };
}
