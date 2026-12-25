/* The clan race of the day in the Foco: my own sale enters at once, the others on the next read (up to 1 minute). */
import type { Vendedor } from "../types";

export type Lugar = Vendedor & { pos: number };

/** Who sold most today first. My total is the one of this screen when it is ahead of the server. */
export function lugares(lista: Vendedor[], vendido: number): Lugar[] {
  return lista.map((v) => (v.eu ? { ...v, total: Math.max(v.total, vendido) } : v))
    .sort((a, b) => b.total - a.total || Number(b.eu) - Number(a.eu))
    .map((v, i) => ({ ...v, pos: i + 1 }));
}

/** The rows that fit without pushing the Foco buttons away: always the leader, me and who is next to me.
 *  `folga` = the row only shows on a tall screen. Up to 5 rows, whatever the size of the clan. */
export function linhasDoFoco(l: Lugar[]): (Lugar & { folga: boolean })[] {
  const eu = l.findIndex((v) => v.eu);
  const ordem = [...new Set([0, eu, eu - 1, eu + 1, ...l.keys()])].filter((i) => i >= 0 && i < l.length).slice(0, 5);
  return ordem.map((i, n) => ({ ...l[i]!, folga: n > 2 })).sort((a, b) => a.pos - b.pos);
}

export function frase(l: Lugar[], reais: (v: number) => string): { texto: string; bom: boolean } | null {
  const i = l.findIndex((v) => v.eu), eu = l[i];
  if (!eu || l.length < 2) return null;
  const acima = l.slice(0, i).filter((v) => v.total > eu.total).at(-1), segundo = l[i + 1];
  if (acima) return { texto: `${acima.nome.split(" ")[0]} tá ${reais(acima.total - eu.total)} na sua frente`, bom: false };
  const maior = Math.max(...l.filter((v) => !v.eu).map((v) => v.total));
  if (eu.total === 0 && maior === 0) return { texto: "Ninguém vendeu ainda. Abre o placar!", bom: false };
  return maior === eu.total ? { texto: "Tudo empatado, a próxima venda decide", bom: false } : { texto: `Você lidera, ${reais(eu.total - (segundo?.total ?? 0))} na frente`, bom: true };
}
