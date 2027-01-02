/* What he typed survives closing the app: kept on the phone until the count is saved. */
import type { Respostas } from "./conta";

const chave = (uid: string, dia: string) => `vant_contagem_${uid}_${dia}`;
export function lerRascunho(uid: string, dia: string): Respostas {
  try { return JSON.parse(localStorage.getItem(chave(uid, dia)) || "{}") as Respostas; } catch { return {}; }
}
export function guardarRascunho(uid: string, dia: string, r: Respostas | null) {
  try { if (r) localStorage.setItem(chave(uid, dia), JSON.stringify(r)); else localStorage.removeItem(chave(uid, dia)); } catch { /* storage blocked: the count still works */ }
}
