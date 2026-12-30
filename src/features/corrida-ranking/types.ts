import { z } from "zod";

/* What ranking_corrida() returns: the place of the last closing, the place now and who is in between.
   Same names, photos and totals the ranking screen shows. */
export const corridaSchema = z.object({
  antes: z.number().int().positive(),
  depois: z.number().int().positive(),
  total: z.coerce.number(),
  sem_hoje: z.coerce.number(),
  nome: z.string().nullish(),
  foto: z.string().nullish(),
  verificado: z.boolean().nullish(),
  /** `visto`: last time seen in the DEFCON, the "ativo há 2h" of the ranking */
  pessoas: z.array(z.object({ lugar: z.number().int(), nome: z.string().nullish(), foto: z.string().nullish(), total: z.coerce.number(), verificado: z.boolean().nullish(), visto: z.string().nullish() })),
});
export type Corrida = z.infer<typeof corridaSchema>;
export type PessoaNaCorrida = Corrida["pessoas"][number];
