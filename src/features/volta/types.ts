import { z } from "zod";

/* What volta_estado() returns. null = switched off, not a subscriber or never sold. Days are Brasília days. */
export const voltaSchema = z.object({
  hoje: z.string(),
  /** last day with a sale */
  ultima: z.string(),
  /** working days without a sale, today included; a day off never counts */
  parado: z.number(),
  /** "dei uma parada": VANT stays quiet until the next sale */
  parada: z.boolean(),
  volta: z.object({ dia: z.string(), hora: z.number() }).nullable(),
  hora: z.number(),
  terceiro: z.string().nullable(),
  setimo: z.string().nullable(),
  dias: z.array(z.string()),
  ligado: z.boolean(),
  tem_aviso: z.boolean(),
  chave: z.string().nullable(),
  lugar: z.number().nullable(),
  melhor_dia: z.object({ dia: z.number(), valor: z.number() }).nullable(),
  melhor_hora: z.number().nullable(),
  mercadoria: z.object({ unidades: z.number(), valor: z.number(), nome: z.string().nullable() }).nullable(),
});
export type Volta = z.infer<typeof voltaSchema>;
