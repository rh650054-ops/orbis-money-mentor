import { describe, expect, it } from "vitest";
import { comissaoPorIndicacao, simular } from "./simulador";
import { fraseFalta } from "./estados";
import { mensagemConvite, pixValido } from "./pix";

const precos = { essencial: 29.9, pro_mensal: 49.9, pro_anual: 337.45 };

describe("simulador", () => {
  it("30% of the current price of each plan", () => {
    expect(comissaoPorIndicacao(precos, "essencial", 30)).toBe(8.97);
    expect(comissaoPorIndicacao(precos, "pro_mensal", 30)).toBe(14.97);
    expect(comissaoPorIndicacao(precos, "pro_anual", 30)).toBe(101.24);
  });
  it("multiplies by whole referrals only", () => {
    expect(simular(precos, "pro_mensal", 30, 10)).toBe(149.7);
    expect(simular(precos, "essencial", 30, -3)).toBe(0);
    expect(simular(precos, "essencial", 30, 2.9)).toBe(17.94);
  });
});

describe("estados", () => {
  const fmt = (v: number) => `R$ ${v.toFixed(2).replace(".", ",")}`;
  it("dynamic message until the minimum", () => {
    expect(fraseFalta(14.12, true, fmt)).toBe("Faltam apenas R$ 14,12 para seu primeiro saque");
    expect(fraseFalta(5, false, fmt)).toBe("Faltam apenas R$ 5,00 para seu próximo saque");
    expect(fraseFalta(0, true, fmt)).toBeNull();
  });
});

describe("pix", () => {
  it("validates like the server", () => {
    expect(pixValido("cpf", "123.456.789-09")).toBe(true);
    expect(pixValido("cpf", "123")).toBe(false);
    expect(pixValido("email", "a@b.co")).toBe(true);
    expect(pixValido("email", "ab.co")).toBe(false);
    expect(pixValido("celular", "(11) 98888-7777")).toBe(true);
    expect(pixValido("aleatoria", "123e4567-e89b-12d3-a456-426614174000")).toBe(true);
  });
  it("the invitation has the link and no promise of earnings", () => {
    const m = mensagemConvite("https://app.vantapp.com.br/i/7X4K9P2M");
    expect(m).toContain("/i/7X4K9P2M");
    expect(m).not.toMatch(/R\$|ganh|garant/i);
  });
});
