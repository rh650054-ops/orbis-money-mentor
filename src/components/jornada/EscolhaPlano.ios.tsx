/* iPhone app: the plans are Apple's (StoreKit), with Apple's own prices. The site's plans with the web
 * checkout (./EscolhaPlano) are not compiled in. */
import { PlanosNoIphone } from "@/shared/components/assinatura-loja";

export const EscolhaPlano = (_: { vendido?: number | null; titulo?: string }) => <PlanosNoIphone />;
