import { beforeEach, describe, expect, it, vi } from "vitest";

const nativo = { estado: vi.fn(), liberar: vi.fn(), encerrar: vi.fn(), eventos: vi.fn() };
let plataforma = "web";
vi.mock("@capacitor/core", () => ({
  Capacitor: { getPlatform: () => plataforma, isPluginAvailable: (n: string) => n === "VantFocus" },
  registerPlugin: () => nativo,
}));
import { vantFocus } from "./ponte";

describe("VANT Focus bridge (base)", () => {
  beforeEach(() => { vantFocus._reiniciar(); vi.clearAllMocks(); });

  it("on the web (and the PWA) nothing is native: unavailable, no call", async () => {
    plataforma = "web";
    expect(await vantFocus.estado()).toEqual({ disponivel: false });
    expect(await vantFocus.eventos()).toEqual([]);
    expect(nativo.estado).not.toHaveBeenCalled();
  });

  it("on the iPhone it calls the plugin; minutes are whole numbers", async () => {
    plataforma = "ios";
    nativo.liberar.mockResolvedValue({ disponivel: true, ativo: true, liberadoAte: 1 });
    expect(await vantFocus.liberar(4.6)).toMatchObject({ liberadoAte: 1 });
    expect(nativo.liberar).toHaveBeenCalledWith({ minutos: 5, soApp: true });
  });

  it("a native failure never breaks the caller (the DEFCON keeps going)", async () => {
    plataforma = "ios";
    nativo.encerrar.mockRejectedValue(new Error("sem_sessao"));
    expect(await vantFocus.encerrar("emergencia")).toEqual({ disponivel: false });
    expect(nativo.encerrar).toHaveBeenCalledWith({ motivo: "emergencia" });
  });
});
