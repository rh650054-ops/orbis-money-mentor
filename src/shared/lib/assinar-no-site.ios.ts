/* iPhone app: nobody is sent to the site to subscribe. Both open Apple's plans screen. */
import { abrirCheckout } from "./checkout.ios";

export const abrirAssinarNoSite = async (): Promise<void> => { abrirCheckout(); };
export const abrirRenovarNoSite = abrirAssinarNoSite;
