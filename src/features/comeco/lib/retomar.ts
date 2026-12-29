/* Closed the app in the middle of the start (Rick, 29/12/2026): opening VANT again goes back to it, until the
   person finishes or taps "Pular". Before, only the sign-up led there and the start was lost for good. */
import { avisar } from "@/shared/lib/avisar";
import { lerEstadoDoComeco, lerResumoDoComeco } from "../api/use-comeco";

const chave = (u: string) => `orbis_mission_completed_${u}`;
/** Finished or skipped on this phone: holds even when the account could not be written (no network). */
export const comecoTerminado = (u: string): boolean => { try { return localStorage.getItem(chave(u)) === "true"; } catch { return false; } };
export const marcarComecoTerminado = (u: string) => { try { localStorage.setItem(chave(u), "true"); } catch { /* sem storage */ } };

interface Perfil { onboarding_completed?: boolean | null; onboarding_step?: number | null }

/** An account of the new start that can still answer it and has not sold yet (who sells already got past it). */
async function aindaNoComeco(): Promise<boolean> {
  const estado = await lerEstadoDoComeco();
  if (!estado?.novo || !(estado.pode_marcar || estado.combinado)) return false;
  return (await lerResumoDoComeco())?.dias_vendidos === 0;
}

/** Only the opening of Início, only for who began and did not finish. No answer in 3 s = Início as always. */
export async function deveVoltarAoComeco(userId: string, rota: string, perfil: Perfil | null | undefined): Promise<boolean> {
  if (rota !== "/" || !perfil || perfil.onboarding_completed === true || (perfil.onboarding_step ?? 0) < 1 || comecoTerminado(userId)) return false;
  let espera: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([aindaNoComeco(), new Promise<false>((ok) => { espera = setTimeout(() => ok(false), 3000); })]);
  } catch (e) {
    avisar.silencioso("começo: voltar pro passo", e);
    return false;
  } finally { clearTimeout(espera); }
}
