/* A tap on someone's message: report it, or stop seeing that person. */
import { useState } from "react";
import { Flag, UserX } from "lucide-react";
import { Folha } from "@/shared/components/vant-ui";
import { toast } from "@/shared/hooks/use-toast";
import { useBloquear, useDenunciarMensagem } from "../api/use-cla-chat";
import type { Mensagem } from "../types";
import { LinhaFolha, Motivos } from "./motivos";

export function MenuMensagem({ alvo, onFechar }: { alvo: Mensagem | null; onFechar: () => void }) {
  const [motivo, setMotivo] = useState(false);
  const denunciar = useDenunciarMensagem(), bloquear = useBloquear();
  const fechar = () => { setMotivo(false); onFechar(); };
  if (!alvo) return null;
  return (
    <Folha aberta onFechar={fechar} titulo={motivo ? "Por que você está denunciando?" : `Mensagem de ${alvo.nome}`} sub={motivo ? "A equipe da VANT vai ler essa mensagem." : `"${alvo.texto}"`}>
      {motivo
        ? <Motivos disabled={denunciar.isPending} onEscolher={(m) => denunciar.mutate({ id: alvo.id, motivo: m }, { onSuccess: () => { toast({ title: "Denúncia enviada", description: "A equipe da VANT vai analisar." }); fechar(); } })} />
        : <div>
            <LinhaFolha perigo onClick={() => setMotivo(true)}><Flag className="w-5 h-5" />Denunciar mensagem</LinhaFolha>
            <LinhaFolha disabled={bloquear.isPending} onClick={() => bloquear.mutate({ user: alvo.user_id, bloquear: true }, { onSuccess: () => { toast({ title: `Você bloqueou ${alvo.nome}`, description: "As mensagens dessa pessoa somem pra você, aqui e na Comunidade." }); fechar(); } })}><UserX className="w-5 h-5" />Bloquear {alvo.nome}</LinhaFolha>
          </div>}
    </Folha>
  );
}
