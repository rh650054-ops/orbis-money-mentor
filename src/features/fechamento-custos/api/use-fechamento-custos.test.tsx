import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

const resposta = vi.hoisted(() => ({ v: { data: null as unknown, error: null as unknown } }));
vi.mock("@/shared/api", () => ({
  supabase: { rpc: () => Promise.resolve(resposta.v) },
  createQueryKeys: (f: string) => ({ all: [f], list: (x: unknown) => [f, "list", x] }),
}));
import { useFechamentoCustos } from "./use-fechamento-custos";

const envolver = () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
};
const usar = () => renderHook(() => useFechamentoCustos("u1", "2026-11-30"), { wrapper: envolver() });

describe("point 6: a failure is never read as 'not released'", () => {
  it("not released (null): the old close", async () => {
    resposta.v = { data: null, error: null };
    const { result } = usar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("server without the function (migration not applied): the old close", async () => {
    resposta.v = { data: null, error: { code: "PGRST202", message: "not found" } };
    const { result } = usar();
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toBeNull();
  });

  it("any other failure is an error (the Fechamento does not run the old overwrite)", async () => {
    resposta.v = { data: null, error: { code: "57014", message: "timeout" } };
    const { result } = renderHook(() => useFechamentoCustos("u1", "2026-11-30"), { wrapper: envolver() });
    await waitFor(() => expect(result.current.isError).toBe(true), { timeout: 8000 });
  }, 10_000);

  it("the Fechamento shows and saves the old 'Mercadoria' line only after the server said 'not released'", () => {
    const tela = readFileSync(resolve(__dirname, "../../../components/defcon/DefconFechamento.tsx"), "utf8");
    expect(tela).toContain("const fluxoAntigo = qCustos.isSuccess && !custosCore;");
    expect(tela).toContain('const linhasVisiveis = fluxoAntigo ? linhas : linhas.filter((l) => l.origem !== "cmv");');
    expect(tela).toContain("for (const l of linhasVisiveis)");
    expect(tela).toContain("disabled={salvandoCustos || !custosCarregados || qCustos.isLoading}");
  });
});
