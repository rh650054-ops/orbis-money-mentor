import { describe, expect, it } from "vitest";
import { contaPermitida } from "./conta-dev";

describe("VANT Dev: homologation account only", () => {
  it("without the flag (store app) every account is allowed", () => expect(contaPermitida("qualquer", null)).toBe(true));
  it("with the flag only that account stays", () => {
    expect(contaPermitida("6261573e", "6261573e")).toBe(true);
    expect(contaPermitida("79312077", "6261573e")).toBe(false);
    expect(contaPermitida(null, "6261573e")).toBe(true);  // signed out: the login screen shows
  });
});
