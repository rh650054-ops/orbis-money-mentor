import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import type { FechamentoCustos } from "../api/fechamento-custos-schema";
import { previaTotal, semRespostas, type Respostas } from "../lib/previa";
import { CustoDasVendas } from "./custo-das-vendas";

const base: FechamentoCustos = {
  dia: "2026-11-30", cmv_vendas: 99.72, cmv_fechamento: 0, vendas_sem_produto: { n: 22, valor: 440 },
  precisa_perguntar: true, tem_carga: true, custo_manual: null, gasto_mercadoria: null, total: 99.72,
  itens: [{ product_id: "p1", nome: "Batida", levou: 40, vendidas_com_produto: 18, custo_unitario: 5.54, origem_custo: "receita", confirmado: null }],
};

function Tela({ e }: { e: FechamentoCustos }) {
  const [r, setR] = useState<Respostas>(semRespostas);
  return <><CustoDasVendas e={e} r={r} onChange={setR} /><output aria-label="total">{previaTotal(e, r).toFixed(2)}</output></>;
}

describe("CustoDasVendas", () => {
  it("shows the cost of the sales locked and asks how many are left", () => {
    render(<Tela e={base} />);
    expect(screen.getByText("Custo das vendas")).toBeInTheDocument();
    expect(screen.getByText("Quantas sobraram?")).toBeInTheDocument();
    expect(screen.getByLabelText("total")).toHaveTextContent("99.72");
  });

  it('"Não sobrou nenhuma" completes the 22 sold by value: 221,60', () => {
    render(<Tela e={base} />);
    fireEvent.click(screen.getByRole("button", { name: "Não sobrou nenhuma" }));
    expect(screen.getByLabelText("total")).toHaveTextContent("221.60");
    expect(screen.getByText(/22 sem produto/)).toBeInTheDocument();
  });

  it("everything registered by product: does not ask again", () => {
    render(<Tela e={{ ...base, precisa_perguntar: false }} />);
    expect(screen.queryByText("Quantas sobraram?")).not.toBeInTheDocument();
  });

  it("no products and no Carga: manual cost or merchandise estimate", () => {
    render(<Tela e={{ ...base, cmv_vendas: 0, tem_carga: false, itens: [] }} />);
    fireEvent.change(screen.getByLabelText("Custo do que vendi"), { target: { value: "30" } });
    expect(screen.getByLabelText("total")).toHaveTextContent("30.00");
    expect(screen.getByLabelText("Gasto com mercadoria")).toBeInTheDocument();
  });
});
