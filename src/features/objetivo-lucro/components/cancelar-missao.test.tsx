/* 09/12 (Rick, P0 metas): a clear "Cancelar missão" next to "Editar missão"; cancelling deactivates
   the mission (never deletes it) — sales and history stay. */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const cancelar = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("../api/use-objetivo-lucro", () => ({
  useDesafioAtualQuery: () => ({ data: { id: "m1", status: "ativo", alvo: 10000, plano: [], custo_unid: 2.55, lucro_unid: 7.45 } }),
  useCancelarDesafioMutation: () => ({ mutate: cancelar, isPending: false }),
}));
vi.mock("./desafio-card", () => ({ DesafioCard: () => <div>card</div> }));
vi.mock("./dia-detalhe-sheet", () => ({ DiaDetalheSheet: () => null }));

import { MissaoAcoesSheet } from "./missao-acoes-sheet";

describe("cancelar missão", () => {
  it("fica ao lado de Editar e pede confirmação antes de cancelar", () => {
    const editar = vi.fn();
    render(<MissaoAcoesSheet open onOpenChange={() => {}} onEditar={editar} />);
    expect(screen.getByText("Editar missão")).toBeTruthy();
    fireEvent.click(screen.getByText("Cancelar missão"));
    expect(cancelar).not.toHaveBeenCalled();
    expect(screen.getByText(/Suas vendas, custos e histórico continuam/)).toBeTruthy();
    fireEvent.click(screen.getByText("Confirmar"));
    expect(cancelar).toHaveBeenCalledWith("m1", expect.anything());
  });
});
