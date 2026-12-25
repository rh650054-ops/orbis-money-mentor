import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

const salvos: unknown[] = [];
vi.mock("../api/ponte", () => ({ temQuick: () => true, quick: { salvarMes: async (m: unknown) => { salvos.push(m); } } }));
vi.mock("../api/mes", () => ({
  useDadosMes: (conta: string | null) => ({
    data: conta ? { hoje: "2026-12-02", missao: null, meta: 6000, diasTrabalho: ["monday", "saturday"], vendidoPorDia: { "2026-12-01": 1215, "2026-12-02": 25 } } : undefined,
  }),
}));
import { useEspelhoMes } from "./use-espelho-mes";

describe("useEspelhoMes", () => {
  beforeEach(() => { salvos.length = 0; });
  it("writes the month payload for the signed-in account (with or without a DEFCON)", async () => {
    renderHook(() => useEspelhoMes("u1"));
    await waitFor(() => expect(salvos).toHaveLength(1));
    expect(salvos[0]).toMatchObject({ conta: "u1", mes: "2026-12", ateOntem: 1215, doDia: 25, meta: 6000, diasTrabalho: [2, 7] });
  });
  it("writes nothing without an account", async () => {
    renderHook(() => useEspelhoMes(null));
    await new Promise((r) => setTimeout(r, 20));
    expect(salvos).toHaveLength(0);
  });
});
