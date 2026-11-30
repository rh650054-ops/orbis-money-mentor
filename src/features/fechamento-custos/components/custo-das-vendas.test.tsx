import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { previaTotal, semRespostas, type Respostas } from "../lib/previa";
import { CustoDasVendas } from "./custo-das-vendas";

const base: FechamentoCustos = {
  dia: "2026-11-30", cmv_vendas: 114.72, cmv_fechamento: 0, vendas_sem_produto: { n: 22, valor: 440 }, vendas_produto_sem_custo: 0,
  precisa_perguntar: true, tem_carga: true, custo_manual: null, gasto_mercadoria: null, total: 114.72,
  metodo: null, todos_informados: false, coberto: false, selo: "incompleto",
  itens: [
    { product_id: "p1", nome: "Batida", levou: 40, vendidas_com_produto: 18, custo_unitario: 5.54, origem_custo: "receita", confirmado: null },
    { product_id: "p2", nome: "Trufa", levou: 20, vendidas_com_produto: 5, custo_unitario: 3, origem_custo: "manual", confirmado: null },
  ],
};

function Tela({ e }: { e: FechamentoCustos }) {
  const [r, setR] = useState<Respostas>(semRespostas);
  return <><CustoDasVendas e={e} r={r} onChange={setR} /><output aria-label="total">{previaTotal(e, r).toFixed(2)}</output></>;
}

describe("CustoDasVendas", () => {
  it("locks the cost of the sales, asks every Carga item and says what is missing", () => {
    render(<Tela e={base} />);
    expect(screen.getByText("Custo das vendas")).toBeInTheDocument();
    expect(screen.getAllByText("Quantas sobraram?")).toHaveLength(2);
    expect(screen.getByText("Falta responder: Batida, Trufa")).toBeInTheDocument();
    expect(screen.getByText("Incompleto")).toBeInTheDocument();
  });

  it('"Não sobrou nenhuma" on the Batida: 22 completed, the Trufa still missing', () => {
    render(<Tela e={base} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Não sobrou nenhuma" })[0]!);
    expect(screen.getByLabelText("total")).toHaveTextContent("236.60");
    expect(screen.getByText("Falta responder: Trufa")).toBeInTheDocument();
  });

  it("point 3: losses and gifts are on the screen and do not count as sold", () => {
    render(<Tela e={base} />);
    fireEvent.click(screen.getAllByRole("button", { name: "Perdeu ou deu de brinde?" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Batida perdas: um a mais" }));
    expect(screen.getByText(/não conta como vendida/)).toBeInTheDocument();
  });

  it("point 5: a recipe forecast says it is an estimate; no cost says so", () => {
    render(<Tela e={{ ...base, itens: [base.itens[0]!, { ...base.itens[1]!, custo_unitario: 0 }] }} />);
    expect(screen.getByText("custo previsto pela receita · estimado")).toBeInTheDocument();
    expect(screen.getByText("sem custo cadastrado")).toBeInTheDocument();
  });

  it("everything registered by product: does not ask again", () => {
    render(<Tela e={{ ...base, precisa_perguntar: false, selo: "calculado" }} />);
    expect(screen.queryByText("Quantas sobraram?")).not.toBeInTheDocument();
    expect(screen.getByText("Todas as vendas já têm custo")).toBeInTheDocument();
  });

  it("no Carga: one way to complete; merchandise is not offered when there is automatic cost", () => {
    render(<Tela e={{ ...base, tem_carga: false, itens: [] }} />);
    expect(screen.queryByRole("radio", { name: "Gasto com mercadoria" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("radio", { name: "Custo do que vendi" }));
    fireEvent.change(screen.getByLabelText("Custo do que vendi sem custo"), { target: { value: "30" } });
    expect(screen.getByLabelText("total")).toHaveTextContent("144.72");
  });

  it("no products, no automatic cost: the merchandise estimate is offered", () => {
    render(<Tela e={{ ...base, cmv_vendas: 0, tem_carga: false, itens: [] }} />);
    expect(screen.getByRole("radio", { name: "Gasto com mercadoria" })).toBeInTheDocument();
  });
});
