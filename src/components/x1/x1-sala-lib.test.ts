import { describe, it, expect, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { ordenarPlacar, type SalaLutador } from "./x1-sala-lib";

const lut = (id: string, total: number, status: SalaLutador["status"] = "dentro"): SalaLutador => ({
  user_id: id, status, nome: id, avatar: null, patente: "NOVATO", total, posicao: null, convidado_por: null,
});

describe("ordenarPlacar", () => {
  it("orders by total, ties share the position, ignores who is not in", () => {
    const r = ordenarPlacar([lut("a", 300), lut("b", 640), lut("c", 300), lut("d", 999, "convidado"), lut("e", 0)]);
    expect(r.map((x) => [x.user_id, x.pos])).toEqual([["b", 1], ["a", 2], ["c", 2], ["e", 4]]);
  });
  it("closed room: the position saved by the database wins", () => {
    const fechado = (id: string, total: number, posicao: number): SalaLutador => ({ ...lut(id, total), posicao });
    const r = ordenarPlacar([fechado("a", 500, 1), fechado("b", 500, 1), fechado("c", 100, 3)]);
    expect(r.map((x) => [x.user_id, x.pos])).toEqual([["a", 1], ["b", 1], ["c", 3]]);
  });
});
