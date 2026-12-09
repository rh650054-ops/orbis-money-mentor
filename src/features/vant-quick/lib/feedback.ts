/* 09/12 (Rick): feedback of the sales day. A short sound and a light vibration right after a sale,
   and a stronger alert when a DEFCON block ends. iPhone: the Taptic Engine through the VANT Quick
   plugin (WKWebView ignores navigator.vibrate); Android and web: navigator.vibrate. The sound
   follows the app's sound switch (celebrationSounds). Never throws: feedback never breaks a sale. */
import { celebrationSounds } from "@/shared/lib/celebration-sounds";
import { plataforma } from "@/shared/lib/platform";
import { quick } from "../api/ponte";

const vibrarWeb = (padrao: number | number[]) => {
  try { navigator.vibrate?.(padrao); } catch { /* not supported */ }
};

/** Right after a sale is registered (an optimistic tap: before the server answers). */
export function feedbackVenda(): void {
  void celebrationSounds.playSale();
  if (plataforma() === "ios") void quick.vibrar("venda");
  else vibrarWeb(18);
}

/** When a block's hour is over. */
export function feedbackFimDoBloco(): void {
  void celebrationSounds.playSuccess();
  if (plataforma() === "ios") void quick.vibrar("bloco");
  else vibrarWeb([60, 50, 120]);
}

/** Text of the notice scheduled for the block's end (the phone may be in the pocket). */
export function avisoFimDoBloco(bloco: number, total: number): { titulo: string; texto: string } {
  const ultimo = bloco >= total;
  return {
    titulo: `Bloco ${bloco} de ${total} encerrado`,
    texto: ultimo ? "Último bloco do dia. Abra o VANT para fechar o DEFCON." : "Abra o VANT para ver como foi e começar o próximo bloco.",
  };
}
