import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DespesasPendentes, inicioMesAnterior } from "./despesas-pendentes";
import { pendenciaSchema, type Pendencia } from "../api/despesas-pendencias-schema";

const uber: Pendencia = pendenciaSchema.parse({ tipo: "natureza", grupo: "transporte", banco_id: "b1", nome: "UBER DO BRASIL", valor: 9, dia: "2026-11-28", quando: "2026-11-28T22:30:00-03:00", manual: null });
const dup: Pendencia = pendenciaSchema.parse({ tipo: "duplicidade", grupo: "transporte", banco_id: "b2", nome: "UBER TRIP", valor: 9, dia: "2026-11-27", quando: "2026-11-27T14:00:00-03:00",
  manual: { ref: "dm:1", nome: "Transporte", valor: 9, dia: "2026-11-27", quando: "2026-11-27T14:10:00-03:00" } });
const ver = (pendencias: Pendencia[], onDecidir = vi.fn().mockResolvedValue(undefined), onDesfazer = vi.fn().mockResolvedValue(undefined)) => {
  render(<DespesasPendentes pendencias={pendencias} onDecidir={onDecidir} onDesfazer={onDesfazer} />);
  return { onDecidir, onDesfazer };
};

describe("Resumo · gastos para conferir (E5, 29/11/2026)", () => {
  it("nothing to answer: no card at all", () => {
    const { container } = render(<DespesasPendentes pendencias={[]} onDecidir={vi.fn()} onDesfazer={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });

  it("shows name, value, date and time, with Trabalho / Pessoal", () => {
    ver([uber]);
    expect(screen.getByText("1 gasto do banco para conferir")).toBeTruthy();
    expect(screen.getByText("Transporte por app")).toBeTruthy(); // E8: the category first
    expect(screen.getByText(/^UBER DO BRASIL · /)).toBeTruthy();
    expect(screen.getByText("R$ 9")).toBeTruthy();
    expect(screen.getByText("UBER DO BRASIL · 28/11 · 22:30")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Trabalho" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Pessoal" })).toBeTruthy();
  });

  it("a possible duplicate says what it looks like and asks Mesmo gasto / Gastos diferentes", () => {
    ver([dup]);
    expect(screen.getByText(/Parece o mesmo que você anotou: Transporte · R\$ 9 · 27\/11 · 14:10/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mesmo gasto" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gastos diferentes" })).toBeTruthy();
  });

  it("an answer is sent, shown as done, and can be undone", async () => {
    const { onDecidir, onDesfazer } = ver([uber, dup]);
    fireEvent.click(screen.getByRole("button", { name: "Trabalho" }));
    await waitFor(() => expect(screen.getByText("Marcado como trabalho")).toBeTruthy());
    expect(onDecidir).toHaveBeenCalledWith(uber, "trabalho");
    expect(screen.getByText("1 gasto do banco para conferir")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(onDesfazer).toHaveBeenCalledWith(uber, "trabalho"));
    await waitFor(() => expect(screen.getByText("2 gastos do banco para conferir")).toBeTruthy());
  });

  it("a failed answer is said and nothing is marked", async () => {
    ver([uber], vi.fn().mockRejectedValue(new Error("x")));
    fireEvent.click(screen.getByRole("button", { name: "Pessoal" }));
    await waitFor(() => expect(screen.getByText("Não consegui salvar. Tenta de novo.")).toBeTruthy());
    expect(screen.queryByText("Marcado como pessoal")).toBeNull();
  });

  it("three at a time, the rest behind 'Ver mais'", () => {
    ver([1, 2, 3, 4, 5].map((i) => ({ ...uber, banco_id: `b${i}` })));
    expect(screen.getAllByRole("button", { name: "Trabalho" })).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Ver mais 2" }));
    expect(screen.getAllByRole("button", { name: "Trabalho" })).toHaveLength(5);
  });

  it("the most relevant first: this month, then the larger amounts (old ones behind Ver mais)", () => {
    const mes = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }).slice(0, 7);
    const velho = { ...uber, banco_id: "v", dia: "2020-01-05", valor: 500, nome: "VELHO" };
    const pequeno = { ...uber, banco_id: "p", dia: `${mes}-01`, valor: 5, nome: "PEQUENO" };
    const grande = { ...uber, banco_id: "g", dia: `${mes}-02`, valor: 50, nome: "GRANDE" };
    ver([velho, pequeno, grande]);
    const nomes = screen.getAllByText(/^(VELHO|PEQUENO|GRANDE) · /).map((e) => (e.textContent ?? "").split(" ·")[0]);
    expect(nomes).toEqual(["GRANDE", "PEQUENO", "VELHO"]);
  });

  it("looks at this month and the previous one", () => {
    expect(inicioMesAnterior("2026-11-01")).toBe("2026-10-01");
    expect(inicioMesAnterior("2027-01-01")).toBe("2026-12-01");
  });
});
