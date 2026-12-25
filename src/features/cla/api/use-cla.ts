/* Reads of the clan. Everything goes through the cla_* functions: the tables are closed to the app. */
import { useQuery } from "@tanstack/react-query";
import type { ZodTypeAny, infer as Infer } from "zod";
import { createQueryKeys, supabase } from "@/shared/api";
import { simular, testeLigado } from "../teste/simulador";
import { aoVivoSchema, estadoSchema, guerraSchema, missoesSchema, painelSchema, previaSchema, rankingSchema, selosSchema, sugestoesSchema } from "../types";

export const claKeys = createQueryKeys("cla");

type Rpc = (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
/** With the test on (test build), the answers come from the make-believe world on this phone: no real read or write. */
export const rpc: Rpc = (fn, args) => testeLigado() && fn !== "cla_brasoes" ? simular(fn, args) : (supabase as unknown as { rpc: Rpc }).rpc(fn, args);

export async function ler<S extends ZodTypeAny>(schema: S, fn: string, args?: Record<string, unknown>): Promise<Infer<S> | null> {
  const { data, error } = await rpc(fn, args);
  if (error) throw error;
  return data === null || data === undefined ? null : (schema.parse(data) as Infer<S>);
}

/** null = the clan is off (or the server does not have it yet): the app stays exactly as it is today. */
export function useClaEstado(userId: string | undefined) {
  return useQuery({
    queryKey: claKeys.byUser(userId ?? ""), enabled: !!userId, staleTime: 60_000, retry: false,
    queryFn: async () => {
      try { return await ler(estadoSchema, "cla_estado"); }
      catch (e) { if ((e as { code?: string }).code === "PGRST202") return null; throw e; } // function not published yet
    },
  });
}

/** `aoVivo`: once a minute, like the X1 scoreboard in the Foco. */
export function useClaPainel(ligado: boolean, semana?: string, aoVivo = true) {
  return useQuery({
    queryKey: claKeys.detail(`painel:${semana ?? "atual"}`), enabled: ligado, refetchInterval: aoVivo ? 60_000 : false,
    queryFn: () => ler(painelSchema, "cla_painel", semana ? { p_semana: semana } : {}),
  });
}

export function useClaRanking(ligado: boolean, aoVivo = true) {
  return useQuery({ queryKey: claKeys.list({ ranking: "mes" }), enabled: ligado, staleTime: aoVivo ? 0 : 60_000, refetchInterval: aoVivo ? 60_000 : false, queryFn: async () => (await ler(rankingSchema, "cla_ranking")) ?? [] });
}

/** The Saturday war exists only in the test for now: the real server does not have it yet. */
export function useClaGuerra(ligado = true) {
  const on = ligado && testeLigado();
  return useQuery({ queryKey: claKeys.detail(`guerra:${on}`), enabled: on, queryFn: () => ler(guerraSchema, "cla_guerra") });
}

/** null = the server does not have it yet: the Foco shows no clan and the clan page shows no amounts of others. */
export function useClaAoVivo(ligado: boolean) {
  return useQuery({
    queryKey: claKeys.list({ aoVivo: true }), enabled: ligado, refetchInterval: 60_000, retry: false,
    queryFn: () => ler(aoVivoSchema, "cla_ao_vivo").catch((e: { code?: string }) => { if (e.code === "PGRST202") return null; throw e; }),
  });
}

export function useClaMissoes(ligado: boolean) {
  return useQuery({ queryKey: claKeys.detail("missoes"), enabled: ligado, queryFn: () => ler(missoesSchema, "cla_missoes") });
}

export function useClaSugestoes(busca: string) {
  return useQuery({ queryKey: claKeys.list({ busca }), queryFn: async () => (await ler(sugestoesSchema, "cla_sugestoes", { p_busca: busca })) ?? [] });
}

export function useClaPrevia(codigo: string) {
  return useQuery({ queryKey: claKeys.detail(`link:${codigo}`), enabled: !!codigo, retry: false, queryFn: () => ler(previaSchema, "cla_por_codigo", { p_codigo: codigo }) });
}

/** Small crest of many sellers at once (ranking). Failure = no crest, never a broken ranking. */
export function useClaSelos(ids: string[]) {
  const chave = [...new Set(ids)].sort();
  return useQuery({
    queryKey: claKeys.list({ selos: chave }), enabled: chave.length > 0, staleTime: 5 * 60_000, retry: false,
    queryFn: async () => new Map(((await ler(selosSchema, "cla_brasoes", { p_users: chave }).catch(() => null)) ?? []).map((s) => [s.user_id, s])),
  });
}
