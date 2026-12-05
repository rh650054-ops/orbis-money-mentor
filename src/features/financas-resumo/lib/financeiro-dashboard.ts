/* Homologation build 46 (Rick, 05/12/2026): one rule for the Dashboard's "Financeiro" card.
   - Released to the Financial Core: revenue, costs and profit come from financeiro_mes (the same
     numbers as Finanças and the Relatório). Profit only when the server measured it (apurado).
   - Not released: the old daily numbers, but a month with any sale whose cost is unknown never
     shows a profit figure (an unknown cost is never zero).
   Build 47 (05/12): sales without a cost get it from the seller's own costs (server
   custo_automatico_de for the Core; costed days for the old path). "Lucro não apurado" only when
   there is no cost of his at all to compute from. */
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { custosCore } from "./custos-core";

export interface DiaLegado { vendido: number; custo: number }
export interface LegadoMes { faturamento: number; custoMercadoria: number; transporte: number; alimentacao: number; outros: number; dias: DiaLegado[] }
export interface FinanceiroDashboard {
  faturamento: number;
  custos: number;
  /** null = not measured: never show a number */
  lucro: number | null;
  /** what is missing when lucro is null (one short line) */
  falta: string | null;
}

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

export function financeiroDashboard(core: FinanceiroMes | null | undefined, legado: LegadoMes): FinanceiroDashboard {
  if (core) {
    const custos = custosCore(core).total;
    const apurado = core.resultados ? core.resultados.apurado : null;
    if (apurado != null) return { faturamento: core.faturamento, custos, lucro: apurado, falta: null };
    // every cost known (some automatically) but a bank expense still to confirm: the profit, not a blank
    const estimado = core.resultados?.estimado.valor ?? null;
    if (estimado != null && core.faturamento_sem_custo === 0) return { faturamento: core.faturamento, custos, lucro: estimado, falta: null };
    const falta = core.faturamento_sem_custo > 0
      ? `${reais(core.faturamento_sem_custo)} vendidos sem custo`
      : core.despesas_pendentes.n > 0
        ? `${core.despesas_pendentes.n} ${core.despesas_pendentes.n === 1 ? "gasto" : "gastos"} do banco para conferir`
        : core.status === "sem_vendas" ? null : "custos incompletos";
    return { faturamento: core.faturamento, custos, lucro: core.status === "sem_vendas" ? 0 : null, falta };
  }
  const custos = legado.custoMercadoria + legado.transporte + legado.alimentacao + legado.outros;
  const semCusto = legado.dias.filter((d) => d.vendido > 0 && !(d.custo > 0)).reduce((s, d) => s + d.vendido, 0);
  if (semCusto > 0) {
    // build 47: the cost of days sold without one comes from his own costed days (cost ÷ sold)
    const comCusto = legado.dias.filter((d) => d.vendido > 0 && d.custo > 0);
    const vendidoCom = comCusto.reduce((s, d) => s + d.vendido, 0);
    const fator = vendidoCom >= 100 ? comCusto.reduce((s, d) => s + d.custo, 0) / vendidoCom : null;
    if (fator == null || fator >= 1) return { faturamento: legado.faturamento, custos, lucro: null, falta: `${reais(semCusto)} vendidos sem custo` };
    const total = custos + semCusto * fator;
    return { faturamento: legado.faturamento, custos: total, lucro: legado.faturamento - total, falta: null };
  }
  return { faturamento: legado.faturamento, custos, lucro: legado.faturamento - custos, falta: null };
}
