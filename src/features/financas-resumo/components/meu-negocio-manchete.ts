/* E6 (Rick, 29/11/2026): what the Meu negócio headline says. Three results, never mixed:
   measured profit only when nothing is missing; otherwise the estimate, said as an estimate, with
   what is missing; with no base to estimate, no number at all. An older server (no "resultados")
   keeps the Entrega 2 headline. */
import type { FinanceiroMes } from "../api/financeiro-mes-schema";
import { COR, reais } from "./pecas";

export interface Manchete { titulo: string; texto: string; cor: string; selo: string | null; nota: string }

const falta = (f: FinanceiroMes) =>
  (f.resultados?.falta ?? []).map((x) =>
    x.tipo === "vendas_sem_custo"
      ? `${reais(x.valor)} vendidos sem custo${x.como === "sem base para estimar" ? "" : " (custo estimado pela margem das outras vendas)"}`
      : `${x.n} ${x.n === 1 ? "gasto" : "gastos"} do banco para conferir (${reais(x.valor)})`).join(" · ");

const valor = (v: number) => (v < 0 ? `− ${reais(Math.abs(v))}` : reais(v));
const corDe = (v: number) => (v < 0 ? COR.vermelho : v > 0 ? COR.verde : COR.texto);

export function manchete(f: FinanceiroMes, leituraAntiga: { selo: string | null; nota: string }): Manchete {
  const r = f.resultados;
  if (!r) {
    const semCusto = f.status === "sem_custos";
    const parcial = f.status === "incompleto" || (f.status === "completo" && f.despesas_pendentes.n > 0);
    const prejuizo = !semCusto && f.lucro_operacional < 0;
    return {
      titulo: parcial ? "Lucro ainda não apurado" : prejuizo ? "Prejuízo operacional" : "Lucro operacional",
      texto: semCusto ? "—" : parcial ? `até ${reais(f.lucro_operacional)}` : valor(f.lucro_operacional),
      cor: semCusto ? COR.mute : parcial ? COR.sub : corDe(f.lucro_operacional), ...leituraAntiga,
    };
  }
  if (r.apurado != null) {
    return { titulo: r.apurado < 0 ? "Prejuízo operacional" : "Lucro operacional", texto: valor(r.apurado), cor: corDe(r.apurado),
      selo: null, nota: "apurado: custo de cada venda e todas as despesas conhecidos" };
  }
  const e = r.estimado;
  if (e.valor != null) {
    const faixa = e.minimo != null && e.minimo < e.valor ? `${valor(e.minimo)} a ${valor(e.valor)}` : valor(e.valor);
    return { titulo: "Lucro estimado", texto: faixa, cor: COR.sub, selo: "Estimado", nota: `Ainda falta: ${falta(f)}.` };
  }
  return { titulo: "Lucro ainda não apurado", texto: "—", cor: COR.mute, selo: "Incompleto", nota: `Sem base para estimar: ${falta(f)}.` };
}
