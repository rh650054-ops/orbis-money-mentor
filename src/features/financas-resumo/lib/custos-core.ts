/* Costs and expenses of the VANT Financial Core (Rick, 29/11/2026 17:27): ONE figure, the same in the
   Resumo and in the Relatório. Cost of what was sold (each sale's cost + the estimated cost of sales
   without one; purchases stay in stock) and the expenses by the Raio-X's own categories. Display only:
   every value is one the server already computed. */
import type { FinanceiroMes } from "../api/financeiro-mes-schema";

export interface LinhaCusto { chave: string; titulo: string; origem: string; valor: number }
export interface CustosCore { total: number; custoVendidos: number; cmvEstimado: number; linhas: LinhaCusto[] }

const inteiro = (v: number) => Math.round(v).toLocaleString("pt-BR");

export function custosCore(f: FinanceiroMes): CustosCore {
  const cmvEstimado = f.resultados?.estimado.cmv_estimado ?? 0;
  const custoVendidos = f.cmv + cmvEstimado;
  const despesas: LinhaCusto[] = f.despesas_categorias.length
    ? f.despesas_categorias.map((c) => ({ chave: `cat:${c.slug}`, titulo: c.rotulo, origem: c.slug.startsWith("anotado_") ? "anotado por você" : "Raio-X · do corre", valor: c.valor }))
    : [  // an older server: the three groups
        { chave: "transporte", titulo: "Transporte", origem: "anotado + banco, cada gasto uma vez", valor: f.despesas.transporte },
        { chave: "alimentacao", titulo: "Alimentação", origem: "anotado + banco, cada gasto uma vez", valor: f.despesas.alimentacao },
        { chave: "outros", titulo: "Outras despesas operacionais", origem: "anotado + banco, cada gasto uma vez", valor: f.despesas.outros },
      ].filter((l) => l.valor > 0);
  return {
    total: custoVendidos + f.despesas_operacionais,
    custoVendidos,
    cmvEstimado,
    linhas: [
      { chave: "cmv", titulo: "Custo dos vendidos", origem: cmvEstimado > 0 ? `custo de cada venda + R$ ${inteiro(cmvEstimado)} estimado` : "custo de cada venda", valor: custoVendidos },
      ...despesas,
    ],
  };
}
