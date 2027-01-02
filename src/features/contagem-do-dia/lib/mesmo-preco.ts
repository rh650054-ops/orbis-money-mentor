/* Flavours that sell as ONE thing (02/01/2027, Rick): same price and same combos. On the street the
   sale is "1" or "2"; which flavour left is settled by the count at the end of the day. */
export interface Vendivel { id: string; name: string; sale_price: number }
export interface Faixa { qty: number; price: number }

const centavos = (n: number) => Math.round((Number(n) || 0) * 100);
export const chaveDePreco = (preco: number, faixas: Faixa[] = []) =>
  `${centavos(preco)}|${[...faixas].sort((a, b) => a.qty - b.qty).map((f) => `${f.qty}x${centavos(f.price)}`).join(",")}`;

/** Groups of 2+ in the order they appear; a product alone at its price (or with no price) stays alone. */
export function gruposDeVenda<T extends Vendivel>(produtos: T[], faixas: Record<string, Faixa[]>): T[][] {
  const por = new Map<string, T[]>();
  for (const p of produtos) {
    const k = centavos(p.sale_price) > 0 ? chaveDePreco(p.sale_price, faixas[p.id]) : p.id;
    por.set(k, [...(por.get(k) ?? []), p]);
  }
  return [...por.values()];
}

/** "Cremo Maracujá" and "Cremo Morango" → "Cremo"; nothing in common → null. */
export function nomeEmComum(nomes: string[]): string | null {
  const partes = nomes.map((n) => n.trim().split(/\s+/));
  const igual: string[] = [];
  for (let i = 0; partes.every((p) => p[i] && p.length > i + 1 && p[i]!.toLowerCase() === partes[0]![i]!.toLowerCase()); i++) igual.push(partes[0]![i]!);
  while (igual.length && /^(de|da|do|com|e)$/i.test(igual[igual.length - 1]!)) igual.pop();
  return igual.length ? igual.join(" ") : null;
}
/** What tells the flavour apart inside the group: "Maracujá". */
export function saborNoNome(nome: string, comum: string | null): string {
  if (!comum) return nome;
  const resto = nome.trim().split(/\s+/).slice(comum.split(" ").length).join(" ").replace(/^(de|da|do|com)\s+/i, "");
  return resto ? resto[0]!.toUpperCase() + resto.slice(1) : nome;
}

export interface NaCarga { product_id: string; qty_initial: number; qty_sold: number }
/** Who a sale without a flavour is booked to for now: the one with most left of what was taken. It was
 *  always the first product of the load, so two flavours taken ended as everything sold of one and nothing of the other. */
export function saborDaVez(ids: string[], carga: NaCarga[]): string | null {
  const resto = (id: string) => { const l = carga.find((x) => x.product_id === id); return l ? Number(l.qty_initial) - Number(l.qty_sold) : -Infinity; };
  return ids.reduce<string | null>((m, id) => (m == null || resto(id) > resto(m) ? id : m), null);
}
