import { describe, expect, it } from "vitest";
import { leuODia, type Conexao } from "./banco-leu";

const c = (x: Partial<Conexao>): Conexao => ({ status: "UPDATED", papel: "trabalho", leitura_ok_em: "2027-01-02T15:00:00Z", pausado_em: null, ...x });
const hoje = (x: Partial<Conexao>) => leuODia([c(x)], "2027-01-02", "2027-01-02");

describe("did the bank read the day?", () => {
  it("today: read and still connected, even while it updates", () => {
    expect(hoje({})).toBe(true);
    expect(hoje({ status: "UPDATING" })).toBe(true);
  });
  it("today: dropped, paused, never read, read yesterday, or only the personal account: no", () => {
    for (const x of [{ status: "LOGIN_ERROR" }, { pausado_em: "2027-01-01T00:00:00Z" }, { leitura_ok_em: null }, { leitura_ok_em: "2027-01-02T02:00:00Z" }, { papel: "pessoal" }]) expect(hoje(x)).toBe(false);
  });
  it("a past day needs a reading after it ended; one good bank is enough", () => {
    expect(leuODia([c({ leitura_ok_em: "2027-01-01T20:00:00Z" })], "2027-01-01", "2027-01-02")).toBe(false);
    expect(leuODia([c({ status: "OUTDATED" }), c({ leitura_ok_em: null })], "2027-01-01", "2027-01-02")).toBe(true);
  });
});
