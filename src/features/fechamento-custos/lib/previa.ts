/* The close's cost, computed the same way the server does (fechamento_custos_salvar), so the
   total on the screen is what will be saved. One method per day (quantities, a manual cost or
   the merchandise bought), never two at once. Only what the seller answered is sent: an
   unanswered line is never assumed sold (the day stays "incompleto"). */
import type { FechamentoCustos, ItemCusto } from "../api/fechamento-custos-schema";

export type Metodo = "quantidade" | "custo_manual" | "gasto_mercadoria";

export interface Respostas {
  metodo: Metodo | null;
  /** Carga do dia: how many are left, and lost or given away (not sold, not in the cost) */
  sobraram: Record<string, number>;
  perdas: Record<string, number>;
  /** without a Carga: how many were sold in all, and "those were all the products" */
  vendidas: Record<string, number>;
  todos: boolean | null;
  /** the manual cost or the merchandise bought (null = not answered) */
  valor: number | null;
}

export const semRespostas = (): Respostas => ({ metodo: null, sobraram: {}, perdas: {}, vendidas: {}, todos: null, valor: null });

const r2 = (v: number) => Math.round(v * 100) / 100;

/** The method on screen: the one just chosen, else the saved one, else quantities when there is a Carga. */
export function metodoDe(e: FechamentoCustos, r: Respostas): Metodo | null {
  return r.metodo ?? e.metodo ?? (e.tem_carga ? "quantidade" : null);
}

/** What the line shows before an answer: what is left if nothing was sold by value. */
export function sobrouSugerido(it: ItemCusto): number {
  if (it.confirmado?.sobraram != null) return it.confirmado.sobraram;
  return Math.max(0, (it.levou ?? 0) - it.vendidas_com_produto);
}

export const respondido = (it: ItemCusto, r: Respostas) =>
  it.levou != null ? r.sobraram[it.product_id] != null || r.perdas[it.product_id] != null || it.confirmado != null
    : r.vendidas[it.product_id] != null || it.confirmado != null;

export function vendidasDe(it: ItemCusto, r: Respostas): number | null {
  if (!respondido(it, r)) return null;
  if (it.levou != null) {
    const s = r.sobraram[it.product_id] ?? it.confirmado?.sobraram ?? sobrouSugerido(it);
    const p = r.perdas[it.product_id] ?? it.confirmado?.perdas ?? 0;
    return Math.max(0, it.levou - s - p);
  }
  return r.vendidas[it.product_id] ?? it.confirmado?.vendidas ?? null;
}

/** The complement of one line: only the units the sales did not cost already. */
export function complementoDe(it: ItemCusto, r: Respostas): number {
  const v = vendidasDe(it, r);
  if (v == null) return 0;
  return r2(Math.max(0, v - it.vendidas_com_produto) * (it.custo_unitario ?? 0));
}

export function previaTotal(e: FechamentoCustos, r: Respostas): number {
  const m = metodoDe(e, r);
  if (m === "quantidade") return r2(e.cmv_vendas + e.itens.reduce((t, it) => t + complementoDe(it, r), 0));
  if (m === "custo_manual") return r2(e.cmv_vendas + (r.valor ?? (r.metodo ? 0 : e.custo_manual ?? 0)));
  if (m === "gasto_mercadoria") return r2(e.cmv_vendas + (r.valor ?? (r.metodo ? 0 : e.gasto_mercadoria ?? 0)));
  return e.total;
}

/** Carga lines still without an answer (the day is not covered until all are answered). */
export const faltamResponder = (e: FechamentoCustos, r: Respostas) =>
  e.precisa_perguntar && metodoDe(e, r) === "quantidade" && e.tem_carga ? e.itens.filter((it) => it.levou != null && !respondido(it, r)) : [];

type Item = { product_id: string; sobraram?: number; perdas?: number; vendidas?: number };

/** The arguments of fechamento_custos_salvar; null when the seller answered nothing. */
export function paraSalvar(e: FechamentoCustos, r: Respostas) {
  const m = metodoDe(e, r);
  if (!m || !respondeu(r)) return null;
  if (m !== "quantidade") {
    // switching method without a value changes nothing (never wipes the other answers by accident)
    if (r.valor == null || (r.valor <= 0 && !(m === "custo_manual" ? e.custo_manual : e.gasto_mercadoria))) return null;
    return { p_dia: e.dia, p_metodo: m, p_itens: [] as Item[], p_todos: false, p_valor: r.valor };
  }
  const itens = e.itens.flatMap((it): Item[] => {
    if (!respondido(it, r)) return [];
    const id = it.product_id;
    if (it.levou != null) return [{ product_id: id, sobraram: r.sobraram[id] ?? it.confirmado?.sobraram ?? sobrouSugerido(it), perdas: r.perdas[id] ?? it.confirmado?.perdas ?? 0 }];
    return [{ product_id: id, vendidas: r.vendidas[id] ?? it.confirmado?.vendidas ?? 0 }];
  });
  return { p_dia: e.dia, p_metodo: m, p_itens: itens, p_todos: r.todos ?? e.todos_informados, p_valor: null as number | null };
}

export const respondeu = (r: Respostas) =>
  r.metodo != null || Object.keys(r.sobraram).length + Object.keys(r.perdas).length + Object.keys(r.vendidas).length > 0 || r.todos != null || r.valor != null;

/** Every sale of the day has a known cost with the answers on screen: only then a profit is shown
 *  (an unknown cost is never zero). Same coverage rule as the server (fechamento_cobertura_dia). */
export function cobertoNaPrevia(e: FechamentoCustos, r: Respostas): boolean {
  if (!e.precisa_perguntar) return true;
  const m = metodoDe(e, r);
  if (m === "quantidade") return e.tem_carga ? faltamResponder(e, r).length === 0 : (r.todos ?? e.todos_informados);
  if (m === "custo_manual") return (r.valor ?? (r.metodo ? null : e.custo_manual) ?? 0) > 0;
  if (m === "gasto_mercadoria") return (r.valor ?? (r.metodo ? null : e.gasto_mercadoria) ?? 0) > 0;
  return e.coberto;
}
