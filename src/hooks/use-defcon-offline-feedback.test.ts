import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

/* 09/12/2026: in the offline DEFCON the sale sound and haptic play only once the sale is kept on the
   phone (the persistent copy the sync later sends), never at the tap and never if nothing was kept. */
const salvar = vi.hoisted(() => ({ pendentes: [] as ((ok: boolean) => void)[] }));
const feedback = vi.hoisted(() => ({ preparar: 0, vendas: [] as (string | null | undefined)[], blocos: [] as { chave: string; fimMs?: number | null }[] }));
vi.mock("@/shared/lib/offline-day", async (original) => ({
  ...(await original<typeof import("@/shared/lib/offline-day")>()),
  carregarDiaOffline: () => null,
  salvarDiaOffline: () => new Promise<boolean>((ok) => { salvar.pendentes.push(ok); }),
}));
vi.mock("@/shared/lib/feedback-venda", () => ({
  preparar: () => { feedback.preparar += 1; },
  vendaSalva: (id?: string | null) => { feedback.vendas.push(id); return true; },
  blocoEncerrado: (o: { chave: string; fimMs?: number | null }) => { feedback.blocos.push(o); return true; },
}));

import { useDefconOffline } from "./useDefconOffline";

const montar = async () => {
  const h = renderHook(() => useDefconOffline("u1"));
  await waitFor(() => expect(h.result.current.dailyGoal).toBeGreaterThan(0));
  return h;
};
const responder = async (ok: boolean) => { await act(async () => { salvar.pendentes.splice(0).forEach((f) => f(ok)); await Promise.resolve(); }); };

beforeEach(() => { salvar.pendentes.length = 0; feedback.preparar = 0; feedback.vendas.length = 0; feedback.blocos.length = 0; localStorage.clear(); });

describe("offline DEFCON: sale feedback waits for the sale to be kept", () => {
  it("the tap only unlocks the audio; the sound comes when the phone has kept the sale", async () => {
    const h = await montar();
    await act(async () => { await h.result.current.addSale(20, "pix"); });
    expect(feedback.preparar).toBe(1);
    expect(feedback.vendas).toEqual([]);           // not saved yet: silence
    expect(h.result.current.totalSold).toBe(20);   // the screen already shows it
    await responder(true);
    expect(feedback.vendas).toHaveLength(1);
    expect(feedback.vendas[0]).toMatch(/^off_/);
  });

  it("nothing was kept (both stores failed): no sound, no haptic", async () => {
    const h = await montar();
    await act(async () => { await h.result.current.addSale(20, "dinheiro"); });
    await responder(false);
    expect(feedback.vendas).toEqual([]);
  });

  it("three sales in a row: three announcements, each with its own sale id", async () => {
    const h = await montar();
    for (const v of [10, 20, 30]) await act(async () => { await h.result.current.addSale(v, "dinheiro"); });
    await responder(true);
    expect(new Set(feedback.vendas).size).toBe(3);
  });

  it("a tip is not a sale: no sale sound", async () => {
    const h = await montar();
    await act(async () => { await h.result.current.addTip(5); });
    await responder(true);
    expect(feedback.preparar).toBe(0);
    expect(feedback.vendas).toEqual([]);
  });
});
