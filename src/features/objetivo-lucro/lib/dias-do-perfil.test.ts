import { describe, expect, it } from "vitest";
import { cronograma } from "./cronograma";
import { diasDoPerfil } from "./dias-do-perfil";
import type { BaseLucro } from "../types";

// real case (08/12): new seller, kits at R$ 10, cost R$ 2,55, record 7 units, works Mon–Sat
const novo = {
  dias_vendidos: 3, unid_dia: 5, recorde_dia: 7, ticket: 10, custo_unid: 2.55, custo_receita: 2.55, calote_unid: 0,
  estoque: 0, frequencia: 0.05, semana: [], combos: { unid_por_venda: 1 },
} as unknown as BaseLucro;
const SEG_SAB = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const inicio = new Date("2026-12-08T12:00:00"); // Tuesday

describe("mission for a seller with little history (08/12)", () => {
  it("starts from the weekdays of his planning: Mon–Sat, Sundays off", () => {
    const f = diasDoPerfil(inicio, 30, SEG_SAB);
    expect(f.size).toBe(30);
    expect([...f.values()].filter(Boolean)).toHaveLength(26);
    expect(f.get("2026-12-13")).toBe(false); // Sunday
    expect(f.get("2026-12-14")).toBe(true);
  });

  it("no planning days → nothing fixed (the old suggestion stands)", () => {
    expect(diasDoPerfil(inicio, 30, null).size).toBe(0);
    expect(diasDoPerfil(inicio, 30, []).size).toBe(0);
  });

  it("R$ 4.500 in 30 days, Mon–Sat: 26 work days and no day carrying the mission", () => {
    const c = cronograma(novo, 4500, 30, 6, inicio, undefined, diasDoPerfil(inicio, 30, SEG_SAB));
    expect(c.diasTrabalho).toBe(26);
    const unid = c.dias.filter((d) => d.trabalha).map((d) => d.unid);
    expect(unid.reduce((s, u) => s + u, 0)).toBe(c.totalUnid);
    expect(c.maiorDia - c.menorDia).toBeLessThanOrEqual(2);
  });

  it("the record no longer dumps the rest on the last day", () => {
    // before: 5 days × 7 units and the last day with ~570 units
    const c = cronograma(novo, 4500, 30, 6, inicio);
    const unid = c.dias.filter((d) => d.trabalha).map((d) => d.unid);
    expect(unid.reduce((s, u) => s + u, 0)).toBe(c.totalUnid);
    expect(c.maiorDia).toBeLessThanOrEqual(Math.ceil(c.totalUnid / c.diasTrabalho) + 1);
  });

  it("when the mission fits under his record, the record still caps the day", () => {
    const c = cronograma(novo, 100, 10, 5, inicio);
    expect(c.maiorDia).toBeLessThanOrEqual(7 + 1);
  });
});
