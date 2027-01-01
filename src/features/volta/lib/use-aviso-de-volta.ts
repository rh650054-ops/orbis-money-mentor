/* Turning the call on: the phone's question, the words kept on the phone, the address on the server. */
import { guardarTextos, inscreverNoAviso, temSuporte, type RespostaAviso } from "@/features/comeco";
import { avisar } from "@/shared/lib/avisar";
import { ehAppDaLoja } from "@/shared/lib/platform";
import { useLigarVolta } from "../api/use-volta";
import type { Volta } from "../types";
import { textosDaVolta } from "./textos";

/** This phone can receive the call. Inside the store apps no notice arrives, so nothing is promised there. */
export const podeReceber = (v: Volta | null | undefined) => !!v?.chave && !ehAppDaLoja() && temSuporte() && Notification.permission !== "denied";

export function useAvisoDeVolta(userId: string | undefined, v: Volta | null | undefined) {
  const ligar = useLigarVolta(userId);
  /** Has to run inside a tap. */
  const pedir = async (): Promise<RespostaAviso> => {
    const r = await inscreverNoAviso(v?.chave);
    if (!r.endpoint) return r.resposta;
    if (v) await guardarTextos({ lista: textosDaVolta(v) });
    await ligar.mutateAsync({ ligado: true, endpoint: r.endpoint });
    return r.resposta;
  };
  /** Same, for a tap that also does something else: a failure never holds the person. */
  const pedirSemPrender = async () => {
    if (podeReceber(v) && !v?.tem_aviso) await pedir().catch((e: unknown) => avisar.silencioso("volta: ligar o aviso", e));
  };
  return { pedir, pedirSemPrender, desligar: () => ligar.mutateAsync({ ligado: false }), salvando: ligar.isPending };
}
