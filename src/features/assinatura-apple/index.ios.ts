/* The iPhone's own entry: everything the other builds load on demand, plus the subscription management the
 * account page uses. The bank add-on is not sold on the iPhone, so its purchase is not compiled in. */
import { ponteApple } from "./lib/ponte";
import { toast } from "@/shared/hooks/use-toast";

export { PlanosApple } from "./components/planos-apple";
export { BancoAdicionalApple } from "./components/sem-banco-adicional";
export { RecuperadorApple } from "./components/recuperador-apple";
export { useOfertaAppleQuery } from "./api/use-apple-queries";

/** Opens Apple's "Assinaturas" sheet. */
export const gerenciarNaApple = (): void => {
  const p = ponteApple();
  const semTela = () => { toast({ title: "Abra os Ajustes do iPhone", description: "Toque no seu nome e em Assinaturas para gerenciar." }); };
  if (p) void p.gerenciar().catch(semTela); else semTela();
};
