/* The offers of the free days in the iPhone app: the same moments as on the site, with Apple's plans and
 * Apple's prices. The site's plans and checkout are not compiled in. */
import { TelaAssinarPelaApple } from "@/shared/components/assinatura-loja";
import type { ResumoComeco } from "../types";

export { UltimoDia } from "./ofertas";

export function OfertaPrincipal({ onDepois }: { resumo: ResumoComeco; onDepois: () => void }) {
  return <TelaAssinarPelaApple telaCheia onFechar={onDepois} aoTerPlano={onDepois} />;
}
