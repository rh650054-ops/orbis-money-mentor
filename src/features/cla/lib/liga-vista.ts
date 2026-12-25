/* "The clan climbed a league" plays once per league and month on this phone. First visit only records. */
import { avisar } from "@/shared/lib/avisar";
import { nivelLiga } from "./liga";

const chave = (cla: string, mes: string) => `vant_cla_liga_${cla}_${mes}`;
const ler = (k: string): number | null => { try { const v = localStorage.getItem(k); return v === null ? null : Number(v); } catch { return null; } };

export function guardarLiga(cla: string, mes: string, nivel: number) {
  try { localStorage.setItem(chave(cla, mes), String(nivel)); } catch (e) { avisar.silencioso("Clã: guardar liga vista", e); }
}
/** the league to celebrate, or null. Going down (a corrected sale) never plays anything. */
export function ligaNova(cla: string, mes: string, total: number): number | null {
  const agora = nivelLiga(total), antes = ler(chave(cla, mes));
  if (antes === null || agora < antes) { guardarLiga(cla, mes, agora); return null; }
  return agora > antes ? agora : null;
}
