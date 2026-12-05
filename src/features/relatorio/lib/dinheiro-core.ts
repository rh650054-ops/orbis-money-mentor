/* E8 (Rick, 29/11/2026): the Relatório money card, read from the VANT Financial Core, in the
   approved order, each value with where it comes from. Only display: every number is one the
   server already computed (E4–E7); nothing is recalculated here except sums of those numbers. */
import { custosCore, type FinanceiroMes } from "@/features/financas-resumo";

export type Selo = "Calculado" | "Estimado" | "Incompleto";
export interface LinhaCore { chave: string; titulo: string; origem: string; valor: number | null; faixa?: [number, number]; sub?: boolean }
export interface DinheiroCore { caiu: number; lucro: { selo: Selo; valor: number | null; faixa: [number, number] | null }; linhas: LinhaCore[] }

const pct = (v: number, base: number) => Math.round((100 * v) / base);
const reaisInteiro = (v: number) => `R$ ${Math.round(v).toLocaleString("pt-BR")}`;

export function dinheiroCore(f: FinanceiroMes, caiuSemCore: number): DinheiroCore {
  const r = f.resultados;
  const caiu = r?.caixa.recebido ?? caiuSemCore;
  const cc = custosCore(f);  // the same costs and categories the Resumo shows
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
      { chave: "vendeu", titulo: "Vendeu", origem: f.vendas_banco > 0 ? `vendas registradas + ${reaisInteiro(f.vendas_banco)} achadas no banco` : "vendas registradas (DEFCON, Quick e Vender)", valor: f.faturamento },
      { chave: "caiu", titulo: "Caiu no bolso", origem: r ? "Pix, dinheiro e cartão + recebidos depois" : "Pix + dinheiro + cartão", valor: caiu },
      { chave: "receber", titulo: "A receber", origem: "pendente: ainda pode cair, não é calote", valor: f.a_receber },
      { chave: "calotes", titulo: "Calotes confirmados", origem: recuperado > 0 ? `você marcou "não vai pagar" · R$ ${recuperado.toLocaleString("pt-BR")} recuperado depois` : `você marcou "não vai pagar"`, valor: perdas },
      { chave: "custos", titulo: "Custos e despesas", origem: "soma das linhas abaixo", valor: cc.total },
      ...cc.linhas.map((l) => ({ ...l, sub: true })),
      margem,
      { chave: "compras", titulo: "Compras de mercadoria", origem: `viram estoque · R$ ${Math.round(f.estoque).toLocaleString("pt-BR")} em estoque`, valor: compras },
      { chave: "caixa", titulo: "Resultado de caixa", origem: "entrou − saiu · não é lucro", valor: r?.caixa.valor ?? null },
    ],
  };
}
