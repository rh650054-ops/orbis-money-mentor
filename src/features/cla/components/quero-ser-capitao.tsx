/* The locked "create" button: only the captains Rick picks create a clan. A request here releases nobody. */
import { MessageCircle } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { linkDoSuporte } from "@/features/suporte";
import { Botao, Folha } from "@/shared/components/vant-ui";
import { abrirLinkExterno } from "@/shared/lib/link-externo";

export const pedidoDeCapitao = (email: string | undefined) => linkDoSuporte(`Quero ser capitão de um clã, meu e-mail na VANT é ${email ?? ""}`);

export function QueroSerCapitao({ aberta, onFechar }: { aberta: boolean; onFechar: () => void }) {
  const { user } = useAuth();
  return (
    <Folha aberta={aberta} onFechar={onFechar} titulo="Quer ser capitão?" sub="Fala com o Rick no WhatsApp da VANT. A mensagem já vai pronta, com o seu e-mail.">
      <Botao tipo="ouro" className="w-full h-12 inline-flex items-center justify-center gap-2" onClick={() => { void abrirLinkExterno(pedidoDeCapitao(user?.email)); onFechar(); }}><MessageCircle className="w-5 h-5" />Chamar no WhatsApp</Botao>
    </Folha>
  );
}
