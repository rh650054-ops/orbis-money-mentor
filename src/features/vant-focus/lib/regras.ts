/* VANT Focus rules (Rick's spec, 29/11/2026 17:05): blocking tied to the DEFCON, apps chosen by the
   seller, progressive unlock 5 s / 1 min / 5 min, temporary access 5-30 min with automatic re-block,
   emergency exit. Pure: the screens and the DEFCON mirror only apply them. */
import type { EstadoFoco } from "../api/ponte";

/** Waiting time of the n-th access request of a DEFCON (1-based): 5 s, then 1 min, then 5 min. */
export const ESPERAS_S = [5, 60, 300] as const;
export const esperaDoPedido = (n: number) => ESPERAS_S[Math.min(Math.max(Math.floor(n), 1), ESPERAS_S.length) - 1]!;

/** Temporary access choices, minutes. */
export const DURACOES_MIN = [5, 10, 15, 30] as const;

/** DEFCON phases with the apps blocked: the blocks, the block report and the short break between
    blocks. The lunch pause frees the apps (and the next block blocks them again). */
export const FASES_FOCO = new Set(["running", "break", "block_report"]);

/** Permission given and something chosen: the blocker can work. */
export function pronto(e: EstadoFoco): boolean {
  return e.disponivel && e.autorizacao === "aprovado" && (e.apps ?? 0) + (e.categorias ?? 0) + (e.sites ?? 0) > 0;
}

export interface Situacao { fase: string; carregando: boolean; estado: EstadoFoco | undefined; ligado: boolean; emergencia: boolean }

/** What the DEFCON mirror must tell the native side now (null = nothing). */
export function decidir(s: Situacao): "iniciar" | "encerrar" | null {
  if (s.carregando || !s.estado?.disponivel) return null;
  const deve = FASES_FOCO.has(s.fase) && s.ligado && !s.emergencia && pronto(s.estado);
  if (deve && !s.estado.ativo) return "iniciar";
  if (!deve && s.estado.ativo) return "encerrar";
  return null;
}

/** "Liberado até 14:35" while a temporary access runs, else null. */
export function liberadoAte(e: EstadoFoco | undefined, agora = Date.now()): Date | null {
  return e?.liberadoAte && e.liberadoAte > agora ? new Date(e.liberadoAte) : null;
}

export function resumoEscolha(e: EstadoFoco | undefined): string {
  const partes: string[] = [];
  const n = (v: number | undefined, um: string, varios: string) => { if (v) partes.push(`${v} ${v === 1 ? um : varios}`); };
  n(e?.apps, "app", "apps"); n(e?.categorias, "categoria", "categorias"); n(e?.sites, "site", "sites");
  return partes.join(" · ");
}

/** 01/12 (VANT Focus 2.0): the state of the compact Focus seal during the DEFCON.
    10/12 (Rick, homologation of build 48): the seal never disappears during the DEFCON. Focus off
    ("inativo") offers "Ativar Focus"; switched on but waiting for the next block (the lunch pause
    frees the apps) says so ("aguardando"); the emergency exit can be undone ("desligado"). */
export type SeloFoco = "ativo" | "temporario" | "desligado" | "revogado" | "aguardando" | "inativo" | null;
export function seloFoco(e: EstadoFoco | undefined, o: { ligado: boolean; emergencia: boolean }, agora = Date.now()): SeloFoco {
  if (!e?.disponivel) return null;
  if (e.ativo) return liberadoAte(e, agora) ? "temporario" : "ativo";
  if (o.ligado && (e.autorizacao === "revogado" || e.autorizacao === "negado")) return "revogado";
  if (o.emergencia) return "desligado";
  if (o.ligado && pronto(e)) return "aguardando";
  return "inativo";
}

/** "3 apps" for the seal; categories and sites only when there are no single apps. */
export function quantosApps(e: EstadoFoco | undefined): string {
  const a = e?.apps ?? 0;
  if (a > 0) return `${a} ${a === 1 ? "app" : "apps"}`;
  return resumoEscolha(e);
}

/** The onboarding shows only while the permission was never asked. */
export const precisaApresentacao = (e: EstadoFoco | undefined) => e?.disponivel === true && e.autorizacao === "pendente";
