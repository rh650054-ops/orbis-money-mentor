/* 09/12 (Rick): sound + vibration after a sale and at the end of each block. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const plat = { v: "ios" as "ios" | "android" | "web" };
const vibrar = vi.fn(async (_tipo: string) => {});
const playSale = vi.fn(async () => {});
const playSuccess = vi.fn(async () => {});
vi.mock("@/shared/lib/platform", () => ({ plataforma: () => plat.v }));
vi.mock("../api/ponte", () => ({ quick: { vibrar: (t: string) => vibrar(t) } }));
vi.mock("@/shared/lib/celebration-sounds", () => ({ celebrationSounds: { playSale: () => playSale(), playSuccess: () => playSuccess() } }));

import { avisoFimDoBloco, feedbackFimDoBloco, feedbackVenda } from "./feedback";

beforeEach(() => { vibrar.mockClear(); playSale.mockClear(); playSuccess.mockClear(); });

describe("feedback do dia de vendas", () => {
  it("iPhone: a sale plays the sale sound and taps the Taptic Engine", () => {
    plat.v = "ios";
    feedbackVenda();
    expect(playSale).toHaveBeenCalledTimes(1);
    expect(vibrar).toHaveBeenCalledWith("venda");
  });

  it("Android/web: navigator.vibrate", () => {
    plat.v = "android";
    const v = vi.fn();
    Object.defineProperty(navigator, "vibrate", { value: v, configurable: true });
    feedbackVenda();
    expect(v).toHaveBeenCalledWith(18);
    feedbackFimDoBloco();
    expect(v).toHaveBeenCalledWith([60, 50, 120]);
    expect(vibrar).not.toHaveBeenCalled();
  });

  it("end of a block: success sound + strong vibration; the notice says what to do", () => {
    plat.v = "ios";
    feedbackFimDoBloco();
    expect(playSuccess).toHaveBeenCalledTimes(1);
    expect(vibrar).toHaveBeenCalledWith("bloco");
    expect(avisoFimDoBloco(3, 8)).toEqual({ titulo: "Bloco 3 de 8 encerrado", texto: "Abra o VANT para ver como foi e começar o próximo bloco." });
    expect(avisoFimDoBloco(8, 8).texto).toContain("Último bloco");
  });
});
