import { afterEach, describe, expect, it } from "vitest";
import { CHAVE_TESTE, testeVendaAprovadaLigado } from "./flag";

afterEach(() => localStorage.clear());

describe("test switch", () => {
  it("is on in Vercel previews", () => {
    expect(testeVendaAprovadaLigado("orbis-money-mentor-git-x.vercel.app", false)).toBe(true);
  });
  it("is off on production domains", () => {
    expect(testeVendaAprovadaLigado("vantapp.com.br", false)).toBe(false);
    expect(testeVendaAprovadaLigado("orbis.inf.br", false)).toBe(false);
  });
  it("can be forced on a phone with the test key", () => {
    localStorage.setItem(CHAVE_TESTE, "1");
    expect(testeVendaAprovadaLigado("vantapp.com.br", false)).toBe(true);
  });
});
