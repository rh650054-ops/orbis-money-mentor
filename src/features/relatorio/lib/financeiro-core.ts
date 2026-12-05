import type { FinanceiroMes } from "@/features/financas-resumo";
import type { Relatorio } from "../types";

/** VANT Financial Core (Entrega 2, 29/11/2026), released accounts only. The costs of the report
 *  come from the core: "mercadoria" is the CMV (cost frozen at each sale), transport, food and
 *  others are the operating expenses. Purchases of merchandise are stock and cash, never a cost
 *  again (they used to enter via the day cost or the bank). "Vendeu" is the DEFCON sales; what fell and what is
 *  still to receive stay as reconciled with the bank.
 *  Same swap in the current and the previous period, so the comparison keeps one rule. */
export function comFinanceiroCore(rel: Relatorio, atual: FinanceiroMes | null | undefined, anterior: FinanceiroMes | null | undefined): Relatorio {
  const troca = (b: Relatorio["atual"], f: FinanceiroMes | null | undefined): Relatorio["atual"] => {
    if (!f) return b;
    const { transporte, alimentacao, outros } = f.despesas;
    const gastos = Math.round((f.cmv + transporte + alimentacao + outros) * 100) / 100;
    // "Vendeu" = the DEFCON sales (the previous period keeps the same rule for the comparison)
    return { ...b, dinheiro: { ...b.dinheiro, vendeu: f.faturamento, mercadoria: f.cmv, transporte, alimentacao, outros, gastos, sobrou: b.dinheiro.caiu - gastos } };
  };
  return { ...rel, atual: troca(rel.atual, atual), anterior: troca(rel.anterior, anterior) };
}

/** What the report says when part of the cost is unknown (never shown as a measured result). */
export function avisoApuracao(f: FinanceiroMes | null | undefined): string | null {
  if (!f || f.status === "sem_vendas") return null;
  if (f.status === "completo") return f.despesas_pendentes.n > 0 ? `não apurado: ${f.despesas_pendentes.n} ${f.despesas_pendentes.n === 1 ? "gasto" : "gastos"} do banco para conferir` : null;
  if (f.custo_automatico) return `lucro estimado: custo de ${f.custo_automatico.sobre.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 })} estimado ${f.custo_automatico.fonte === "produtos" ? "pelos seus produtos" : "pelo seu histórico"}`;
  if (f.status === "estimado") return "estimado: custo pelo gasto com mercadoria";
  const valor = f.faturamento_sem_custo.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
  return `não apurado: ${valor} vendidos sem custo`;
}
