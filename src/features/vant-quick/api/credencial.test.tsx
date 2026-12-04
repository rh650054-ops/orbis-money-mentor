import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider, focusManager } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

let liberado = false;
const rpc = vi.fn(async () => ({ data: { interativo: liberado }, error: null }));
vi.mock("@/shared/api", () => ({
  supabase: { rpc: (...a: unknown[]) => rpc(...(a as [])) },
  createQueryKeys: (f: string) => ({ byUser: (u: string) => [f, "user", u] }),
}));

import { useQuickDisponivel } from "./credencial";

afterEach(() => { focusManager.setFocused(undefined); rpc.mockClear(); liberado = false; });

describe("VANT Quick eligibility", () => {
  it("a release made while the app is open is seen when the app comes back to the foreground", async () => {
    // same defaults as the app's provider: no refetch on focus, data fresh for 30 s
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0, refetchOnWindowFocus: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useQuickDisponivel("conta-1"), { wrapper });
    await waitFor(() => expect(result.current.data).toBe(false));

    liberado = true;                              // the account is switched on on the server
    act(() => { focusManager.setFocused(false); });
    act(() => { focusManager.setFocused(true); }); // the seller reopens the app
    await waitFor(() => expect(result.current.data).toBe(true));
    expect(rpc).toHaveBeenCalledTimes(2);
  });
});
