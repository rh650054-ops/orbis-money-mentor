import { z } from "zod";

const num = z.coerce.number().catch(0);

export const diaSchema = z.object({
  dia: z.string(),
  fez: num,
  dinheiro: num,
  caiu: z.coerce.number().nullable().catch(null),
  depois: num.default(0),
  pessoal: num.default(0),
  qtd: num.default(0),
  conferido: z.coerce.boolean().catch(false),
  // 02/01/2027 (20270102200000). Optional: the screen also works before that migration is live
  lancado: z.coerce.number().optional().catch(undefined),
  sem_forma: z.coerce.number().optional().catch(undefined),
  maq: z.coerce.number().optional().catch(undefined),
  maq_qtd: z.coerce.number().optional().catch(undefined),
});
export type DiaConc = z.infer<typeof diaSchema>;

/** One of the last entries the bank showed. */
export const entradaSchema = z.object({
  dia: z.string(),
  quando: z.string().nullable().catch(null),
  valor: num,
  maq: z.coerce.boolean().catch(false),
  nome: z.string().nullable().catch(null),
});
export type Entrada = z.infer<typeof entradaSchema>;

export const conciliacaoSchema = z.object({
  hoje: z.string(),
  tem_banco: z.coerce.boolean().catch(false),
  ultima_leitura: z.string().nullable().catch(null),
  dias: z.array(diaSchema).catch([]),
  ultimas: z.array(entradaSchema).optional().catch(undefined),
});
export type Conciliacao = z.infer<typeof conciliacaoSchema>;
