import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { MeuNegocioCore, leitura } from "./meu-negocio-core";
import { financeiroMesSchema, type FinanceiroMes } from "../api/financeiro-mes-schema";

const base: FinanceiroMes = financeiroMesSchema.parse({
  mes: "2026-11-01", status: "completo", faturamento: 1200, a_receber: 0, cmv: 300, faturamento_sem_custo: 0,
  sem_custo: { sem_produto: 0, produto_sem_custo: 0 }, despesas_operacionais: 0, despesas_banco_nao_somadas: 0,
  lucro_bruto: 900, lucro_operacional: 900, margem: 75, margem_vendas_com_custo: 75, dias_com_venda: 3, estoque: 200,
  produtos: { ativos: 1, com_custo: 1 }, divergencia: { dias: 0, total_dias_salvos: 1200 },
});
const ver = (f: Partial<FinanceiroMes>) =>
  render(<MemoryRouter><MeuNegocioCore f={{ ...base, ...f }} hoje={{ vendidoHoje: 80, fiadoHoje: 0 }} /></MemoryRouter>);

describe("Meu negócio · VANT Financial Core (29/11/2026)", () => {
  it("E5: an expense of the bank waiting for a yes: profit shown as a ceiling, 'A conferir'", () => {
    ver({ despesas_pendentes: { n: 2, a_confirmar: 30 } });
    expect(screen.getByText("Lucro ainda não apurado")).toBeTruthy();
    expect(screen.getByText("até R$ 900")).toBeTruthy();
    expect(screen.getByText("A conferir")).toBeTruthy();
    expect(leitura({ ...base, despesas_pendentes: { n: 1, a_confirmar: 9 } }).nota).toMatch(/^1 gasto do banco esperando/);
  });

  it("Rick's example: faturamento 1.200, CMV 300, lucro 900, margem 75%, estoque 200", () => {
    ver({});
    expect(screen.getByText("Lucro operacional")).toBeTruthy();
    expect(screen.getByText("R$ 900")).toBeTruthy();
    expect(screen.getByText("R$ 1.200")).toBeTruthy();
    expect(screen.getAllByText("R$ 300")).toHaveLength(2); // CMV and the daily average (900 / 3)
    expect(screen.getAllByText("75%").length).toBeGreaterThan(0);
    expect(screen.getByText("Capital em estoque")).toBeTruthy();
    expect(screen.getByText("R$ 200")).toBeTruthy();
    expect(screen.queryByText("Estimado")).toBeNull();
    expect(screen.queryByText(/Informar o custo/)).toBeNull();
  });

  it("no cost known: no profit, no 100% margin, and an invitation to give the costs", () => {
    ver({ status: "sem_custos", cmv: 0, lucro_operacional: 1200, margem: null, margem_vendas_com_custo: null, faturamento_sem_custo: 1200, produtos: { ativos: 0, com_custo: 0 } });
    expect(screen.getByText("Incompleto")).toBeTruthy();
    expect(screen.getAllByText("—")).toHaveLength(2); // profit and margin, never R$ 1.200 / 100%
    expect(screen.queryByText("100%")).toBeNull();
    expect(screen.queryByRole("img", { name: /Margem/ })).toBeNull();
    expect(screen.getByText("Cadastrar meus produtos e o custo")).toBeTruthy();
    expect(screen.queryByText("Média diária")).toBeNull();
  });

  it("part of the cost unknown: never shown as a measured profit, only as a ceiling", () => {
    ver({ status: "incompleto", margem: null, margem_vendas_com_custo: 60, faturamento_sem_custo: 20, sem_custo: { sem_produto: 0, produto_sem_custo: 20 } });
    expect(screen.getByText("Lucro ainda não apurado")).toBeTruthy();
    expect(screen.queryByText("Lucro operacional")).toBeNull();
    expect(screen.getByText("até R$ 900")).toBeTruthy();
    expect(screen.getByText("Não apurado")).toBeTruthy();
    expect(screen.queryByText("Média diária")).toBeNull();
    expect(screen.getByText(/R\$ 20 em vendas sem custo/)).toBeTruthy();
    expect(screen.getByText("60%*")).toBeTruthy();
    expect(screen.getByText(/só das vendas com custo conhecido/)).toBeTruthy();
    expect(screen.getByText("Informar o custo dos produtos")).toBeTruthy();
  });

  it("products have a cost but the sales do not name them (André, Mohamed): tell to pick the product", () => {
    ver({ status: "sem_custos", cmv: 0, margem: null, margem_vendas_com_custo: null, faturamento_sem_custo: 900, sem_custo: { sem_produto: 900, produto_sem_custo: 0 } });
    expect(screen.getByText(/R\$ 900 vendidos sem escolher o produto/)).toBeTruthy();
    expect(screen.queryByText("Informar o custo dos produtos")).toBeNull();
  });

  it("a loss is a loss; receivables and the saved-day difference are shown", () => {
    ver({ lucro_operacional: -50, margem: 0, a_receber: 125, divergencia: { dias: 2, total_dias_salvos: 1100 } });
    expect(screen.getByText("Prejuízo operacional")).toBeTruthy();
    expect(screen.getByText("− R$ 50")).toBeTruthy();
    expect(screen.getByText("R$ 125")).toBeTruthy();
    expect(screen.getByText(/diferem das vendas do DEFCON em 2 dias/)).toBeTruthy();
  });

  it("the server answer is validated: an unknown status is refused", () => {
    expect(() => financeiroMesSchema.parse({ ...base, status: "talvez" })).toThrow();
    expect(leitura({ ...base, status: "completo" }).selo).toBeNull();
  });
});
