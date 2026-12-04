import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const emitidas: string[] = [];
const rpc = vi.fn(async (nome: string) => {
  if (nome === "vant_quick_disponivel") return { data: { interativo: true }, error: null };
  if (nome === "vant_quick_emitir") { emitidas.push(nome); return { data: { id: "c1", token: "vq1_x", expira_em: new Date(Date.now() + 30 * 864e5).toISOString() }, error: null }; }
  return { data: null, error: null };
});
vi.mock("@/shared/api", () => ({
  supabase: { rpc: (n: string) => rpc(n) },
  createQueryKeys: (f: string) => ({ byUser: (u: string) => [f, "user", u] }),
}));
const definirInterativo = vi.fn(async (_v: boolean) => true);
vi.mock("../api/ponte", () => ({ quick: { definirInterativo: (v: boolean) => definirInterativo(v), guardarCredencial: async () => true } }));

import { useCredencialQuick } from "./use-credencial-quick";

afterEach(() => { focusManager.setFocused(undefined); rpc.mockClear(); emitidas.length = 0; localStorage.clear(); definirInterativo.mockClear(); });

describe("VANT Quick: voltar ao app não duplica credencial", () => {
  it("re-checks eligibility on every return to the foreground, but issues the device credential only once", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0, refetchOnWindowFocus: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    renderHook(() => useCredencialQuick("conta-1"), { wrapper });
    await waitFor(() => expect(emitidas).toHaveLength(1));

    const perguntas = () => rpc.mock.calls.filter((c) => c[0] === "vant_quick_disponivel").length;
    for (let i = 0; i < 3; i++) {                    // the seller leaves and comes back three times
      const antes = perguntas();
      act(() => { focusManager.setFocused(false); });
      act(() => { focusManager.setFocused(true); });
      await waitFor(() => expect(perguntas()).toBe(antes + 1));
    }
    expect(emitidas).toHaveLength(1);               // no second credential
    expect(definirInterativo).not.toHaveBeenCalledWith(false); // the buttons were never switched off meanwhile
  });
});
