import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signOut: vi.fn(async () => ({})), getSession: vi.fn(async () => ({ data: { session: null } })), onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe() {} } } })) } },
}));

import { diaOfflinePendente, useAuth } from "./useAuth";
import { renderHook } from "@testing-library/react";

describe("sign-out never loses pending offline sales (build 46)", () => {
  beforeEach(() => localStorage.clear());

  it("an offline day not sent yet stays; preferences, a sent day and the display cache go", async () => {
    localStorage.setItem("orbis_dia_offline_A_2026-12-05", JSON.stringify({ synced_at: null, sales: [{ id: "1", amount: 20 }], approaches: 3 }));
    localStorage.setItem("orbis_dia_offline_A_2026-12-04", JSON.stringify({ synced_at: "2026-12-04T23:00:00Z", sales: [{ id: "2" }] }));
    localStorage.setItem("orbis_tour_visto_A", "1");
    localStorage.setItem("vant_cache_A_dashboard", JSON.stringify({ salvoEm: 1, dados: [] }));
    const { result } = renderHook(() => useAuth());
    await result.current.signOut();
    expect(localStorage.getItem("orbis_dia_offline_A_2026-12-05")).not.toBeNull();
    expect(localStorage.getItem("orbis_dia_offline_A_2026-12-04")).toBeNull();
    expect(localStorage.getItem("orbis_tour_visto_A")).toBeNull();
    expect(localStorage.getItem("vant_cache_A_dashboard")).toBeNull();
  });

  it("an empty or unreadable day: empty goes, unreadable stays (never risk a sale)", () => {
    localStorage.setItem("orbis_dia_offline_A_x", JSON.stringify({ synced_at: null, sales: [], approaches: 0 }));
    localStorage.setItem("orbis_dia_offline_A_y", "{quebrado");
    expect(diaOfflinePendente("orbis_dia_offline_A_x")).toBe(false);
    expect(diaOfflinePendente("orbis_dia_offline_A_y")).toBe(true);
  });
});
