import type { Confianca } from "../types";

/** "(11) 90000 1234", also while it is being typed. */
export function formatarZap(n: string): string {
  const d = n.replace(/\D/g, "").slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : "";
  const resto = d.slice(2);
  return `(${d.slice(0, 2)}) ${resto.length > 5 ? `${resto.slice(0, 5)} ${resto.slice(5)}` : resto}`;
}

/** A number that can be written down: 11 digits, and 9 after the area code (the iPhone checks the area code). */
export const zapCompleto = (n: string) => /^[1-9][1-9]9\d{8}$/.test(n);

export const segundos = (ms: number) => `${(ms / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

/** The test's result in one line. Only numbers typed on the widget have a time. */
export function resumoTeste(c: Confianca): { anotados: number; media: number | null; ateSeis: number; medidos: number; escapes: number } {
  const tempos = c.itens.flatMap((i) => (i.duracaoMs === undefined ? [] : [i.duracaoMs]));
  return {
    anotados: c.itens.length,
    media: tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null,
    ateSeis: tempos.filter((t) => t <= 6000).length,
    medidos: tempos.length,
    escapes: c.escapes,
  };
}
