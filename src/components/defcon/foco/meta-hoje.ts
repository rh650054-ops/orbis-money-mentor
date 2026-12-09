/* 09/12 (Rick, P0 metas): today's custom goal — "quanto você quer vender hoje e em quantas horas".
   Pure math shared by the sheet and its tests. Only today: the monthly goal, the mission and the
   next days are never touched (server: metas_hoje). */
import type { MetaDoDia, OrigemMeta } from "@/shared/lib/meta-viavel";

export const HORAS_MIN = 1;
export const HORAS_MAX = 16;

/** "600" / "600,50" / "R$ 1.200" → 600 / 600.5 / 1200 (null when it is not a valid amount). */
export function lerValor(txt: string): number | null {
  const limpo = txt.replace(/[^\d,.]/g, "");
  if (!limpo) return null;
  const normal = limpo.includes(",") ? limpo.replace(/\./g, "").replace(",", ".") : limpo.replace(/\.(?=\d{3}(\D|$))/g, "");
  const v = Number(normal);
  return Number.isFinite(v) && v > 0 && v <= 100000 ? Math.round(v * 100) / 100 : null;
}

/** R$ 600 in 4 h → R$ 150 an hour, 4 blocks of 1 hour. */
export function metaHojeCalc(valor: number | null, horas: number): { porHora: number; blocos: number; ok: boolean } {
  const h = Math.min(HORAS_MAX, Math.max(HORAS_MIN, Math.round(horas)));
  if (!valor || valor <= 0) return { porHora: 0, blocos: h, ok: false };
  return { porHora: Math.round((valor / h) * 100) / 100, blocos: h, ok: true };
}

/** The small line that says where the goal shown comes from. */
export function rotuloOrigem(origem: OrigemMeta): string {
  if (origem === "personalizada") return "Meta personalizada · só hoje";
  if (origem === "missao") return "Pela missão de lucro";
  return "Pelo planejamento do mês";
}

/** The other goal the seller can switch to from the DEFCON (none when there is no mission). */
export function alternativa(m: MetaDoDia | null): { rotulo: string; acao: "restaurar" | "missao" | "planejamento" } | null {
  if (!m) return null;
  if (m.origem === "personalizada") return { rotulo: "Voltar à meta original", acao: "restaurar" };
  if (!m.missao) return null;
  if (m.origem === "missao") return { rotulo: "Usar o planejamento", acao: "planejamento" };
  return { rotulo: "Usar a meta da missão", acao: "missao" };
}

/** 09/12 (Rick, offline): the goal that leads today, kept on the phone for the offline DEFCON.
 *  Only today's row and only a positive goal; the custom goal set online carries into offline mode. */
export function metaParaOffline(m: MetaDoDia | null, hoje: string): number | null {
  if (!m || m.hoje !== hoje || !(m.meta > 0)) return null;
  return m.meta;
}
