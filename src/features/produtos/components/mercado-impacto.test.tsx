import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const dados = vi.hoisted(() => ({ v: [] as unknown[] }));
vi.mock("../api/use-compra-impacto", () => ({ useCompraImpacto: () => ({ data: dados.v }) }));
import { MercadoImpacto } from "./mercado-impacto";

describe("MercadoImpacto (30/11)", () => {
  it("Rick's example: condensed milk 4,00 -> 4,70, shake 5,40 -> 5,54, margin 73,0% -> 72,3%", () => {
    dados.v = [{ item: "Leite condensado", unidade: "un", pacote: 1, preco_anterior: 4, preco_novo: 4.7, variacao: 17.5,
      produtos: [{ nome: "Batida", custo_antes: 5.4, custo_depois: 5.54, preco_venda: 20, margem_antes: 73, margem_depois: 72.3 }] }];
    render(<MercadoImpacto desde="2026-11-30T12:00:00Z" />);
    expect(screen.getByText("SEUS PRODUTOS MUDARAM DE CUSTO")).toBeInTheDocument();
    expect(screen.getByText("Leite condensado")).toBeInTheDocument();
    expect(screen.getByText(/17,5%/)).toBeInTheDocument();
    expect(screen.getByText("Batida")).toBeInTheDocument();
    expect(screen.getByText(/5,54/)).toBeInTheDocument();
    expect(screen.getByText(/72,3%/)).toBeInTheDocument();
  });

  it("nothing changed (or account not released): shows nothing", () => {
    dados.v = [];
    const { container } = render(<MercadoImpacto desde="2026-11-30T12:00:00Z" />);
    expect(container).toBeEmptyDOMElement();
  });
});
