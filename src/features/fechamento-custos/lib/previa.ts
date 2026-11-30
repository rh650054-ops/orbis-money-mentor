/* The close's cost, computed the same way the server does (fechamento_custos_salvar), so the
   total on the screen is what will be saved. Only the lines the seller answered are sent: an
   unanswered line is never assumed sold (the day stays "incompleto"). */
import type { FechamentoCustos, ItemCusto } from "../api/fechamento-custos-schema";

export interface Respostas {
  /** Carga do dia: how many are left, and lost or given away (not sold) */
  sobraram: Record<string, number>;
  perdas: Record<string, number>;
  /** without a Carga: how many were sold in all */
  vendidas: Record<string, number>;
  /** a manual cost of what was sold (null = not answered) */
  manual: number | null;
  /** the merchandise bought, as an estimate (null = not answered) */
  gasto: number | null;
}

export const semRespostas = (): Respostas => ({ sobraram: {}, perdas: {}, vendidas: {}, manual: null, gasto: null });

const r2 = (v: number) => Math.round(v * 100) / 100;

/** What the seller sees on the line before answering: what is left if nothing was sold by value. */
export function sobrouSugerido(it: ItemCusto): number {
  if (it.confirmado?.sobraram != null) return it.confirmado.sobraram;
  return Math.max(0, (it.levou ?? 0) - it.vendidas_com_produto);
}

export function vendidasDe(it: ItemCusto, r: Respostas): number | null {
  if (it.levou != null) {
    const s = r.sobraram[it.product_id] ?? it.confirmado?.sobraram;
    if (s == null) return null;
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
  const itens = e.itens.reduce((t, it) => t + complementoDe(it, r), 0);
  const manual = r.manual ?? e.custo_manual ?? 0;
  const gasto = r.gasto ?? e.gasto_mercadoria ?? 0;
  return r2(e.cmv_vendas + itens + manual + gasto);
}

/** The arguments of fechamento_custos_salvar: only what was answered. */
export function paraSalvar(e: FechamentoCustos, r: Respostas) {
  type Item = { product_id: string; sobraram?: number; perdas?: number; vendidas?: number };
  const itens = e.itens.flatMap((it): Item[] => {
    const id = it.product_id;
    if (it.levou != null) {
      if (r.sobraram[id] == null && r.perdas[id] == null) return [];
      return [{ product_id: id, sobraram: r.sobraram[id] ?? it.confirmado?.sobraram ?? sobrouSugerido(it), perdas: r.perdas[id] ?? it.confirmado?.perdas ?? 0 }];
    }
    return r.vendidas[id] == null ? [] : [{ product_id: id, vendidas: r.vendidas[id] }];
  });
  return { p_dia: e.dia, p_itens: itens, p_custo_manual: r.manual, p_gasto_mercadoria: r.gasto };
}

export const respondeu = (r: Respostas) =>
  Object.keys(r.sobraram).length + Object.keys(r.perdas).length + Object.keys(r.vendidas).length > 0 || r.manual != null || r.gasto != null;
