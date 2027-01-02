/* The count at the end of the day: pure math, the same the server does (20270102160000). */
import type { ContagemDoDia, ContagensRecentes, ItemContado, ItemDoDia } from "../types";

export const chaveDe = (i: { product_id: string; variant_id: string | null }) => `${i.product_id}:${i.variant_id ?? ""}`;

/** What he typed: how many came back, and the load when he took more during the day. null = not counted yet. */
export type Respostas = Record<string, { voltou: number | null; levou?: number }>;

export interface ResumoDaContagem {
  levou: number;
  voltou: number;
  saiu: number;
  /** flavours still without an answer */
  faltam: number;
  /** left the box minus sold in the app; only when everything was counted */
  diferenca: number | null;
}

export const levouDe = (i: ItemDoDia, r: Respostas) => r[chaveDe(i)]?.levou ?? i.levou;

export function resumoDaContagem(itens: ItemDoDia[], r: Respostas, lancadas: number): ResumoDaContagem {
  const levou = itens.reduce((t, i) => t + levouDe(i, r), 0);
  const faltam = itens.filter((i) => r[chaveDe(i)]?.voltou == null).length;
  const voltou = itens.reduce((t, i) => t + (r[chaveDe(i)]?.voltou ?? 0), 0);
  return { levou, voltou, saiu: levou - voltou, faltam, diferenca: faltam ? null : levou - voltou - lancadas };
}

/** null while a flavour is missing or an answer is impossible (more back than taken). */
export function paraSalvar(itens: ItemDoDia[], r: Respostas): ItemContado[] | null {
  const out: ItemContado[] = [];
  for (const i of itens) {
    const voltou = r[chaveDe(i)]?.voltou;
    const levou = levouDe(i, r);
    if (voltou == null || voltou > levou) return null;
    out.push({ product_id: i.product_id, variant_id: i.variant_id, levou, voltou });
  }
  return out;
}

/** With one flavour there is nothing to guess: what should have come back. null = the sales passed the load. */
export function voltouPelaConta(itens: ItemDoDia[], lancadas: number): number | null {
  const unico = itens.length === 1 ? itens[0]! : null;
  return unico && unico.levou >= lancadas ? unico.levou - lancadas : null;
}

/** The day's load with the real number of each flavour, once he counted. */
export function cargaContada<T extends { id?: string; levou: number; vendeu: number; aContar?: boolean }>(carga: T[], contados: ItemContado[] | null | undefined): T[] {
  if (!contados) return carga;
  return carga.map((c) => {
    const doItem = contados.filter((x) => x.product_id === c.id);
    if (!doItem.length) return c;
    const levou = doItem.reduce((t, x) => t + x.levou, 0);
    return { ...c, levou, vendeu: levou - doItem.reduce((t, x) => t + x.voltou, 0), aContar: false };
  });
}

export const MIN_DIAS = 3;
/** How many of each product to take, from the last counted days: what left per day, rounded up; a
 *  flavour that came back empty on half of the days could have sold more, so it goes up 20%. */
export function sugestaoDeCarga(rec: ContagensRecentes | null | undefined): { dias: number; itens: { product_id: string; levar: number }[] } | null {
  const dias = (rec?.dias ?? []).slice(0, 6);
  if (dias.length < MIN_DIAS) return null;
  const por = new Map<string, { saiu: number; dias: number; zerou: number }>();
  for (const d of dias) {
    const doDia = new Map<string, { levou: number; voltou: number }>();
    for (const i of d.itens) {
      const a = doDia.get(i.product_id) ?? { levou: 0, voltou: 0 };
      doDia.set(i.product_id, { levou: a.levou + i.levou, voltou: a.voltou + i.voltou });
    }
    for (const [id, v] of doDia) {
      if (v.levou <= 0) continue;
      const p = por.get(id) ?? { saiu: 0, dias: 0, zerou: 0 };
      por.set(id, { saiu: p.saiu + v.levou - v.voltou, dias: p.dias + 1, zerou: p.zerou + (v.voltou === 0 ? 1 : 0) });
    }
  }
  const itens = [...por].filter(([, p]) => p.dias >= MIN_DIAS && p.saiu > 0)
    .map(([product_id, p]) => ({ product_id, levar: Math.ceil((p.saiu / p.dias) * (p.zerou * 2 >= p.dias ? 1.2 : 1) - 1e-9) }))
    .sort((a, b) => b.levar - a.levar);
  return itens.length ? { dias: dias.length, itens } : null;
}

/** Is there a box to count? Only for who said in the morning what he was taking. */
export const temCaixa = (c: ContagemDoDia | null | undefined): c is ContagemDoDia => !!c && c.itens.some((i) => i.levou > 0);

/** Units left per product, adding its flavours: what the cost step of the closing asks for. */
export const sobrouPorProduto = (itens: ItemContado[]): Record<string, number> =>
  itens.reduce<Record<string, number>>((m, i) => ({ ...m, [i.product_id]: (m[i.product_id] ?? 0) + i.voltou }), {});
