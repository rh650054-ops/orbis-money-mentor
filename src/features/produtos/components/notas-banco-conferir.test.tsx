import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { mutate } = vi.hoisted(() => ({ mutate: vi.fn((_id: string, o?: { onSuccess?: () => void }) => o?.onSuccess?.()) }));
vi.mock("../api/use-notas-banco", () => ({
  useConfirmarNotaBanco: () => ({ mutate, isPending: false, isError: false, variables: undefined }),
}));

import { NotasBancoConferir } from "./notas-banco-conferir";
import { notasAConferir } from "../api/notas-conferir";

const resposta = { conferir: [{ loja: "Atacadão", data: "2026-11-29", valor: 50, candidatos: [
  { id: "farmacia", data: "2026-11-29", hora: "10:05:00", valor: 50, descricao: "FARMACIA", comerciante: null, banco: "Nubank" },
  { id: "atacado", data: "2026-11-29", hora: null, valor: 50, descricao: "ATACADAO", comerciante: "Atacadão", banco: "Nubank" },
] }] };

describe("custo pelas notas · bank match confirmed by the vendor (29/11/2026)", () => {
  it("offers every candidate and marks only the one the vendor picks", () => {
    render(<NotasBancoConferir notas={notasAConferir(resposta)} />);
    expect(screen.getByText(/achei essas saídas no seu extrato\. É essa\?/)).toBeTruthy();
    expect(screen.getByText("FARMACIA")).toBeTruthy();
    fireEvent.click(screen.getAllByText("É essa")[1]!);
    expect(mutate.mock.calls[0]?.[0]).toBe("atacado");
    expect(screen.getByText(/Atacadão marcada como Mercadoria/)).toBeTruthy();
  });

  it("'Não é nenhuma' changes nothing", () => {
    mutate.mockClear();
    render(<NotasBancoConferir notas={notasAConferir(resposta)} />);
    fireEvent.click(screen.getByText("Não é nenhuma"));
    expect(mutate).not.toHaveBeenCalled();
    expect(screen.getByText(/nada mudou no seu extrato/)).toBeTruthy();
  });

  it("an old server without the list asks nothing", () => {
    expect(notasAConferir({ conciliados: 1 })).toEqual([]);
    const { container } = render(<NotasBancoConferir notas={notasAConferir(null)} />);
    expect(container.innerHTML).toBe("");
  });
});
