import { describe, expect, it } from "vitest";
import { desfazerRecebimento, receberDepois } from "./faturamento-regra";

describe("receipt of an older sale (Registrar recebimento, Pix que caiu depois)", () => {
  it("lowers what was missing; sold stays the same", () => {
    const r = receberDepois({ caiu: 60, faltou: 40, metodo: 60 }, 25);
    expect(r).toEqual({ aplicado: 25, resto: 0, caiu: 85, faltou: 15, metodo: 85 });
    expect(r.caiu + r.faltou).toBe(100);
  });
  it("a legitimate late payment is never refused for being late: all that was missing enters", () => {
    expect(receberDepois({ caiu: 60, faltou: 40, metodo: 60 }, 40)).toMatchObject({ aplicado: 40, resto: 0, faltou: 0 });
  });
  it("above what was missing is returned, not turned into a sale", () => {
    const r = receberDepois({ caiu: 60, faltou: 40, metodo: 60 }, 70);
    expect(r).toMatchObject({ aplicado: 40, resto: 30, caiu: 100, faltou: 0 });
  });
  it("a day with nothing missing, or no day at all, gets no revenue", () => {
    expect(receberDepois({ caiu: 100, faltou: 0, metodo: 100 }, 20).aplicado).toBe(0);
    expect(receberDepois(null, 20)).toMatchObject({ aplicado: 0, resto: 20 });
  });
  it("undo returns exactly what was applied to 'faltou'", () => {
    const antes = { caiu: 60, faltou: 40, metodo: 60 };
    const r = receberDepois(antes, 25);
    expect(desfazerRecebimento({ caiu: r.caiu, faltou: r.faltou, metodo: r.metodo }, r.aplicado)).toEqual(antes);
  });
});
