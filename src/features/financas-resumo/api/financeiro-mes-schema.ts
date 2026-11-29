/* Shape of financeiro_mes() (VANT Financial Core, 29/11/2026), checked at the API boundary. */
import { z } from "zod";

const n = z.coerce.number();
export const financeiroMesSchema = z.object({
  mes: z.string(),
  status: z.enum(["sem_vendas", "sem_custos", "incompleto", "completo"]),
  faturamento: n,
  a_receber: n,
  cmv: n,
  faturamento_sem_custo: n,
  sem_custo: z.object({ sem_produto: n, produto_sem_custo: n }),
  despesas_operacionais: n,
  despesas_banco_nao_somadas: n,
  lucro_bruto: n,
  lucro_operacional: n,
  margem: n.nullable(),
  margem_vendas_com_custo: n.nullable(),
  dias_com_venda: n,
  estoque: n,
  produtos: z.object({ ativos: n, com_custo: n }),
  divergencia: z.object({ dias: n, total_dias_salvos: n }),
});
export type FinanceiroMes = z.infer<typeof financeiroMesSchema>;
