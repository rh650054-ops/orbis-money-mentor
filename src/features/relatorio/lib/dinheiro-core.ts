/* E8 (Rick, 29/11/2026): the Relatório money card, read from the VANT Financial Core, in the
   approved order, each value with where it comes from. Only display: every number is one the
   server already computed (E4–E7); nothing is recalculated here except sums of those numbers. */
import type { FinanceiroMes } from "@/features/financas-resumo";

export type Selo = "Calculado" | "Estimado" | "Incompleto";
export interface LinhaCore { chave: string; titulo: string; origem: string; valor: number | null; faixa?: [number, number]; sub?: boolean }
export interface DinheiroCore { caiu: number; lucro: { selo: Selo; valor: number | null; faixa: [number, number] | null }; linhas: LinhaCore[] }

const pct = (v: number, base: number) => Math.round((100 * v) / base);

export function dinheiroCore(f: FinanceiroMes, caiuSemCore: number): DinheiroCore {
  const r = f.resultados;
  const caiu = r?.caixa.recebido ?? caiuSemCore;
  const cmvEst = r?.estimado.cmv_estimado ?? 0;
  const custoVendidos = f.cmv + cmvEst;
  const custos = custoVendidos + f.despesas_operacionais;
  const perdas = f.calotes?.perdas ?? 0;
  const recuperado = f.calotes?.recuperado ?? 0;
  const apurado = r?.apurado ?? null;
  const est = r?.estimado.valor ?? null;
  const lucro: DinheiroCore["lucro"] = apurado != null ? { selo: "Calculado", valor: apurado, faixa: null }
    : est != null ? { selo: "Estimado", valor: est, faixa: null }  // 29/11 16:18: one value, never a range across the screen
    : { selo: "Incompleto", valor: null, faixa: null };
  const compras = f.compras.total ?? f.compras.banco + f.compras.manuais;
  const margem: LinhaCore = f.faturamento > 0 && lucro.valor != null
    ? lucro.faixa ? { chave: "margem", titulo: "Margem", origem: "estimada · do que vendeu virou lucro", valor: null, faixa: [pct(lucro.faixa[0], f.faturamento), pct(lucro.faixa[1], f.faturamento)] }
      : { chave: "margem", titulo: "Margem", origem: lucro.selo === "Calculado" ? "do que vendeu virou lucro" : "estimada · do que vendeu virou lucro", valor: pct(lucro.valor, f.faturamento) }
    : { chave: "margem", titulo: "Margem", origem: "sem lucro para comparar", valor: null };
  return {
    caiu,
    lucro,
    linhas: [
      { chave: "vendeu", titulo: "Vendeu", origem: "vendas do DEFCON", valor: f.faturamento },
      { chave: "caiu", titulo: "Caiu no bolso", origem: r ? "Pix, dinheiro e cartão + recebidos depois" : "Pix + dinheiro + cartão", valor: caiu },
      { chave: "receber", titulo: "A receber", origem: "pendente: ainda pode cair, não é calote", valor: f.a_receber },
      { chave: "calotes", titulo: "Calotes confirmados", origem: recuperado > 0 ? `você marcou "não vai pagar" · R$ ${recuperado.toLocaleString("pt-BR")} recuperado depois` : `você marcou "não vai pagar"`, valor: perdas },
      { chave: "custos", titulo: "Custos e despesas", origem: "soma das linhas abaixo", valor: custos },
      { chave: "cmv", titulo: "Custo dos vendidos", origem: cmvEst > 0 ? `custo de cada venda + R$ ${Math.round(cmvEst).toLocaleString("pt-BR")} estimado` : "custo de cada venda", valor: custoVendidos, sub: true },
      // expenses by the Raio-X's own categories; an older server falls back to the three groups
      ...(f.despesas_categorias.length
        ? f.despesas_categorias.map((c) => ({ chave: `cat:${c.slug}`, titulo: c.rotulo, origem: c.slug.startsWith("anotado_") ? "anotado por você" : "Raio-X · do corre", valor: c.valor, sub: true }))
        : [
            { chave: "transporte", titulo: "Transporte", origem: "anotado + banco, cada gasto uma vez", valor: f.despesas.transporte, sub: true },
            { chave: "alimentacao", titulo: "Alimentação", origem: "anotado + banco, cada gasto uma vez", valor: f.despesas.alimentacao, sub: true },
            { chave: "outros", titulo: "Outras despesas operacionais", origem: "anotado + banco, cada gasto uma vez", valor: f.despesas.outros, sub: true },
          ]),
      margem,
      { chave: "compras", titulo: "Compras de mercadoria", origem: "viram estoque · não saem do lucro", valor: compras },
      { chave: "caixa", titulo: "Resultado de caixa", origem: "entrou − saiu · não é lucro", valor: r?.caixa.valor ?? null },
    ],
  };
}
