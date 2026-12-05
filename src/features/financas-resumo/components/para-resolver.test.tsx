import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ParaResolver } from "./para-resolver";
import { ResultadoCaixa } from "./resultado-caixa";
import { pendenciaSchema } from "../api/despesas-pendencias-schema";
import { caloteDiaSchema } from "../api/calotes-schema";
import { financeiroMesSchema } from "../api/financeiro-mes-schema";

const sp = (s: string | null | undefined) => (s ?? "").replace(/\u00a0/g, " ");
const gasto = pendenciaSchema.parse({ tipo: "natureza", grupo: "transporte", banco_id: "b1", nome: "TECNOLOGIA LTDA", valor: 10.4, dia: "2026-11-26", quando: null, manual: null });
const dia = caloteDiaSchema.parse({ dia: "2026-11-21", original: 192.56, recebido: 0, perda: 0, pendente: 192.56 });
const fns = () => ({ onDecidir: vi.fn().mockResolvedValue(undefined), onDesfazerGasto: vi.fn().mockResolvedValue(undefined),
  onBaixar: vi.fn().mockResolvedValue("id"), onDesfazerBaixa: vi.fn().mockResolvedValue(undefined) });

describe("Resumo · Para resolver (E8, 29/11/2026)", () => {
  it("nothing waiting: no card", () => {
    const { container } = render(<ParaResolver gastos={[]} receber={[]} {...fns()} />);
    expect(container.innerHTML).toBe("");
  });

  it("one card, two lines with count and value; the first with something opens, the other waits", () => {
    render(<ParaResolver gastos={[gasto]} receber={[dia]} {...fns()} />);
    expect(screen.getAllByText("Para resolver").length).toBeGreaterThan(0);
    expect(sp(screen.getByText(/que o banco não deixou claro/).textContent)).toBe("1 que o banco não deixou claro · R$ 10,40");
    expect(sp(screen.getByText(/com venda que não caiu/).textContent)).toBe("1 dia com venda que não caiu · R$ 192,56");
    expect(screen.getByRole("button", { name: "Trabalho" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Não vai pagar" })).toBeNull();
  });

  it("opening the other part closes the first (one list at a time)", () => {
    render(<ParaResolver gastos={[gasto]} receber={[dia]} {...fns()} />);
    fireEvent.click(screen.getByRole("button", { name: /A receber/ }));
    expect(screen.getByRole("button", { name: "Não vai pagar" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Trabalho" })).toBeNull();
  });

  it("after the last answer the card stays, so it can be undone", async () => {
    const f = fns();
    const { rerender } = render(<ParaResolver gastos={[gasto]} receber={[]} {...f} />);
    fireEvent.click(screen.getByRole("button", { name: "Pessoal" }));
    await waitFor(() => expect(screen.getByText("Marcado como pessoal")).toBeTruthy());
    rerender(<ParaResolver gastos={[]} receber={[]} {...f} />);
    expect(screen.getByRole("button", { name: "Desfazer" })).toBeTruthy();
  });
});

describe("Para resolver · only what waits", () => {
  it("a part with nothing waiting is not shown", () => {
    render(<ParaResolver gastos={[]} receber={[dia]} {...fns()} />);
    expect(screen.queryByText("Gastos para conferir")).toBeNull();
    expect(screen.getByRole("button", { name: /A receber/ })).toBeTruthy();
  });
});

describe("Resumo · Resultado de caixa (E8)", () => {
  const base = financeiroMesSchema.parse({
    status: "completo", faturamento: 100, a_receber: 0, cmv: 40, faturamento_sem_custo: 0, sem_custo: { sem_produto: 0, produto_sem_custo: 0 },
    despesas_operacionais: 0, despesas_banco_nao_somadas: 0, lucro_bruto: 60, lucro_operacional: 60, margem: 60, margem_vendas_com_custo: 60,
    dias_com_venda: 1, estoque: 0, produtos: { ativos: 1, com_custo: 1 }, divergencia: { dias: 0, total_dias_salvos: 100 } });

  it("its own card, says cash is not profit", () => {
    render(<ResultadoCaixa f={{ ...base, resultados: { apurado: 60, estimado: { valor: 60, minimo: 60, cmv_estimado: 0 }, falta: [],
      caixa: { recebido: 7064.36, despesas: 148.35, compras: 3947.17, valor: 2968.84, pendente: 366.95, status: "com_pendencias" } } }} />);
    expect(screen.getByText(/^R\$ 2\.969$/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Resultado de caixa/ })); // 05/12 refino: one line, explanation on a tap
    expect(sp(screen.getByText(/Caixa não é lucro/).textContent)).toBe("Entrou R$ 7.064, saiu R$ 4.096. Caixa não é lucro: as compras viram estoque.");
  });

  it("an older server (no results): no card", () => {
    const { container } = render(<ResultadoCaixa f={base} />);
    expect(container.innerHTML).toBe("");
  });
});
