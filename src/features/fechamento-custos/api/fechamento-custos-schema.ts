/* Shape of fechamento_custos_do_dia() / fechamento_custos_salvar() (30/11/2026), checked at the API boundary. */
import { z } from "zod";

const n = z.coerce.number();
const nn = z.coerce.number().nullable().optional().transform((v) => v ?? null);

export const itemCustoSchema = z.object({
  product_id: z.string(),
  nome: z.string(),
  levou: nn,
  vendidas_com_produto: n,
  custo_unitario: nn,
  origem_custo: z.string().nullable().optional(),
  confirmado: z.object({ sobraram: nn, perdas: n, vendidas: n, complemento: n, valor: n }).nullable().optional().transform((v) => v ?? null),
});

export const fechamentoCustosSchema = z.object({
  dia: z.string(),
  cmv_vendas: n,
  cmv_fechamento: n,
  vendas_sem_produto: z.object({ n: n, valor: n }),
  precisa_perguntar: z.boolean(),
  tem_carga: z.boolean(),
  itens: z.array(itemCustoSchema),
  custo_manual: nn,
  gasto_mercadoria: nn,
  total: n,
  // 30/11 (revisão): one method per day, whether every sale has a known cost, and the day's seal
  vendas_produto_sem_custo: n.optional().default(0),
  metodo: z.enum(["quantidade", "custo_manual", "gasto_mercadoria"]).nullable().optional().transform((v) => v ?? null),
  todos_informados: z.boolean().optional().default(false),
  coberto: z.boolean().optional().default(false),
  selo: z.enum(["calculado", "estimado", "incompleto"]).optional().default("incompleto"),
});

export type ItemCusto = z.infer<typeof itemCustoSchema>;
export type FechamentoCustos = z.infer<typeof fechamentoCustosSchema>;
