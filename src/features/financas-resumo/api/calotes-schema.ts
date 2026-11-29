/* E7 (29/11/2026): days with money not received yet, checked at the API boundary. */
import { z } from "zod";

const n = z.coerce.number();
export const caloteDiaSchema = z.object({ dia: z.string(), original: n, recebido: n, perda: n, pendente: n, banco_depois: n.optional().catch(0).default(0) });
export type CaloteDia = z.infer<typeof caloteDiaSchema>;
export type Baixa = "recebido" | "perda";
