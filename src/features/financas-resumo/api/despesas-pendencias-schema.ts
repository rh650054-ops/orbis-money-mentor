/* Shape of the pending bank expenses (E5, 29/11/2026), checked at the API boundary. */
import { z } from "zod";

const n = z.coerce.number();
const quando = z.string().nullable().catch(null);
export const pendenciaSchema = z.object({
  tipo: z.enum(["natureza", "duplicidade"]),
  grupo: z.string(),
  banco_id: z.string(),
  nome: z.string().catch("Gasto no banco"),
  valor: n,
  dia: z.string(),
  quando,
  manual: z.object({ ref: z.string(), nome: z.string(), valor: n, dia: z.string(), quando }).nullable().catch(null),
});
export type Pendencia = z.infer<typeof pendenciaSchema>;
export type Decisao = "trabalho" | "pessoal" | "mesma" | "diferentes";
