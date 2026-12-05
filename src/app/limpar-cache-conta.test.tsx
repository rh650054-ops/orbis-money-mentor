import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let usuario: { id: string } | null = { id: "A" };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: usuario, loading: false }) }));
import { LimparCacheAoTrocarConta } from "./limpar-cache-conta";

describe("shared phone: another account never sees cached data (build 46)", () => {
  it("drops every cached answer when the account changes, keeps it on re-renders of the same account", () => {
    const qc = new QueryClient();
    const ui = () => <QueryClientProvider client={qc}><LimparCacheAoTrocarConta /></QueryClientProvider>;
    const { rerender } = render(ui());
    qc.setQueryData(["objetivo-lucro", "atual"], { alvo: 10000 });
    rerender(ui());
    expect(qc.getQueryData(["objetivo-lucro", "atual"])).toEqual({ alvo: 10000 });
    usuario = { id: "B" };
    rerender(ui());
    expect(qc.getQueryData(["objetivo-lucro", "atual"])).toBeUndefined();
    qc.setQueryData(["x"], 1);
    usuario = null;
    rerender(ui());
    expect(qc.getQueryData(["x"])).toBeUndefined();
  });
});
