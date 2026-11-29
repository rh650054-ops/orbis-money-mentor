import type { FinanceiroMes } from "@/features/financas-resumo";
import type { Relatorio } from "../types";

/** VANT Financial Core (Entrega 2, 29/11/2026), released accounts only. The costs of the report
 *  come from the core: "mercadoria" is the CMV (cost frozen at each sale), transport, food and
 *  others are the operating expenses. Purchases of merchandise are stock and cash, never a cost
 *  again (they used to enter via the day cost or the bank). Revenue and what fell stay as they are.
 *  Same swap in the current and the previous period, so the comparison keeps one rule. */
export function comFinanceiroCore(rel: Relatorio, atual: FinanceiroMes | null | undefined, anterior: FinanceiroMes | null | undefined): Relatorio {
  const troca = (b: Relatorio["atual"], f: FinanceiroMes | null | undefined): Relatorio["atual"] => {
    if (!f) return b;
    const { transporte, alimentacao, outros } = f.despesas;
    const gastos = Math.round((f.cmv + transporte + alimentacao + outros) * 100) / 100;
    return { ...b, dinheiro: { ...b.dinheiro, mercadoria: f.cmv, transporte, alimentacao, outros, gastos, sobrou: b.dinheiro.caiu - gastos } };
  };
  return { ...rel, atual: troca(rel.atual, atual), anterior: troca(rel.anterior, anterior) };
}

/** What the report says when part of the cost is unknown (never shown as a measured result). */
export function avisoApuracao(f: FinanceiroMes | null | undefined): string | null {
  if (!f || f.status === "completo" || f.status === "sem_vendas") return null;
  const valor = f.faturamento_sem_custo.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  return `não apurado: ${valor} vendidos sem custo`;
}
