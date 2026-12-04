/**
 * "Ajustar dia" math (04/12, one revenue rule — docs/fontes-faturamento.md).
 * The seller re-types the day: what was sold ("vendido") and how it was received.
 * caiu (cash + Pix + card) can never be above what was sold: received money above it is not a
 * sale, so saving is blocked until the seller fixes the numbers (raise "vendido" if it really was
 * sold). An empty "vendido" means "I sold exactly what I received".
 */
export interface CamposDia { vendido: number; cash: number; pix: number; card: number }
export interface ContaDia { vendido: number; caiu: number; faltou: number; acimaDoVendido: number }

const r2 = (n: number) => Math.round(n * 100) / 100;

export function contaDoDia(c: CamposDia): ContaDia {
  const caiu = r2(Math.max(0, c.cash) + Math.max(0, c.pix) + Math.max(0, c.card));
  const vendido = c.vendido > 0 ? r2(c.vendido) : caiu;
  return { vendido, caiu, faltou: r2(Math.max(0, vendido - caiu)), acimaDoVendido: r2(Math.max(0, caiu - vendido)) };
}
