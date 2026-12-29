/* iPhone app: the notices of the free days are browser notices (web push), which an app does not receive.
 * The question, the texts and the address of the phone are not compiled in. */
import type { EstadoComeco } from "../types";
import type { RespostaAviso } from "./aviso";
import type { AvisoNaHora } from "./aviso-do-app";

export function useAvisos(_userId: string, _estado: EstadoComeco | null | undefined, _diaria: number) {
  return {
    pode: false,
    pedir: async (): Promise<RespostaAviso> => "sem-suporte",
    pedirSemPrender: async (): Promise<void> => undefined,
    textos: (): { lista: AvisoNaHora[] } => ({ lista: [] }),
  };
}
