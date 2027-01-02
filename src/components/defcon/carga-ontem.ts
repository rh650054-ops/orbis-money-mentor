/* "Ontem você zerou X e sobrou Y": from the count when he counted. Without it, with flavours sharing a
   price, the per-flavour number is only a guess, so nothing is said about yesterday. */
import type { LoadoutItem } from "@/hooks/useDefconLoadout";
import type { ItemContado } from "@/features/contagem-do-dia";

export function fraseDeOntem(carga: Pick<LoadoutItem, "product_id" | "product_name">[], ontem: Record<string, { qty_initial: number; qty_sold: number }>, contado: ItemContado[] | undefined, mesmoPreco: boolean): string | null {
  if (!contado && mesmoPreco) return null;
  const zerou: string[] = [], sobrou: string[] = [];
  for (const l of carga) {
    const c = contado?.filter((x) => x.product_id === l.product_id) ?? [];
    const o = ontem[l.product_id];
    const levou = c.length ? c.reduce((t, x) => t + x.levou, 0) : o?.qty_initial ?? 0;
    const resto = c.length ? c.reduce((t, x) => t + x.voltou, 0) : levou - (o?.qty_sold ?? 0);
    if (levou <= 0) continue;
    if (resto <= 0) zerou.push(l.product_name.toLowerCase());
    else sobrou.push(`${resto} ${l.product_name.toLowerCase()}`);
  }
  if (!zerou.length && !sobrou.length) return null;
  return `Ontem você ${[zerou.length ? `zerou ${zerou.join(" e ")}` : "", sobrou.length ? `sobrou ${sobrou.join(" e ")}` : ""].filter(Boolean).join(" e ")}.`;
}
