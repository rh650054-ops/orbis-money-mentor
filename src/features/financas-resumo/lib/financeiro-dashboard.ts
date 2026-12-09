/* Homologation build 46 (Rick, 05/12/2026): one rule for the Dashboard's "Financeiro" card.
   - Released to the Financial Core: revenue, costs and profit come from financeiro_mes (the same
     numbers as Finanças and the Relatório). Profit only when the server measured it (apurado).
   - Not released: the old daily numbers, but a month with any sale whose cost is unknown never
     shows a profit figure (an unknown cost is never zero).
   Build 47 homologation (Rick, 05/12 15:03): three results, never mixed — "Lucro apurado" (every
   real cost and expense confirmed), "Lucro estimado" (a cost calculated from his own history:
   server custo_automatico_de for the Core, costed days for the old path) and "Lucro não apurado"
   (nothing of his to calculate from). */
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { custosCore } from "./custos-core";

export interface DiaLegado { vendido: number; custo: number }
export interface LegadoMes { faturamento: number; custoMercadoria: number; transporte: number; alimentacao: number; outros: number; dias: DiaLegado[] }
export interface FinanceiroDashboard {
  faturamento: number;
  custos: number;
  /** null = not measured: never show a number */
  lucro: number | null;
  /** apurado = every real cost and expense confirmed; estimado = some cost from his history */
  tipo: "apurado" | "estimado" | "nao_apurado";
  /** what is missing when lucro is null (one short line) */
  falta: string | null;
}

const reais = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/** The estimated COST (never the sales value it was calculated over). */
const origem = (custo: number, fonte: "vendas" | "produtos" = "vendas") =>
  `${reais(custo)} de custo estimado ${fonte === "produtos" ? "pelos seus produtos" : "pelo seu histórico"}`;

export function financeiroDashboard(core: FinanceiroMes | null | undefined, legado: LegadoMes): FinanceiroDashboard {
  if (core) {
    const custos = custosCore(core).total;
    const base = { faturamento: core.faturamento, custos };
    const apurado = core.resultados ? core.resultados.apurado : null;
    if (apurado != null) return { ...base, lucro: apurado, tipo: "apurado", falta: null };
    const pend = core.despesas_pendentes.n > 0
      ? `${core.despesas_pendentes.n} ${core.despesas_pendentes.n === 1 ? "gasto" : "gastos"} do banco para conferir` : null;
    const estimado = core.resultados?.estimado.valor ?? null;
    if (estimado != null) {
      const a = core.custo_automatico;
      return { ...base, lucro: estimado, tipo: "estimado", falta: a ? origem(a.valor, a.fonte) : pend };
    }
    if (core.status === "sem_vendas") return { ...base, lucro: 0, tipo: "apurado", falta: null };
    const falta = core.faturamento_sem_custo > 0 ? `${reais(core.faturamento_sem_custo)} vendidos sem custo` : pend ?? "custos incompletos";
    return { ...base, lucro: null, tipo: "nao_apurado", falta };
  }
  const custos = legado.custoMercadoria + legado.transporte + legado.alimentacao + legado.outros;
  const semCusto = legado.dias.filter((d) => d.vendido > 0 && !(d.custo > 0)).reduce((s, d) => s + d.vendido, 0);
  if (semCusto > 0) {
    // the cost of days sold without one comes from his own costed days (cost ÷ sold): an estimate
    const comCusto = legado.dias.filter((d) => d.vendido > 0 && d.custo > 0);
    const vendidoCom = comCusto.reduce((s, d) => s + d.vendido, 0);
    const fator = vendidoCom >= 100 ? comCusto.reduce((s, d) => s + d.custo, 0) / vendidoCom : null;
    if (fator == null || fator >= 1) return { faturamento: legado.faturamento, custos, lucro: null, tipo: "nao_apurado", falta: `${reais(semCusto)} vendidos sem custo` };
    const total = custos + semCusto * fator;
    return { faturamento: legado.faturamento, custos: total, lucro: legado.faturamento - total, tipo: "estimado", falta: origem(semCusto * fator) };
  }
  return { faturamento: legado.faturamento, custos, lucro: legado.faturamento - custos, tipo: "apurado", falta: null };
}
