import { describe, expect, it } from "vitest";
import { formatarZap, resumoTeste, segundos } from "./confianca";

describe("Pix da confiança: the test's result", () => {
  it("averages the numbers with a time and counts the ones up to 6 s", () => {
    const c = (id: string, duracaoMs?: number) => ({ id, numero: "11900001234", quando: 1, duracaoMs });
    expect(resumoTeste({ itens: [c("a", 4000), c("b", 8000), c("c")] })).toEqual({ anotados: 3, media: 6000, ateSeis: 1 });
    expect(resumoTeste({ itens: [] })).toEqual({ anotados: 0, media: null, ateSeis: 0 });
  });
  it("writes the number and the time the way the seller reads them", () => {
    expect(formatarZap("11900001234")).toBe("(11) 90000 1234");
    expect(segundos(5240)).toBe("5,2 s");
  });
});
