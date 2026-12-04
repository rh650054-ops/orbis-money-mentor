import { describe, expect, it } from "vitest";
import { ajustarDinheiro, type LinhaDia } from "./ajustar-dinheiro-conta";

const soma = (r: { cash: number; pix: number; card: number }) => Math.round((r.cash + r.pix + r.card) * 100) / 100;
const vendeuDe = (l: LinhaDia) => l.caiu + l.debt;

describe("ajustarDinheiro — a cash adjustment only re-splits what was sold", () => {
  it("today (not reconciled): cash comes out of the launched Pix, Vendeu stays", () => {
    // Rick 01/11: 525 launched as Pix, then says 60 was cash
    const r = ajustarDinheiro({ cash: 0, pix: 525, card: 0, caiu: 525, debt: 0 }, 60);
    expect(r).toEqual({ cash: 60, pix: 465, card: 0, caiu: 525, debt: 0, vendeu: 525, acimaDoVendido: 0 });
  });
  it("reconciled day: cash reduces 'falta cair' first, the bank's Pix stays", () => {
    const r = ajustarDinheiro({ cash: 0, pix: 205, card: 0, caiu: 205, debt: 320 }, 60);
    expect(r).toEqual({ cash: 60, pix: 205, card: 0, caiu: 265, debt: 260, vendeu: 525, acimaDoVendido: 0 });
  });
  it("lowering cash moves the difference back to 'falta cair' (nothing is erased)", () => {
    const r = ajustarDinheiro({ cash: 60, pix: 205, card: 0, caiu: 265, debt: 260 }, 0);
    expect(r).toEqual({ cash: 0, pix: 205, card: 0, caiu: 205, debt: 320, vendeu: 525, acimaDoVendido: 0 });
  });
  it("does NOT create a sale: cash above what was sold is refused and the day is returned unchanged", () => {
    const linha = { cash: 0, pix: 100, card: 0, caiu: 100, debt: 0 };
    const r = ajustarDinheiro(linha, 150);
    expect(r.acimaDoVendido).toBe(50);
    expect(r).toMatchObject({ cash: 0, pix: 100, card: 0, caiu: 100, debt: 0, vendeu: 100 });
  });
  it("a day with no sale cannot get revenue from a cash adjustment", () => {
    expect(ajustarDinheiro({ cash: 0, pix: 0, card: 0, caiu: 0, debt: 0 }, 80).acimaDoVendido).toBe(80);
  });
  it("takes from Pix before card", () => {
    const r = ajustarDinheiro({ cash: 0, pix: 50, card: 100, caiu: 150, debt: 0 }, 80);
    expect(r).toEqual({ cash: 80, pix: 0, card: 70, caiu: 150, debt: 0, vendeu: 150, acimaDoVendido: 0 });
  });
  it("never duplicates money: for any accepted value, cash+pix+card+falta = Vendeu before", () => {
    const linhas: LinhaDia[] = [
      { cash: 0, pix: 525, card: 0, caiu: 525, debt: 0 }, { cash: 30, pix: 205, card: 40, caiu: 275, debt: 250 },
      { cash: 10, pix: 0, card: 0, caiu: 10, debt: 90 }, { cash: 0, pix: 0, card: 300, caiu: 300, debt: 0 },
    ];
    for (const l of linhas) for (let v = 0; v <= vendeuDe(l); v += 7.5) {
      const r = ajustarDinheiro(l, v);
      expect(r.acimaDoVendido).toBe(0);
      expect(Math.round((soma(r) + r.debt) * 100) / 100).toBe(Math.round(vendeuDe(l) * 100) / 100);
      expect(r.pix).toBeLessThanOrEqual(l.pix);
      expect(r.card).toBeLessThanOrEqual(l.card);
      expect(r.caiu).toBe(soma(r));
    }
  });
  it("the same adjustment twice gives the same day (repeat-safe)", () => {
    const l = { cash: 0, pix: 205, card: 0, caiu: 205, debt: 320 };
    const a = ajustarDinheiro(l, 60);
    expect(ajustarDinheiro(a, 60)).toEqual(a);
  });
});
