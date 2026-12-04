import { describe, expect, it } from "vitest";
import { contaDoDia } from "./ajustar-dia-conta";

describe("Ajustar dia — caiu + faltou = vendido, never above", () => {
  it("received less than sold: the rest is 'faltou'", () => {
    expect(contaDoDia({ vendido: 300, cash: 100, pix: 120, card: 0 })).toEqual({ vendido: 300, caiu: 220, faltou: 80, acimaDoVendido: 0 });
  });
  it("received exactly what was sold", () => {
    expect(contaDoDia({ vendido: 220, cash: 100, pix: 120, card: 0 })).toEqual({ vendido: 220, caiu: 220, faltou: 0, acimaDoVendido: 0 });
  });
  it("received more than sold is blocked (money without a sale is not revenue)", () => {
    expect(contaDoDia({ vendido: 200, cash: 100, pix: 150, card: 0 }).acimaDoVendido).toBe(50);
  });
  it("empty 'vendido' means the seller sold what he received", () => {
    expect(contaDoDia({ vendido: 0, cash: 50, pix: 70, card: 30 })).toEqual({ vendido: 150, caiu: 150, faltou: 0, acimaDoVendido: 0 });
  });
  it("no float noise", () => {
    expect(contaDoDia({ vendido: 0.3, cash: 0.1, pix: 0.2, card: 0 }).acimaDoVendido).toBe(0);
  });
});
