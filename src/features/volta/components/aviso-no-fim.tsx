/* On the way out of a day with sales, once per phone: offers the call of the 3rd and 7th day (Rick, 01/01/2027).
   Without it nobody had turned the notice on, and who stops selling does not open VANT to find the card. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { PedirAviso, type RespostaAviso } from "@/features/comeco";
import { avisar } from "@/shared/lib/avisar";
import { toast } from "@/shared/hooks/use-toast";
import { useVolta } from "../api/use-volta";
import { podeReceber, useAvisoDeVolta } from "../lib/use-aviso-de-volta";
import type { Volta } from "../types";

const chave = (u: string) => `vant_volta_perguntou_${u}`;
/** Without storage it is never asked: better no question than one every night. */
const jaPerguntou = (u: string) => { try { return localStorage.getItem(chave(u)) === "1"; } catch { return true; } };
const marcar = (u: string) => { try { localStorage.setItem(chave(u), "1"); } catch { /* sem storage */ } };

/** Sold today, does not have the notice, did not turn it off in Configurações and this phone can receive it. */
export const cabePerguntar = (userId: string, v: Volta | null | undefined) =>
  !!v && v.ultima === v.hoje && !v.tem_aviso && v.ligado && podeReceber(v) && !jaPerguntou(userId);

/** children = what is on the screen until the person leaves; it stays mounted, so nothing blinks without a question. */
export function AvisoNoFim({ userId, saindo, onSair, children }: { userId: string; saindo: boolean; onSair: () => void; children: ReactNode }) {
  const { data: v } = useVolta(userId);
  const { pedir } = useAvisoDeVolta(userId, v);
  const [pergunta, setPergunta] = useState(false);
  const agora = useRef({ v, onSair });
  agora.current = { v, onSair };
  // decided once, at the tap that leaves: the answer changes the state, and the screen cannot vanish under the finger
  const decidido = useRef(false);
  useEffect(() => {
    if (!saindo || decidido.current) return;
    decidido.current = true;
    if (cabePerguntar(userId, agora.current.v)) { marcar(userId); setPergunta(true); } else agora.current.onSair();
  }, [saindo, userId]);
  if (!pergunta) return <>{children}</>;

  const responder = (r: RespostaAviso) => {
    if (r === "liberado") toast({ title: "Combinado!", description: "Só te chamo se você parar de vender." });
    // said yes and it failed: says where the switch is, and does not ask again
    if (r === "sem-suporte") avisar.usuario("Não consegui ligar o aviso agora. Dá pra ligar em Configurações.", null, "volta: ligar no fim do dia");
    onSair();
  };
  return <PerguntaDoAviso pedir={pedir} onResposta={responder} />;
}

export function PerguntaDoAviso({ pedir, onResposta }: { pedir: () => Promise<RespostaAviso>; onResposta: (r: RespostaAviso) => void }) {
  return <PedirAviso quando="se você parar uns dias" aviso={{ titulo: "3º dia sem vender. Tudo certo?", corpo: "Toca pra dizer quando você volta.", url: "/volta" }}
    nota="São no máximo 2 avisos, e folga não conta." pedir={pedir} onResposta={onResposta} />;
}
