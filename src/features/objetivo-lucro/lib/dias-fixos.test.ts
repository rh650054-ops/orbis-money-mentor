import { describe, expect, it } from "vitest";
import { cronograma } from "./cronograma";
import { alternarDiaFixo, ajustarDiasFixos } from "./dias-fixos";
import type { BaseLucro } from "../types";

const base = {
  unid_dia: 21.2, recorde_dia: 76, ticket: 22.92, custo_unid: 7.76, custo_receita: 5.68, calote_unid: 2.08, estoque: 125,
  semana: [{ dow: 0, unid_dia: 20.8, dias: 6 }, { dow: 1, unid_dia: 6.5, dias: 2 }, { dow: 2, unid_dia: 5.8, dias: 5 }, { dow: 3, unid_dia: 30, dias: 4 },
    { dow: 4, unid_dia: 13.2, dias: 5 }, { dow: 5, unid_dia: 23.4, dias: 7 }, { dow: 6, unid_dia: 32.2, dias: 9 }],
  combos: { um: 67, dois: 29, tres: 4, preco_um: 18.43, preco_dois: 33.94, unid_por_venda: 1.41, ticket_venda: 25.06 },
} as unknown as BaseLucro;
const ini = new Date("2026-10-27T12:00:00"); // Tuesday
const trab = (c: ReturnType<typeof cronograma>) => c.dias.filter((d) => d.trabalha).map((d) => d.data);

describe("choosing work days by hand (build 47)", () => {
  const c0 = cronograma(base, 5000, 15, 9, ini);

  it("turning a day off on keeps every other work day (the count goes up)", () => {
    const folga = c0.dias.find((d) => !d.trabalha)!.data;
    const c1 = cronograma(base, 5000, 15, 9, ini, undefined, alternarDiaFixo(c0.dias, folga));
    expect(trab(c1)).toEqual([...trab(c0), folga].sort());
    expect(c1.diasTrabalho).toBe(10);
  });

  it("turning a work day off removes only that day (no other day switches on)", () => {
    const dia = trab(c0)[0]!;
    const c1 = cronograma(base, 5000, 15, 9, ini, undefined, alternarDiaFixo(c0.dias, dia));
    expect(trab(c1)).toEqual(trab(c0).filter((d) => d !== dia));
    expect(c1.diasTrabalho).toBe(8);
  });

  it("several taps in a row keep all earlier choices", () => {
    const [a, b] = c0.dias.filter((d) => !d.trabalha).map((d) => d.data);
    const c1 = cronograma(base, 5000, 15, 9, ini, undefined, alternarDiaFixo(c0.dias, a!));
    const c2 = cronograma(base, 5000, 15, 9, ini, undefined, alternarDiaFixo(c1.dias, b!));
    expect(trab(c2)).toEqual([...trab(c0), a!, b!].sort());
  });

  it("+ / − after picking change one day and keep the others", () => {
    const folga = c0.dias.find((d) => !d.trabalha)!.data;
    const c1 = cronograma(base, 5000, 15, 9, ini, undefined, alternarDiaFixo(c0.dias, folga));
    const menos = cronograma(base, 5000, 15, 9, ini, undefined, ajustarDiasFixos(c1.dias, -1));
    expect(menos.diasTrabalho).toBe(9);
    expect(trab(menos).every((d) => trab(c1).includes(d))).toBe(true);
    const mais = cronograma(base, 5000, 15, 9, ini, undefined, ajustarDiasFixos(c1.dias, 1));
    expect(mais.diasTrabalho).toBe(11);
    expect(trab(c1).every((d) => trab(mais).includes(d))).toBe(true);
  });

  it("never goes below one work day", () => {
    const um = cronograma(base, 5000, 3, 1, ini);
    expect(cronograma(base, 5000, 3, 1, ini, undefined, ajustarDiasFixos(um.dias, -1)).diasTrabalho).toBe(1);
  });
});
