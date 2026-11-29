/* Shape of the "conferir" list of custo_notas_salvar (29/11/2026), checked at the API boundary. */
import { z } from "zod";

const num = z.coerce.number().catch(0);
const candidatoSchema = z.object({
  id: z.string(), data: z.string(), hora: z.string().nullable().catch(null), valor: num,
  descricao: z.string().nullable().catch(null), comerciante: z.string().nullable().catch(null), banco: z.string().nullable().catch(null),
});
const conferirSchema = z.array(z.object({ loja: z.string(), data: z.string(), valor: num, candidatos: z.array(candidatoSchema) })).catch([]);
export type CandidatoBanco = z.infer<typeof candidatoSchema>;
export type NotaAConferir = z.infer<typeof conferirSchema>[number];

/** The "conferir" list of custo_notas_salvar (absent in an old server: nothing to ask). */
export const notasAConferir = (resposta: unknown): NotaAConferir[] =>
  conferirSchema.parse((resposta as { conferir?: unknown } | null)?.conferir ?? []);

