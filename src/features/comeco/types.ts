import { z } from "zod";

/* What comeco_estado() returns. Every date is computed by the server, in Brasília days. */
export const estadoComecoSchema = z.object({
  pode_marcar: z.boolean(),
  hoje: z.string().optional(),
  cadastro: z.string().nullish(),
  fim: z.string().nullish(),
  chave: z.string().nullish(),
  combinado: z.object({ dia: z.string(), hora: z.number(), tem_aviso: z.boolean() }).nullable(),
});
export type EstadoComeco = z.infer<typeof estadoComecoSchema>;
export type CombinadoReal = NonNullable<EstadoComeco["combinado"]>;
