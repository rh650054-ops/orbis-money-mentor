/**
 * One revenue rule (04/12/2026 — docs/fontes-faturamento.md).
 * A day holds: vendido (sold) = caiu (received for that day's sales) + faltou (still to receive).
 *  - a SALE raises vendido;
 *  - a RECEIPT of an older sale moves money from "faltou" to "caiu" of the sale's day, up to what was
 *    missing. It never raises vendido, never creates a day and is never refused for being late:
 *    what is above what was missing is returned as `resto` (it is not revenue; if it really was a
 *    sale, the seller registers the sale);
 *  - UNDOING a receipt moves exactly what was applied back to "faltou".
 */
export interface DiaValores { caiu: number; faltou: number; metodo: number }
export interface Recebimento { aplicado: number; resto: number; caiu: number; faltou: number; metodo: number }

const r2 = (n: number) => Math.round(n * 100) / 100;

export function receberDepois(dia: DiaValores | null, valor: number): Recebimento {
  const v = r2(Math.max(0, valor));
  if (!dia) return { aplicado: 0, resto: v, caiu: 0, faltou: 0, metodo: 0 };
  const faltava = r2(Math.max(0, dia.faltou));
  const aplicado = r2(Math.min(v, faltava));
  return {
    aplicado, resto: r2(v - aplicado),
    caiu: r2(Math.max(0, dia.caiu) + aplicado), faltou: r2(faltava - aplicado), metodo: r2(Math.max(0, dia.metodo) + aplicado),
  };
}

export function desfazerRecebimento(dia: DiaValores, aplicado: number): DiaValores {
  const v = r2(Math.max(0, aplicado));
  return { caiu: r2(Math.max(0, dia.caiu - v)), faltou: r2(Math.max(0, dia.faltou) + v), metodo: r2(Math.max(0, dia.metodo - v)) };
}
