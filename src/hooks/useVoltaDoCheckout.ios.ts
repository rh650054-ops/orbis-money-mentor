/* No web checkout in the iPhone app, so nobody comes back from one. Apple purchases release the access by
 * themselves (features/assinatura-apple). */
export const useVoltaDoCheckout = (_: { ativo: boolean; verificar: () => Promise<boolean>; aoLiberar: () => void }): void => undefined;
