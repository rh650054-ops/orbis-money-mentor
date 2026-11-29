import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CalotesPendentes } from "./calotes-pendentes";
import { caloteDiaSchema, type CaloteDia } from "../api/calotes-schema";

const d: CaloteDia = caloteDiaSchema.parse({ dia: "2026-11-28", original: 50, recebido: 0, perda: 0, pendente: 50 });
const parte: CaloteDia = caloteDiaSchema.parse({ dia: "2026-11-27", original: 40, recebido: 10, perda: 0, pendente: 30 });
const sp = (s: string) => s.replace(/\u00a0/g, " ");

describe("Resumo · A receber (E7, 29/11/2026)", () => {
  it("nothing pending: no card", () => {
    const { container } = render(<CalotesPendentes dias={[]} onBaixar={vi.fn()} onDesfazer={vi.fn()} />);
    expect(container.innerHTML).toBe("");
  });

  it("each day with what is pending, Recebi and Não vai pagar", () => {
    render(<CalotesPendentes dias={[d, parte]} onBaixar={vi.fn()} onDesfazer={vi.fn()} />);
    expect(sp(screen.getByText(/A receber ·/).textContent ?? "")).toBe("A receber · R$ 80");
    expect(screen.getByText("Vendas de 28/11")).toBeTruthy();
    expect(sp(screen.getByText(/já recebeu/).textContent ?? "")).toBe("de R$ 40, já recebeu R$ 10");
    expect(screen.getAllByRole("button", { name: "Recebi" })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: "Não vai pagar" })).toHaveLength(2);
  });

  it("an answer is sent, shown, and can be undone with the id the server gave", async () => {
    const onBaixar = vi.fn().mockResolvedValue("id-1");
    const onDesfazer = vi.fn().mockResolvedValue(undefined);
    render(<CalotesPendentes dias={[d]} onBaixar={onBaixar} onDesfazer={onDesfazer} />);
    fireEvent.click(screen.getByRole("button", { name: "Não vai pagar" }));
    await waitFor(() => expect(screen.getByText("Marcado como calote")).toBeTruthy());
    expect(onBaixar).toHaveBeenCalledWith(d, "perda", 50);
    expect(screen.getByText("Tudo resolvido")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
    await waitFor(() => expect(onDesfazer).toHaveBeenCalledWith("id-1"));
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Recebi" })).toHaveLength(1));
  });

  it("says when the bank shows money that came in after the day", () => {
    render(<CalotesPendentes dias={[{ ...d, banco_depois: 20 }]} onBaixar={vi.fn()} onDesfazer={vi.fn()} />);
    expect(sp(screen.getByText(/de Pix depois do DEFCON/).textContent ?? "")).toBe("Entrou R$ 20 de Pix depois do DEFCON. Confira se é deste dia.");
  });

  it("one tap settles exactly what the bank shows; never more than is pending", async () => {
    const onBaixar = vi.fn().mockResolvedValue("id-2");
    render(<CalotesPendentes dias={[{ ...d, banco_depois: 20 }, { ...parte, banco_depois: 99 }]} onBaixar={onBaixar} onDesfazer={vi.fn()} />);
    const botoes = screen.getAllByRole("button", { name: /^Recebi R\$/ });
    expect(sp(botoes[0]?.textContent ?? "")).toBe("Recebi R$ 20");
    expect(sp(botoes[1]?.textContent ?? "")).toBe("Recebi R$ 30");
    fireEvent.click(botoes[0]!);
    await waitFor(() => expect(onBaixar).toHaveBeenCalledWith({ ...d, banco_depois: 20 }, "recebido", 20));
  });

  it("a failed answer is said and nothing is marked", async () => {
    render(<CalotesPendentes dias={[d]} onBaixar={vi.fn().mockRejectedValue(new Error("x"))} onDesfazer={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Recebi" }));
    await waitFor(() => expect(screen.getByText("Não consegui salvar. Tenta de novo.")).toBeTruthy());
    expect(screen.queryByText("Recebido hoje")).toBeNull();
  });
});
