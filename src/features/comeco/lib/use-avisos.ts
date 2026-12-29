/* Turning the notices on: the phone's question, the words kept on the phone, the address on the server. */
import { avisar } from "@/shared/lib/avisar";
import { useGuardarAviso } from "../api/use-comeco";
import type { EstadoComeco } from "../types";
import { temSuporte, type RespostaAviso } from "./aviso";
import { guardarTextos, inscreverNoAviso, textoDaPergunta, textosDoAviso } from "./aviso-do-app";

export function useAvisos(userId: string, estado: EstadoComeco | null | undefined, diaria: number) {
  const guardar = useGuardarAviso(userId);
  const c = estado?.combinado;
  const pode = !!estado?.chave && !c?.tem_aviso && temSuporte() && Notification.permission !== "denied";
  const textos = () => (c && estado?.hoje ? textosDoAviso(c, estado.hoje, estado.fim ?? c.dia, diaria) : textoDaPergunta());
  /** Has to run inside a tap. */
  const pedir = async (): Promise<RespostaAviso> => {
    const r = await inscreverNoAviso(estado?.chave);
    if (!r.endpoint) return r.resposta;
    await guardarTextos(textos());
    await guardar.mutateAsync(r.endpoint);
    return r.resposta;
  };
  /** Same, for a tap that also does something else: a failure never holds the person. */
  const pedirSemPrender = async () => { if (pode) await pedir().catch((e: unknown) => avisar.silencioso("começo: ligar o aviso", e)); };
  return { pode, pedir, pedirSemPrender, textos };
}
