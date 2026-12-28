/* iPhone app: there is no web checkout and no partner link (28/12/2026, App Store 2.5.19). Whatever asks for
 * a checkout opens Apple's plans screen. The site's links and coupons (./checkout) are not compiled in: a
 * partner's code reaches the site in the address (?ref=), and the app is never opened by such an address. */
import { EVENTO_ASSINATURA_LOJA } from "./cobranca-loja";

export const captureReferralCoupon = (): void => undefined;
export const setReferralCode = (_code: string): void => undefined;
export const getReferralCode = (): string | null => null;
export const abrirCheckout = (_url?: string): void => { window.dispatchEvent(new CustomEvent(EVENTO_ASSINATURA_LOJA)); };
export const aoClicarCheckout = (e: { preventDefault: () => void }): void => { e.preventDefault(); abrirCheckout(); };
export const getCheckoutUrl = (): string => "";
export const getProCheckoutUrl = (_plano: string): string => "";
export const BANCO_EXTRA_CHECKOUT: string | null = null;
