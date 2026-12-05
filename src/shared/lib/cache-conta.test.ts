import { beforeEach, describe, expect, it } from "vitest";
import { apagarCacheConta, guardarCacheConta, lerCacheConta, quandoFoiSalvo, semConexao, VALIDADE_CACHE_MS } from "./cache-conta";

describe("cache da conta (offline, build 46)", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the last valid data of the account and gives it back", () => {
    guardarCacheConta("A", "dashboard", { nome: "Rick", meta: 6000 }, 1000);
    expect(lerCacheConta("A", "dashboard", 2000)).toEqual({ salvoEm: 1000, dados: { nome: "Rick", meta: 6000 } });
  });
  it("another account never reads it", () => {
    guardarCacheConta("A", "dashboard", { nome: "Rick" });
    expect(lerCacheConta("B", "dashboard")).toBeNull();
  });
  it("too old: not shown (indisponível, never stale numbers as current)", () => {
    guardarCacheConta("A", "dashboard", { nome: "Rick" }, 0);
    expect(lerCacheConta("A", "dashboard", VALIDADE_CACHE_MS + 1)).toBeNull();
  });
  it("sign-out removes only that account's display cache, never pending offline sales", () => {
    guardarCacheConta("A", "dashboard", 1);
    guardarCacheConta("B", "dashboard", 2);
    localStorage.setItem("orbis_dia_offline_A_2026-12-05", JSON.stringify({ synced_at: null }));
    apagarCacheConta("A");
    expect(lerCacheConta("A", "dashboard")).toBeNull();
    expect(lerCacheConta("B", "dashboard")?.dados).toBe(2);
    expect(localStorage.getItem("orbis_dia_offline_A_2026-12-05")).not.toBeNull();
  });
  it("tells a missing connection from a server refusal", () => {
    expect(semConexao({ message: "TypeError: Failed to fetch" })).toBe(true);
    expect(semConexao({ message: "permission denied for table profiles" })).toBe(false);
    expect(semConexao(null)).toBe(false);
  });
  it("says when the data was valid", () => {
    const agora = Date.UTC(2026, 11, 5, 15, 0);   // 12:00 in Brasília
    expect(quandoFoiSalvo(Date.UTC(2026, 11, 5, 10, 42), agora)).toBe("07:42");
    expect(quandoFoiSalvo(Date.UTC(2026, 11, 5, 0, 10), agora)).toBe("ontem 21:10");
  });
});
