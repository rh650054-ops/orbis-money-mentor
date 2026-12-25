import type { Confianca } from "../types";

/** "(11) 90000 1234" */
export const formatarZap = (n: string) => (/^\d{11}$/.test(n) ? `(${n.slice(0, 2)}) ${n.slice(2, 7)} ${n.slice(7)}` : n);

export const segundos = (ms: number) => `${(ms / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`;

/** The test's result: how long from the keypad on screen to OK. */
export function resumoTeste(c: Confianca): { anotados: number; media: number | null; ateSeis: number } {
  const tempos = c.itens.flatMap((i) => (i.duracaoMs === undefined ? [] : [i.duracaoMs]));
  return {
    anotados: c.itens.length,
    media: tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : null,
    ateSeis: tempos.filter((t) => t <= 6000).length,
  };
}
