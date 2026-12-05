import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const k of ["select", "eq", "gte", "lte", "order", "limit", "maybeSingle", "single"]) q[k] = () => q;
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(ok);
  return { supabase: { from: () => q, rpc: () => Promise.resolve({ data: null, error: null }), auth: { getSession: vi.fn() } } };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));

import Rewards from "./Rewards";

describe("Patentes (05/12): only goals and patents, no benefits", () => {
  it("shows the patents and their goals without any benefit", async () => {
    render(<MemoryRouter><Rewards /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText("Patente Semente")).toBeInTheDocument());
    expect(screen.getByRole("heading", { name: "Patentes" })).toBeInTheDocument();
    for (const t of [/grátis/i, /Dubai/i, /vitalício/i, /Hall of Fame/i, /Workshops/i, /Mentoria/i, /Você desbloqueia/, /Recompensas conquistadas/]) {
      expect(screen.queryByText(t)).toBeNull();
    }
  });
});
