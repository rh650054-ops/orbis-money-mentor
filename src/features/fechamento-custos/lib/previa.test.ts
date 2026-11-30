import { describe, expect, it } from "vitest";
import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { paraSalvar, previaTotal, respondeu, semRespostas } from "./previa";

// Rick's example (30/11): Carga of 40 shakes at R$ 5,54, 18 sold choosing the product (CMV 99,72)
const dia: FechamentoCustos = {
  dia: "2026-11-30", cmv_vendas: 99.72, cmv_fechamento: 0, vendas_sem_produto: { n: 22, valor: 440 },
  precisa_perguntar: true, tem_carga: true, custo_manual: null, gasto_mercadoria: null, total: 99.72,
  itens: [{ product_id: "p1", nome: "Batida", levou: 40, vendidas_com_produto: 18, custo_unitario: 5.54, origem_custo: "receita", confirmado: null }],
};

describe("Fechamento: cost of the goods sold", () => {
  it("before any answer, only the sales by product count (nothing assumed sold)", () => {
    expect(previaTotal(dia, semRespostas())).toBe(99.72);
    expect(paraSalvar(dia, semRespostas()).p_itens).toEqual([]);
    expect(respondeu(semRespostas())).toBe(false);
  });

  it("0 left: completes the 22 missing, total 221,60", () => {
    const r = { ...semRespostas(), sobraram: { p1: 0 } };
    expect(previaTotal(dia, r)).toBe(221.6);
    expect(paraSalvar(dia, r).p_itens).toEqual([{ product_id: "p1", sobraram: 0, perdas: 0 }]);
  });

  it("10 left: 30 sold, 166,20; the 10 are not in the profit", () => {
    expect(previaTotal(dia, { ...semRespostas(), sobraram: { p1: 10 } })).toBe(166.2);
  });

  it("losses are not sold: 8 left + 2 lost = 30 sold", () => {
    expect(previaTotal(dia, { ...semRespostas(), sobraram: { p1: 8 }, perdas: { p1: 2 } })).toBe(166.2);
  });

  it("never less than what the sales already costed", () => {
    expect(previaTotal(dia, { ...semRespostas(), sobraram: { p1: 35 } })).toBe(99.72);
  });

  it("a day already confirmed keeps its answer", () => {
    const conf = { ...dia, itens: [{ ...dia.itens[0]!, confirmado: { sobraram: 10, perdas: 0, vendidas: 30, complemento: 12, valor: 66.48 } }] };
    expect(previaTotal(conf, semRespostas())).toBe(166.2);
  });

  it("no products: the manual cost or the merchandise estimate is added once", () => {
    const sem: FechamentoCustos = { ...dia, cmv_vendas: 0, tem_carga: false, itens: [] };
    expect(previaTotal(sem, { ...semRespostas(), manual: 30 })).toBe(30);
    expect(paraSalvar(sem, { ...semRespostas(), gasto: 40 })).toMatchObject({ p_itens: [], p_custo_manual: null, p_gasto_mercadoria: 40 });
  });

  it("without a Carga: quantity sold by product", () => {
    const sem: FechamentoCustos = { ...dia, tem_carga: false, cmv_vendas: 10.8,
      itens: [{ product_id: "p2", nome: "Trufa", levou: null, vendidas_com_produto: 2, custo_unitario: 5.4, confirmado: null }] };
    const r = { ...semRespostas(), vendidas: { p2: 5 } };
    expect(previaTotal(sem, r)).toBe(27);
    expect(paraSalvar(sem, r).p_itens).toEqual([{ product_id: "p2", vendidas: 5 }]);
  });
});
