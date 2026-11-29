/* Shape of financeiro_mes() (VANT Financial Core, 29/11/2026), checked at the API boundary. */
import { z } from "zod";

const n = z.coerce.number();
export const financeiroMesSchema = z.object({
  mes: z.string().optional(),
  de: z.string().optional(),
  ate: z.string().optional(),
  status: z.enum(["sem_vendas", "sem_custos", "incompleto", "completo"]),
  faturamento: n,
  a_receber: n,
  cmv: n,
  faturamento_sem_custo: n,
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
  compras: z.object({ banco: n, manuais: n, total: n.optional() }).catch({ banco: 0, manuais: 0 }),
  // E5: bank expenses waiting for the seller (not counted until confirmed) and typed totals that do not match the bank
  despesas_pendentes: z.object({ n: n, a_confirmar: n }).catch({ n: 0, a_confirmar: 0 }),
});
export type FinanceiroMes = z.infer<typeof financeiroMesSchema>;
