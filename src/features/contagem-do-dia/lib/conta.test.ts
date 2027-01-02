import { describe, expect, it } from "vitest";
import { cargaContada, chaveDe, paraSalvar, resumoDaContagem, sugestaoDeCarga, voltouPelaConta } from "./conta";
import { chaveDePreco, gruposDeVenda, nomeEmComum, saborDaVez, saborNoNome } from "./mesmo-preco";

const it_ = (id: string, levou: number, variant_id: string | null = null) => ({ product_id: id, variant_id, nome: id, levou, vendidas: 0, preco: 20 });
const mara = it_("mara", 20), mora = it_("mora", 20);
const r = (a: number | null, b: number | null) => ({ [chaveDe(mara)]: { voltou: a }, [chaveDe(mora)]: { voltou: b } });

describe("contagem do dia: a conta", () => {
  it("só fala da diferença quando todos os sabores foram contados", () => {
    expect(resumoDaContagem([mara, mora], r(6, null), 22)).toMatchObject({ faltam: 1, diferenca: null });
    expect(resumoDaContagem([mara, mora], r(6, 12), 22)).toMatchObject({ saiu: 22, faltam: 0, diferenca: 0 });
    expect(resumoDaContagem([mara, mora], r(5, 11), 22).diferenca).toBe(2);
    expect(resumoDaContagem([mara, mora], r(8, 12), 22).diferenca).toBe(-2);
  });
  it("'peguei mais' muda o que ele levou; voltar mais do que levou não salva", () => {
    const resp = { ...r(6, 12), [chaveDe(mara)]: { voltou: 6, levou: 30 } };
    expect(resumoDaContagem([mara, mora], resp, 32).diferenca).toBe(0);
    expect(paraSalvar([mara, mora], resp)?.[0]).toEqual({ product_id: "mara", variant_id: null, levou: 30, voltou: 6 });
    expect(paraSalvar([mara, mora], r(21, 1))).toBeNull();
    expect(paraSalvar([mara, mora], r(1, null))).toBeNull();
  });
  it("com um produto só, a VANT já sabe quanto voltou", () => {
    expect(voltouPelaConta([mara], 18)).toBe(2);
    expect(voltouPelaConta([mara], 23)).toBeNull();
    expect(voltouPelaConta([mara, mora], 18)).toBeNull();
  });
  it("sugere a carga pelo que saiu: média pra cima, e 20% a mais pra quem zera", () => {
    const dia = (d: string, a: [number, number], b: [number, number]) => ({ dia: d, itens: [{ product_id: "mara", variant_id: null, levou: a[0], voltou: a[1] }, { product_id: "mora", variant_id: null, levou: b[0], voltou: b[1] }] });
    const dias = [dia("3", [20, 6], [10, 0]), dia("2", [20, 5], [10, 0]), dia("1", [20, 7], [10, 4])];
    expect(sugestaoDeCarga({ pendente: null, dias: dias.slice(0, 2) })).toBeNull();
    expect(sugestaoDeCarga({ pendente: null, dias })).toEqual({ dias: 3, itens: [{ product_id: "mara", levar: 14 }, { product_id: "mora", levar: 11 }] });
  });
  it("no Foco, depois de contar aparece o número real de cada sabor", () => {
    const carga = [{ id: "mara", levou: 20, vendeu: 22, aContar: true }, { id: "mora", levou: 20, vendeu: 0, aContar: true }];
    expect(cargaContada(carga, null)).toBe(carga);
    expect(cargaContada(carga, [{ product_id: "mara", variant_id: null, levou: 20, voltou: 6 }, { product_id: "mora", variant_id: null, levou: 20, voltou: 12 }]).map((c) => c.vendeu)).toEqual([14, 8]);
  });
});

describe("mesmo preço = uma venda só", () => {
  const p = (id: string, name: string, sale_price: number) => ({ id, name, sale_price });
  it("junta só quem tem o mesmo preço e os mesmos combos", () => {
    const lista = [p("a", "Cremo Maracujá", 20), p("b", "Água", 5), p("c", "Cremo Morango", 20), p("d", "Sem preço", 0), p("e", "Outro sem preço", 0)];
    const faixa = { a: [{ qty: 2, price: 35 }], c: [{ qty: 2, price: 35 }] };
    expect(gruposDeVenda(lista, faixa).map((g) => g.map((x) => x.id))).toEqual([["a", "c"], ["b"], ["d"], ["e"]]);
    expect(gruposDeVenda(lista, { a: faixa.a }).length).toBe(5);
    expect(chaveDePreco(20, [{ qty: 3, price: 50 }, { qty: 2, price: 35 }])).toBe(chaveDePreco(20.001, [{ qty: 2, price: 35 }, { qty: 3, price: 50 }]));
  });
  it("nome do grupo e do sabor", () => {
    expect(nomeEmComum(["Cremo Maracujá", "Cremo Morango"])).toBe("Cremo");
    expect(nomeEmComum(["Batida de morango", "Batida de coco"])).toBe("Batida");
    expect(nomeEmComum(["Trufa", "Brigadeiro"])).toBeNull();
    expect(nomeEmComum(["Cremo", "Cremo Morango"])).toBeNull();
    expect(saborNoNome("Batida de morango", "Batida")).toBe("Morango");
    expect(saborNoNome("Trufa", null)).toBe("Trufa");
  });
  it("a venda sem sabor cai em quem tem mais na caixa, não sempre no primeiro", () => {
    const carga = [{ product_id: "mara", qty_initial: 20, qty_sold: 0 }, { product_id: "mora", qty_initial: 20, qty_sold: 0 }];
    for (let i = 0; i < 24; i++) { const q = saborDaVez(["mara", "mora"], carga); carga.find((c) => c.product_id === q)!.qty_sold += 1; }
    expect(carga.map((c) => c.qty_sold)).toEqual([12, 12]);
    expect(saborDaVez([], carga)).toBeNull();
  });
});
