/**
 * Cash adjustment math (Rick, 01/11): typing cash means "part of what I sold was paid in
 * cash", not "I sold more". So "Vendeu" stays the same and the cash comes out of what was
 * launched as Pix/card (on today's row, Pix still holds what the seller launched; after the
 * midnight bank reconciliation it holds what the bank saw). Anything left becomes
 * "falta cair". 04/12 (Rick): a cash adjustment never creates a sale, so cash above what was
 * sold that day is refused (`acimaDoVendido` > 0) and must be registered as a sale instead.
 */
export interface LinhaDia { cash: number; pix: number; card: number; caiu: number; debt: number }
export interface ContaDinheiro { cash: number; pix: number; card: number; caiu: number; debt: number; vendeu: number; acimaDoVendido: number }

const r2 = (n: number) => Math.round(n * 100) / 100;

export function ajustarDinheiro(linha: LinhaDia, novoDinheiro: number): ContaDinheiro {
  const cash = Math.max(0, r2(novoDinheiro));
  const vendeuAntes = Math.max(0, linha.caiu) + Math.max(0, linha.debt);
  const acimaDoVendido = r2(Math.max(0, cash - vendeuAntes));
  const vendeu = r2(vendeuAntes);
  if (acimaDoVendido > 0) {
    // refused: the row is returned unchanged
    return { cash: r2(linha.cash), pix: r2(linha.pix), card: r2(linha.card), caiu: r2(linha.caiu), debt: r2(linha.debt), vendeu, acimaDoVendido };
  }
  const pix = r2(Math.min(Math.max(0, linha.pix), Math.max(0, vendeu - cash - Math.max(0, linha.card))));
  const card = r2(Math.min(Math.max(0, linha.card), Math.max(0, vendeu - cash - pix)));
  const caiu = r2(cash + pix + card);
  const debt = r2(Math.max(0, vendeu - caiu));
  return { cash, pix, card, caiu, debt, vendeu, acimaDoVendido: 0 };
}
