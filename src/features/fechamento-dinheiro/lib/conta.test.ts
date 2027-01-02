import { describe, expect, it } from "vitest";
import { contaDoDinheiro, somaDinheiroMarcado, somaSemForma } from "./conta";

const dia = [
  { amount: 30, method: "pix", forma_aberta: true }, { amount: "15.5", method: "pix", forma_aberta: true },
  { amount: 20, method: "dinheiro" }, { amount: 5, method: "gorjeta" }, { amount: 12, method: "pix", forma_aberta: false }, { amount: 40, method: "cartao", forma_aberta: null },
];

describe("the day of who sells by VANT Quick", () => {
  it("splits what has no form from the cash chosen in the app", () => {
    expect(somaSemForma(dia)).toBe(45.5);
    expect(somaDinheiroMarcado(dia)).toBe(25);
  });
  it("a day launched only in the app, or a database without the column, has nothing open", () => {
    expect(somaSemForma([{ amount: 10, method: "dinheiro" }, { amount: 20, method: "pix" }])).toBe(0);
  });
  it("with bank: matches, misses, is over, and the cash alone above what was sold", () => {
    const c = (dinheiro: number, caiu: number | null) => contaDoDinheiro({ vendeu: 347, dinheiro, cartao: 0, caiu });
    expect(c(232, 115)).toMatchObject({ falta: 0, sobra: 0, passou: 0 });
    expect(c(200, 115)).toMatchObject({ falta: 32, sobra: 0 });
    expect(c(260, 115)).toMatchObject({ falta: 0, sobra: 28, passou: 0 });
    expect(c(400, 115)).toMatchObject({ passou: 53 });
  });
  it("without bank: what is not cash or card is the Pix; cents never become a difference", () => {
    expect(contaDoDinheiro({ vendeu: 347, dinheiro: 200, cartao: 47, caiu: null })).toMatchObject({ falta: 100, sobra: 0, passou: 0 });
    expect(contaDoDinheiro({ vendeu: 16.3, dinheiro: 5.6, cartao: 0, caiu: 10.7 })).toMatchObject({ falta: 0, sobra: 0, passou: 0 });
  });
});
