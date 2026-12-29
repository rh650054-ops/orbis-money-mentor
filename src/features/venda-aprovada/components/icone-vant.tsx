/* The VANT icon on the "Venda anotada" / "Venda aprovada!" toasts (Rick 25/12/2026: "tem que ser
 * uma com o ícone da vant"). Same file the phone notification and the app icon use. */
import { ICONE_VANT_URL } from "../lib/icone";

export const iconeVant = (
  <img src={ICONE_VANT_URL} alt="" aria-hidden width={22} height={22} className="rounded-md shrink-0" />
);
