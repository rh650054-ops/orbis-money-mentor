/* iPhone app: back to the step where the start stopped, for the same people as ./retomar, but decided by the date
 * the account was created and by its own sales, never by the server's switch (see ../api/use-comeco.ios). */
import { supabase } from "@/shared/api";
import { avisar } from "@/shared/lib/avisar";
import { contaNova } from "../api/use-comeco.ios";
import { lerResumoDoComeco } from "../api/use-comeco";
import { comecoTerminado } from "./retomar";

export { marcarComecoTerminado } from "./retomar";

interface Perfil { onboarding_completed?: boolean | null; onboarding_step?: number | null }

async function aindaNoComeco(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  if (!contaNova(data.session?.user.created_at)) return false;
  return ((await lerResumoDoComeco())?.dias_vendidos ?? 0) === 0;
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
