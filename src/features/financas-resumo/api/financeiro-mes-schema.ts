/* Shape of financeiro_mes() (VANT Financial Core, 29/11/2026), checked at the API boundary. */
import { z } from "zod";

const n = z.coerce.number();
export const financeiroMesSchema = z.object({
  mes: z.string().optional(),
  de: z.string().optional(),
  ate: z.string().optional(),
  // 30/11: "estimado" = the cost of the period informed by approximation (merchandise bought)
  status: z.enum(["sem_vendas", "sem_custos", "incompleto", "estimado", "completo"]),
  faturamento: n,
  a_receber: n,
  cmv: n,
  faturamento_sem_custo: n,
  // 05/12 (build 46): sales found by the bank (reconciled), inside faturamento, cost unknown; absent on an older server
  vendas_banco: n.optional().catch(0).default(0),
  // build 47+: which of the three results, and the cost estimated from the seller's own history
  lucro_status: z.enum(["apurado", "estimado", "nao_apurado"]).optional().catch(undefined),
  custo_automatico: z.object({ valor: z.coerce.number(), sobre: z.coerce.number(), fonte: z.enum(["vendas", "produtos"]).catch("vendas") }).nullish().catch(null),
  sem_custo: z.object({ sem_produto: n, produto_sem_custo: n }),
  despesas_operacionais: n,
  // 29/11 (Entrega 2): operating expenses split; absent on an older server
  despesas: z.object({ transporte: n, alimentacao: n, outros: n }).catch({ transporte: 0, alimentacao: 0, outros: 0 }),
  despesas_banco_nao_somadas: n,
  lucro_bruto: n,
  lucro_operacional: n,
  margem: n.nullable(),
  margem_vendas_com_custo: n.nullable(),
  dias_com_venda: n,
  estoque: n,
  produtos: z.object({ ativos: n, com_custo: n }),
  divergencia: z.object({ dias: n, total_dias_salvos: n }),
  // E5: purchases deduplicated across Mercado, typed and bank (total = each purchase once)
  compras: z.object({ banco: n, manuais: n, total: n.optional(), registradas: n.optional() }).catch({ banco: 0, manuais: 0 }),
  // the expenses counted, by the Raio-X's own categories (absent on an older server)
  despesas_categorias: z.array(z.object({ slug: z.string(), rotulo: z.string(), valor: n })).catch([]).default([]),
  // E7: confirmed losses and reversals of the period (absent on an older server)
  calotes: z.object({ perdas: n, recuperado: n }).nullable().optional().catch(null),
  // E5: bank expenses waiting for the seller (not counted until confirmed) and typed totals that do not match the bank
  despesas_pendentes: z.object({ n: n, a_confirmar: n }).catch({ n: 0, a_confirmar: 0 }),
  // E6: measured profit (null when anything is missing), estimate and cash result; absent on an older server
  resultados: z.object({
    apurado: n.nullable(),
    estimado: z.object({ valor: n.nullable(), minimo: n.nullable(), cmv_estimado: n.nullable() }),
    falta: z.array(z.object({ tipo: z.string(), valor: n, n: n.optional().catch(0).default(0), como: z.string().optional() })),
    caixa: z.object({ recebido: n, despesas: n, compras: n, valor: n, pendente: n, status: z.string() }),
  }).nullable().optional().catch(null),
});
export type FinanceiroMes = z.infer<typeof financeiroMesSchema>;
