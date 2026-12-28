/* No web checkout in the iPhone app: there is no link to fill in (see shared/lib/checkout.ios.ts). */
const montar = (url: string, _reserva?: unknown): string => url;
export const useCheckoutUrl = () => montar;
