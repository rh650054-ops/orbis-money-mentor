/* iPhone app: subscriptions are sold by Apple only (StoreKit 2). The other modes of ./cobranca-loja (the
 * site's checkout, the link to the site, the neutral notice) are not compiled in, so no build variable or
 * remote setting can bring them back (28/12/2026, App Store 2.5.19). */
export type { ModoCobranca } from "./cobranca-loja";
export const EVENTO_ASSINATURA_LOJA = "vant:assinatura-loja";
export const EVENTO_APPLE_LIBEROU = "vant:assinatura-apple-liberou";
export const modoCobranca = () => "apple" as const;
export const podeMostrarAssinatura = (): boolean => false;
export const assinaPeloSite = (): boolean => false;
export const assinaPelaApple = (): boolean => true;
