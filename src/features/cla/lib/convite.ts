/* The invite link and the ready message for WhatsApp. */
import { avisar } from "@/shared/lib/avisar";
import { urlPublica } from "@/shared/lib/platform";
import { toast } from "@/shared/hooks/use-toast";
import { entrarGente, testeLigado } from "../teste/simulador";

/** Inside the store app the page address is local, so the link always uses the public one. */
export const linkDoCla = (codigo: string, origem?: string) => origem ? `${origem}/cla/entrar/${codigo}` : urlPublica(`/cla/entrar/${codigo}`);
export const mensagemConvite = (nome: string, codigo: string, origem?: string) => `Entra no meu clã na Vant: ${nome}. A gente combina os dias e soma as vendas juntos. ${linkDoCla(codigo, origem)}`;

/** Opens the phone's share sheet (WhatsApp is there); without it, copies the message. */
export async function mandarConvite(nome: string, codigo: string) {
  if (testeLigado()) { // the make-believe clan has no real link: nothing leaves the phone
    const quem = entrarGente();
    toast({ title: quem ? `${quem} abriu o link e entrou` : "O clã já tem 8 pessoas", description: "No teste, nenhum convite sai do seu celular." });
    return;
  }
  const texto = mensagemConvite(nome, codigo);
  try {
    if (navigator.share) { await navigator.share({ text: texto }); return; }
    await navigator.clipboard.writeText(texto);
    toast({ title: "Convite copiado", description: "Cole na conversa com quem você quer chamar." });
  } catch (e) { avisar.silencioso("Clã: mandar convite (cancelado)", e); }
}
