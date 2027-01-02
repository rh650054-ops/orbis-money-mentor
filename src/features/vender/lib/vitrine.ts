/* Pure helpers for the Pro showcase on the Vender tab. */
import type { DiaConc } from "../types";

/** The latest day with sales among the days loaded (up to `hoje`), or null. */
export function ultimoDiaComVenda(dias: DiaConc[], hoje: string): DiaConc | null {
  return dias.filter((d) => d.fez > 0 && d.dia <= hoje).sort((a, b) => b.dia.localeCompare(a.dia))[0] ?? null;
}

/** Whole days left in the trial (0 = ends today), or null when not on trial. */
export function diasRestantesDeTeste(status: string | null, fimDoTeste: string | null, hoje: string): number | null {
  if (status !== "trial" || !fimDoTeste) return null;
  const dias = Math.round((Date.parse(`${fimDoTeste.slice(0, 10)}T00:00:00Z`) - Date.parse(`${hoje}T00:00:00Z`)) / 86_400_000);
  return Number.isFinite(dias) ? Math.max(0, dias) : null;
}

/** Pays the Essencial already (not trial/demo): sees the upgrade only. */
export const assinaEssencial = (s: { subscribed: boolean; status: string | null }): boolean =>
  s.subscribed && !["trial", "demo"].includes(String(s.status));
