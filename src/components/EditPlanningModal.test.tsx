import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => {
  const vazio = { data: null, error: null };
  const q: Record<string, unknown> = {};
  for (const m of ["select", "eq", "update", "insert", "delete", "in", "upsert"]) q[m] = () => q;
  q.maybeSingle = async () => vazio;
  q.then = (r: (v: typeof vazio) => unknown) => Promise.resolve(vazio).then(r);
  return { supabase: { from: () => q, rpc: async () => vazio } };
});

import { EditPlanningModal } from "./EditPlanningModal";

describe("Editar planejamento — botão Salvar alcançável em celular pequeno", () => {
  it("o modal rola: nenhuma classe da tela desliga a rolagem do dialog (antes: overflow-hidden escondia o Salvar)", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EditPlanningModal userId="u-1" isOpen onClose={() => {}} />
      </QueryClientProvider>,
    );
    const dialog = await screen.findByRole("dialog");
    expect(dialog.className).toMatch(/overflow-y-auto/);
    expect(dialog.className).not.toMatch(/(^|\s)overflow-hidden(\s|$)/);
    expect(screen.getByRole("button", { name: "Salvar" })).toBeTruthy();
  });
});
