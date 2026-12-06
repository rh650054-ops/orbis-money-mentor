/* Mês Blindado numbers, the SAME formulas the Planejar tab uses (Finances.tsx, MesBlindadoHero):
   open bills of the month; protected = what was put aside, never more than each bill; done =
   nothing missing. Kept as a pure function so the Resumo shows exactly what Planejar shows. */
export interface ContaPlanejada { amount?: number | string | null; saved_amount?: number | string | null; paid?: boolean | null }

export interface MesBlindado { custo: number; protegido: number; falta: number; pct: number; blindado: boolean; contas: number }

export function mesBlindado(contas: ContaPlanejada[]): MesBlindado {
  const abertas = contas.filter((b) => !b.paid);
  const custo = abertas.reduce((t, b) => t + (Number(b.amount) || 0), 0);
  const protegido = abertas.reduce((t, b) => t + Math.min(Number(b.saved_amount) || 0, Number(b.amount) || 0), 0);
  const falta = Math.max(0, custo - protegido);
  const pct = custo > 0 ? Math.min(100, (protegido / custo) * 100) : 0;
  return { custo, protegido, falta, pct, blindado: custo > 0 && falta <= 0.005, contas: abertas.length };
}
