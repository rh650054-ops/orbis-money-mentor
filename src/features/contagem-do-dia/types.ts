/* Shape of mercadoria_contagem_do_dia() and mercadoria_contagens_recentes() (02/01/2027). */
import { z } from "zod";

const n = z.coerce.number();

export const itemDoDiaSchema = z.object({
  product_id: z.string(),
  variant_id: z.string().nullable(),
  nome: z.string(),
  levou: n,
  /** units the sales were booked to this flavour: a guess until the count */
  vendidas: n,
  preco: n.nullable().catch(null),
});
export type ItemDoDia = z.infer<typeof itemDoDiaSchema>;

const itemContadoSchema = z.object({ product_id: z.string(), variant_id: z.string().nullable(), levou: n, voltou: n });
export type ItemContado = z.infer<typeof itemContadoSchema>;

export const motivoSchema = z.enum(["brinde_perda", "venda_esquecida", "nao_sei"]);
export type Motivo = z.infer<typeof motivoSchema>;

export const contagemDoDiaSchema = z.object({
  dia: z.string(),
  itens: z.array(itemDoDiaSchema),
  lancadas: n,
  contagem: z.object({ itens: z.array(itemContadoSchema), motivo: motivoSchema.nullable() }).nullable(),
});
export type ContagemDoDia = z.infer<typeof contagemDoDiaSchema>;

export const recentesSchema = z.object({
  pendente: z.string().nullable(),
  dias: z.array(z.object({ dia: z.string(), itens: z.array(itemContadoSchema) })),
});
export type ContagensRecentes = z.infer<typeof recentesSchema>;
