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
  // 29/11 16:18 (Rick): one value on one line, never a range that takes the screen; the seal says what it is
  if (r.apurado != null) {
    return { titulo: r.apurado < 0 ? "Prejuízo apurado" : "Lucro apurado", texto: valor(Math.round(r.apurado)), cor: corDe(r.apurado),
      selo: "Calculado", nota: "com o custo de cada venda e todas as despesas" };
  }
  const e = r.estimado;
  if (e.valor != null) {
    const menos = e.minimo != null && e.minimo < e.valor ? Math.round(e.valor - e.minimo) : 0;
    const semCusto = (r.falta ?? []).find((x) => x.tipo === "vendas_sem_custo");
    const nota = [semCusto ? `${reais(semCusto.valor)} vendidos sem custo` : null, menos ? `pode ser até ${reais(menos)} menor` : null].filter(Boolean).join(" · ");
    // 30/11: "estimado" = a cost the seller informed by approximation (merchandise bought)
    const porCompra = f.status === "estimado" ? "custo estimado pelo gasto com mercadoria" : null;
    // 05/12 15:03: a cost calculated from his own history (custo_automatico_de) is said as such
    const a = f.custo_automatico;
    // the cost (valor), never the sales it was calculated over (sobre)
    const auto = a ? `${reais(Math.round(a.valor))} de custo estimado ${a.fonte === "produtos" ? "pelos seus produtos" : "pelo seu histórico"}${menos ? ` · pode ser até ${reais(menos)} menor` : ""}` : null;
    return { titulo: "Lucro estimado", texto: valor(Math.round(e.valor)), cor: COR.texto, selo: "Estimado", nota: auto || porCompra || nota || "falta confirmar um gasto" };
  }
  // 30/11: unknown cost is never a 100% margin: no profit, and what is missing
  const nota = f.faturamento_sem_custo > 0 ? `${reais(f.faturamento_sem_custo)} vendidos sem custo · cadastre o custo de um produto` : "informe o custo dos produtos para calcular";
  return { titulo: "Lucro não apurado", texto: "—", cor: COR.mute, selo: "Incompleto", nota };
}
