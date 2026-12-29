import { usarSomDeVendaDeTeste } from "@/shared/lib/feedback-venda";
import { type Escolha, chaveDoLink, guardarEscolha, lerEscolha, somTesteLigado } from "./chave";
import { carregarSomDoVideo, tocarSomDoVideo } from "./som-do-video";

/** Puts the chosen sound on the real "sale saved" event of this test link. */
export async function escolher(e: Escolha): Promise<boolean> {
  if (e === "video" && !(await carregarSomDoVideo())) return false;
  usarSomDeVendaDeTeste(e === "video" ? tocarSomDoVideo : null);
  guardarEscolha(e);
  return true;
}

export function ligarSomTeste(): void {
  if (!somTesteLigado()) return;
  chaveDoLink();
  if (lerEscolha() === "video") void escolher("video");
}
