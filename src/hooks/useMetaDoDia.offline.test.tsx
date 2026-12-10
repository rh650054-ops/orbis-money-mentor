// 10/12 (Rick): a custom goal saved with a connection is kept on the phone at once, so the offline
// DEFCON uses it without a visit to the Dashboard.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { hojeBR, metaDiaLembrada } from "@/shared/lib/offline-day";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (f: string, a?: object) => rpc(f, a) } }));
import { useMetaDoDia } from "./useMetaDoDia";

const linha = (meta: number, origem: string) => ({ dia: hojeBR(), meta, ritmo: 500, status: "folga", origem, horas: 6 });

describe("useMetaDoDia — custom goal on the phone at once (10/12)", () => {
  beforeEach(() => { localStorage.clear(); rpc.mockReset(); });
  it("saving 'Quer outra meta diária hoje?' writes the new goal for the offline DEFCON before any refetch", async () => {
    let gravou = false;
    rpc.mockImplementation(async (f: string) => {
      if (f === "meta_hoje_definir") { gravou = true; return { data: linha(900, "personalizada"), error: null }; }
      // the read of today's goal never answers after the save: only the save itself can write it
      if (f === "meta_do_dia") return gravou ? new Promise(() => {}) : { data: linha(500, "planejamento"), error: null };
      return { data: null, error: null };
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useMetaDoDia("u1", hojeBR()), { wrapper });
    await waitFor(() => expect(metaDiaLembrada("u1")).toBe(500));
    await act(async () => { await result.current.definirHoje.mutateAsync({ meta: 900, horas: 6 }); });
    expect(metaDiaLembrada("u1")).toBe(900);
  });
});
