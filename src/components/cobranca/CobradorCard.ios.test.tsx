import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: async () => ({ data: [{ client_id: "c1", nome: "Carlos", telefone: "11987654321", valor: 9, metodo: "pix", hora: null, cobranca_id: null, cobranca_status: null, cobranca_link: null, cobranca_valor: null }], error: null }) },
}));
import { CobradorCard } from "./CobradorCard.ios";

describe("iPhone: end of the day", () => {
  it("shows what is missing and who took something, with nothing to charge", async () => {
    render(<CobradorCard userId="u1" faltouCair={9} />);
    expect(await screen.findByText("Carlos")).toBeInTheDocument();
    expect(screen.getByText("FALTOU CAIR HOJE")).toBeInTheDocument();
    expect(screen.queryAllByRole("button")).toEqual([]);
    expect(document.body.textContent).not.toMatch(/cobrar|gera o pix/i);
  });
});
