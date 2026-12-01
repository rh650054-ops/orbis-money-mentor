import { beforeEach, describe, expect, it, vi } from "vitest";
import { criarDemo } from "./demo";

let plataforma = "ios";
vi.mock("@capacitor/core", () => ({ Capacitor: { getPlatform: () => plataforma, isPluginAvailable: () => false }, registerPlugin: vi.fn() }));
import { definirContaFoco, vantFocus } from "./ponte";

const RICK = "79312077-3496-44b0-b543-4c9f81425425";

describe("VANT Focus demonstration (build without the native blocker, Rick 19:38)", () => {
  beforeEach(() => { localStorage.clear(); vantFocus._reiniciar(); plataforma = "ios"; });

  it("01/12: without VITE_FOCUS_DEMO=1 there is no demonstration, so a missing blocker never looks like a working one", async () => {
    definirContaFoco(RICK);
    expect(await vantFocus.estado()).toEqual({ disponivel: false });
  });

  it("only Rick's and the homologation account see it; nobody on the web", async () => {
    vi.stubEnv("VITE_FOCUS_DEMO", "1");
    definirContaFoco("outra-conta");
    expect(await vantFocus.estado()).toEqual({ disponivel: false });
    definirContaFoco(RICK);
    expect(await vantFocus.estado()).toMatchObject({ disponivel: true, demo: true });
    plataforma = "web"; vantFocus._reiniciar(); definirContaFoco(RICK);
    expect(await vantFocus.estado()).toEqual({ disponivel: false });
    vi.unstubAllEnvs();
  });

  it("the whole flow: permission, apps, DEFCON, access, re-block by itself, end", async () => {
    let t = 1_000_000;
    const d = criarDemo(RICK, () => t);
    expect((await d.autorizar()).autorizacao).toBe("aprovado");
    expect((await d.definirApps({ pacotes: ["instagram", "tiktok", "inventado"] })).apps).toBe(2);
    expect((await d.listarApps()).apps.filter((a) => a.escolhido).map((a) => a.nome)).toEqual(["Instagram", "TikTok"]);
    await expect(d.liberar({ minutos: 5, soApp: true })).rejects.toThrow("sem_sessao");
    expect((await d.iniciar()).ativo).toBe(true);
    expect((await d.liberar({ minutos: 5, soApp: true })).liberadoAte).toBe(t + 5 * 60_000);
    t += 5 * 60_000 + 1;
    const e = await d.estado();
    expect(e.ativo && !e.liberadoAte).toBe(true);  // re-blocked by itself
    expect((await d.encerrar({ motivo: "emergencia" })).ativo).toBe(false);
    expect((await d.eventos({ limpar: false })).eventos.map((x) => x.e)).toEqual(["inicio", "liberou_5", "rebloqueio", "saida_emergencia"]);
  });

  it("a session never stays on more than 16 h", async () => {
    let t = 0;
    const d = criarDemo(RICK, () => t);
    await d.autorizar(); await d.definirApps({ pacotes: ["x"] }); await d.iniciar();
    t += 16 * 60 * 60 * 1000 + 1;
    expect((await d.estado()).ativo).toBe(false);
  });
});
