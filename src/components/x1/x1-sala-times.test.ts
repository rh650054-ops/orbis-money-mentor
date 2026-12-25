import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { combinacaoValida, nomeDoTime, ocupacaoTimes, ordenarTimes, timeDaPessoa, vagasNoTime, TIMES_CFG_INICIAL, type SalaTime } from "./x1-sala-lib";

const time = (id: string, ordem: number, total: number, dentro: string[] = [], convidados: string[] = [], porTime = 2): SalaTime =>
  ({ id, nome: id, ordem, porTime, total, posicao: 1, dentro, convidados });

describe("X1 de times (19/12, Rick: SP x RJ x MG, 2 em cada)", () => {
  it("3 teams of 2 fit; the whole room goes up to 8 people", () => {
    expect(combinacaoValida(3, 2)).toBe(true);
    expect(combinacaoValida(4, 2)).toBe(true);
    expect(combinacaoValida(2, 4)).toBe(true);
    expect(combinacaoValida(3, 3)).toBe(false);
    expect(combinacaoValida(1, 2)).toBe(false);
  });
  it("an empty team name falls back to 'Time N'", () => {
    const cfg = { ...TIMES_CFG_INICIAL, n: 3, nomes: ["SP", "  ", "", ""] };
    expect([0, 1, 2].map((i) => nomeDoTime(cfg, i))).toEqual(["SP", "Time 2", "Time 3"]);
  });
  it("the owner already counts in their own team when calling people", () => {
    expect(ocupacaoTimes(3, 0, { a: 0, b: 1, c: 1 })).toEqual([2, 2, 0]);
  });
  it("scoreboard: biggest sum first, ties keep the creation order", () => {
    const placar = ordenarTimes([time("SP", 1, 400), time("RJ", 2, 500), time("MG", 3, 400)]);
    expect(placar.map((t) => t.id)).toEqual(["RJ", "SP", "MG"]);
  });
  it("finds the person's team (inside or called) and the free spots", () => {
    const ts = [time("SP", 1, 0, ["rick"]), time("RJ", 2, 0, [], ["ana"])];
    expect(timeDaPessoa(ts, "rick")?.id).toBe("SP");
    expect(timeDaPessoa(ts, "ana")?.id).toBe("RJ");
    expect(timeDaPessoa(ts, "link")).toBeNull();
    expect(vagasNoTime(ts[0]!)).toBe(1);
  });
});

import { siglaTime } from "./x1-sala-lib";
describe("siglaTime", () => {
  it("builds the badge from the team name", () => {
    expect(siglaTime("São Paulo")).toBe("SP");
    expect(siglaTime("Rio de Janeiro")).toBe("RJ");
    expect(siglaTime("Porto Alegre")).toBe("PA");
    expect(siglaTime("Bahia")).toBe("BAH");
    expect(siglaTime("rj")).toBe("RJ");
    expect(siglaTime("Time 2")).toBe("T2");
  });
});
