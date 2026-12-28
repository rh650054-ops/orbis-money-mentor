import { describe, expect, it } from "vitest";
import { formatarZap } from "./confianca";

describe("Pix da confiança: the contact", () => {
  it("writes the number the way the seller reads it", () => {
    expect(formatarZap("11900001234")).toBe("(11) 90000 1234");
    expect(formatarZap("123")).toBe("123");
  });
});
