import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tocarAteOFim } from "./tocar-audio";

const falso = (play = () => Promise.resolve()) => ({ src: "", currentTime: 0, ended: false, play, onended: null, onerror: null, onpause: null, onplaying: null }) as unknown as HTMLAudioElement;
const disparar = (a: HTMLAudioElement, nome: "onended" | "onerror" | "onpause" | "onplaying") => (a[nome] as unknown as (() => void) | null)?.();

describe("tocarAteOFim: the voice screen never waits forever", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("plays to the end", async () => {
    const a = falso();
    const p = tocarAteOFim(a, "x");
    disparar(a, "onplaying");
    (a as { ended: boolean }).ended = true;
    disparar(a, "onpause"); // browsers fire pause right before ended
    disparar(a, "onended");
    await expect(p).resolves.toBe("terminou");
  });

  it("iPhone pauses the audio in the middle: comes back instead of hanging", async () => {
    const a = falso();
    const p = tocarAteOFim(a, "x");
    disparar(a, "onplaying");
    disparar(a, "onpause");
    await expect(p).resolves.toBe("interrompida");
  });

  it("audio frozen with no event at all: comes back when it stops advancing", async () => {
    const a = falso();
    const p = tocarAteOFim(a, "x", 1000);
    disparar(a, "onplaying");
    a.currentTime = 1;
    await vi.advanceTimersByTimeAsync(1000);
    a.currentTime = 2;
    await vi.advanceTimersByTimeAsync(1000);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(p).resolves.toBe("interrompida");
  });

  it("play refused by the browser", async () => {
    await expect(tocarAteOFim(falso(() => Promise.reject(new Error("NotAllowed"))), "x")).resolves.toBe("falhou");
  });
});
