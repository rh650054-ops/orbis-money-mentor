import { describe, expect, it } from "vitest";
import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { faltamResponder, paraSalvar, previaTotal, respondeu, semRespostas } from "./previa";

// Rick's example (30/11): Carga of 40 shakes at R$ 5,54 and 20 truffles at R$ 3; 18 shakes and 5 truffles by product
const dia: FechamentoCustos = {
  dia: "2026-11-30", cmv_vendas: 114.72, cmv_fechamento: 0, vendas_sem_produto: { n: 22, valor: 440 }, vendas_produto_sem_custo: 0,
  precisa_perguntar: true, tem_carga: true, custo_manual: null, gasto_mercadoria: null, total: 114.72,
  metodo: null, todos_informados: false, coberto: false, selo: "incompleto",
  itens: [
    { product_id: "p1", nome: "Batida", levou: 40, vendidas_com_produto: 18, custo_unitario: 5.54, origem_custo: "receita", confirmado: null },
    { product_id: "p2", nome: "Trufa", levou: 20, vendidas_com_produto: 5, custo_unitario: 3, origem_custo: "manual", confirmado: null },
  ],
};
const r0 = semRespostas;

describe("Fechamento: cost of the goods sold", () => {
  it("before any answer: only the sales by product count, nothing is sent", () => {
    expect(previaTotal(dia, r0())).toBe(114.72);
    expect(paraSalvar(dia, r0())).toBeNull();
    expect(respondeu(r0())).toBe(false);
  });

  it("point 1: answering one product leaves the other one pending", () => {
    const r = { ...r0(), sobraram: { p1: 0 } };
    expect(previaTotal(dia, r)).toBe(236.6);
    expect(faltamResponder(dia, r).map((i) => i.nome)).toEqual(["Trufa"]);
    expect(paraSalvar(dia, r)?.p_itens).toEqual([{ product_id: "p1", sobraram: 0, perdas: 0 }]);
  });

  it("10 left: 30 sold; point 3: 8 left + 2 lost is the same 30", () => {
    expect(previaTotal(dia, { ...r0(), sobraram: { p1: 10, p2: 15 } })).toBe(181.2);
    const r = { ...r0(), sobraram: { p1: 8, p2: 15 }, perdas: { p1: 2 } };
    expect(previaTotal(dia, r)).toBe(181.2);
    expect(paraSalvar(dia, r)?.p_itens).toEqual([{ product_id: "p1", sobraram: 8, perdas: 2 }, { product_id: "p2", sobraram: 15, perdas: 0 }]);
  });

  it("never less than what the sales already costed", () => {
    expect(previaTotal(dia, { ...r0(), sobraram: { p1: 35 } })).toBe(114.72);
  });

  it("point 4: one method at a time (a manual cost is not added to the quantities)", () => {
    const sem: FechamentoCustos = { ...dia, cmv_vendas: 10.8, tem_carga: false, metodo: "quantidade",
      itens: [{ product_id: "p3", nome: "Pão", levou: null, vendidas_com_produto: 2, custo_unitario: 5.4, confirmado: { sobraram: null, perdas: 0, vendidas: 5, complemento: 3, valor: 16.2 } }] };
    expect(previaTotal(sem, r0())).toBe(27);
    const manual = { ...r0(), metodo: "custo_manual" as const, valor: 20 };
    expect(previaTotal(sem, manual)).toBe(30.8);
    expect(paraSalvar(sem, manual)).toMatchObject({ p_metodo: "custo_manual", p_itens: [], p_valor: 20 });
  });

  it("switching method without a value sends nothing (never wipes the answers)", () => {
    expect(paraSalvar({ ...dia, tem_carga: false }, { ...r0(), metodo: "custo_manual" })).toBeNull();
  });

  it("without a Carga: quantity sold + 'those were all the products'", () => {
    const sem: FechamentoCustos = { ...dia, tem_carga: false, cmv_vendas: 10.8,
      itens: [{ product_id: "p3", nome: "Pão", levou: null, vendidas_com_produto: 2, custo_unitario: 5.4, confirmado: null }] };
    const r = { ...r0(), metodo: "quantidade" as const, vendidas: { p3: 5 }, todos: true };
    expect(previaTotal(sem, r)).toBe(27);
    expect(paraSalvar(sem, r)).toMatchObject({ p_metodo: "quantidade", p_itens: [{ product_id: "p3", vendidas: 5 }], p_todos: true });
  });
});
