import { act, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/shared/api", () => ({ createQueryKeys: (f: string) => ({ all: [f] }) }));
const { estado, ponte } = vi.hoisted(() => {
  const estado = { disponivel: true, autorizacao: "aprovado", apps: 2, categorias: 0, sites: 0, ativo: true } as Record<string, unknown>;
  const ponte = {
  estado: vi.fn(async () => ({ ...estado })),
  iniciar: vi.fn(async () => ({ ...estado, ativo: true })),
  encerrar: vi.fn(async () => ({ ...estado, ativo: false })),
  liberar: vi.fn(async (m: number, _so?: boolean) => ({ ...estado, liberadoAte: Date.now() + m * 60_000 })),
  rebloquear: vi.fn(), autorizar: vi.fn(), abrirAjustes: vi.fn(async () => true), configurar: vi.fn(), escolherUm: vi.fn(), escolherApps: vi.fn(), definirApps: vi.fn(), listarApps: vi.fn(async () => []),
};
  return { estado, ponte };
});
vi.mock("../api/ponte", () => ({ vantFocus: ponte, definirContaFoco: () => {} }));
import { FocoLiberar } from "./foco-liberar";
import { FocoLinhaInicio } from "./foco-linha-inicio";
import { FocoAoVivo } from "./foco-ao-vivo";
import { FocoConfigurar } from "./foco-configurar";
import { useFocoDefcon } from "../hooks/use-foco-defcon";

const envolver = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
function Espelho({ fase }: { fase: string }) { useFocoDefcon("u1", { loading: false, phase: fase, sessionDate: "2026-11-29" }); return null; }

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); Object.assign(estado, { ativo: true, apps: 2, disponivel: true, autorizacao: "aprovado" }); });
afterEach(() => vi.useRealTimers());

describe("VANT Focus follows the DEFCON", () => {
  it("DEFCON running and nothing blocked yet → blocks; DEFCON finished → releases", async () => {
    estado.ativo = false;
    const r = envolver(<Espelho fase="running" />);
    await vi.waitFor(() => expect(ponte.iniciar).toHaveBeenCalledTimes(1));
    estado.ativo = true;
    r.unmount();
    envolver(<Espelho fase="finished" />);
    await vi.waitFor(() => expect(ponte.encerrar).toHaveBeenCalledWith("fim"));
  });
  it("after the emergency exit of this session, the DEFCON does not block again", async () => {
    estado.ativo = false;
    localStorage.setItem("orbis_focus_sessao:u1:2026-11-29", JSON.stringify({ pedidos: 1, esperaAte: null, emergencia: true }));
    envolver(<Espelho fase="running" />);
    await vi.waitFor(() => expect(ponte.estado).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(ponte.iniciar).not.toHaveBeenCalled();
  });
  it("on the web the start screen shows nothing", async () => {
    estado.disponivel = false;
    const { container } = envolver(<FocoLinhaInicio conta="u1" />);
    await vi.waitFor(() => expect(ponte.estado).toHaveBeenCalled());
    expect(container.textContent).toBe("");
  });
});

describe("access request 2.0: scope, reflection wait, 5-30 min, emergency exit", () => {
  it("all apps: the first request waits 5 s on the ring, then frees for the chosen minutes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    expect(screen.getByText(/o próximo espera 1 minuto/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Todos os apps bloqueados/ }));
    expect(screen.getByText(/alcançar sua meta/)).toBeTruthy();
    expect(document.querySelector('img[src="/vant-focus-emblema.png"]')).toBeTruthy();
    const botao = screen.getByRole("button", { name: /Aguarde 0:05/ });
    expect((botao as HTMLButtonElement).disabled).toBe(true);
    await act(async () => { vi.advanceTimersByTime(5600); });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    fireEvent.click(screen.getByRole("button", { name: "30 min" }));
    fireEvent.click(screen.getByRole("button", { name: "Liberar por 30 min" }));
    await vi.waitFor(() => expect(ponte.liberar).toHaveBeenCalledWith(30, false));
  });
  it("a request from one app's block screen can free only that app", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    estado.pedidoUmApp = true;
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    const so = await screen.findByRole("button", { name: /O app que você tentou abrir/ });
    fireEvent.click(so);
    await act(async () => { vi.advanceTimersByTime(5600); });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText(/Libera só o app escolhido/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Liberar por 10 min" }));
    await vi.waitFor(() => expect(ponte.liberar).toHaveBeenCalledWith(10, true));
    delete estado.pedidoUmApp;
  });
  it("the second request of the same DEFCON waits 1 minute", () => {
    localStorage.setItem("orbis_focus_sessao:s1", JSON.stringify({ pedidos: 1, esperaAte: null, emergencia: false }));
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    fireEvent.click(screen.getByRole("button", { name: /Todos os apps bloqueados/ }));
    expect(screen.getByRole("button", { name: /Aguarde 1:00/ })).toBeTruthy();
  });
  it("cancel at any time: 'Voltar a vender' closes without freeing anything", () => {
    const fechar = vi.fn();
    envolver(<FocoLiberar aberta onFechar={fechar} sessao="s1" />);
    fireEvent.click(screen.getByRole("button", { name: /Todos os apps bloqueados/ }));
    fireEvent.click(screen.getByRole("button", { name: "Voltar a vender" }));
    expect(fechar).toHaveBeenCalled();
    expect(ponte.liberar).not.toHaveBeenCalled();
  });
  it("emergency exit: confirmed, it releases until the end of this DEFCON", async () => {
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    fireEvent.click(screen.getByRole("button", { name: "Saída de emergência" }));
    fireEvent.click(screen.getByRole("button", { name: "Desligar o bloqueio" }));
    await vi.waitFor(() => expect(ponte.encerrar).toHaveBeenCalledWith("emergencia"));
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem("orbis_focus_sessao:s1")!).emergencia).toBe(true));
  });
});

describe("DEFCON seal and setup", () => {
  it("Focus on: compact seal with the number of apps", async () => {
    envolver(<FocoAoVivo sessao="u1:2026-12-01" />);
    expect(await screen.findByText("Focus ativo")).toBeTruthy();
    expect(screen.getByText(/2 apps/)).toBeTruthy();
    expect(document.querySelector('img[src="/vant-focus-emblema.png"]')).toBeTruthy();  // same mark as the shield
  });
  it("permission taken away while Focus is on for the account → seal sends to Settings", async () => {
    Object.assign(estado, { ativo: false, autorizacao: "revogado" });
    envolver(<FocoAoVivo sessao="u1:2026-12-01" />);
    fireEvent.click(await screen.findByRole("button", { name: /Permissão do Tempo de Uso retirada/ }));
    expect(ponte.abrirAjustes).toHaveBeenCalled();
  });
  it("setup sheet: with the permission given, the button opens Settings instead of asking again", async () => {
    envolver(<FocoConfigurar aberta onFechar={() => {}} conta="u1" />);
    fireEvent.click(await screen.findByRole("button", { name: /Ajustes/ }));
    expect(ponte.abrirAjustes).toHaveBeenCalled();
    expect(ponte.autorizar).not.toHaveBeenCalled();
  });
});

describe("10/12 — Focus reachable during the whole DEFCON (homologation of build 48)", () => {
  it("DEFCON started without the Focus: the seal offers 'Ativar Focus' and the mirror then blocks (timer untouched)", async () => {
    Object.assign(estado, { ativo: false });
    localStorage.setItem("orbis_focus_ligado:u1", "0");
    envolver(<FocoAoVivo sessao="u1:2026-12-10" />);
    fireEvent.click(await screen.findByRole("button", { name: /Ativar Focus/ }));
    expect(localStorage.getItem("orbis_focus_ligado:u1")).toBe("1");
    envolver(<Espelho fase="running" />);
    await vi.waitFor(() => expect(ponte.iniciar).toHaveBeenCalledTimes(1));
    expect(ponte.encerrar).not.toHaveBeenCalled();
  });
  it("after the emergency exit: 'Reativar' undoes it for this DEFCON and keeps the request count", async () => {
    Object.assign(estado, { ativo: false });
    localStorage.setItem("orbis_focus_sessao:u1:2026-12-10", JSON.stringify({ pedidos: 2, esperaAte: null, emergencia: true }));
    envolver(<FocoAoVivo sessao="u1:2026-12-10" />);
    fireEvent.click(await screen.findByRole("button", { name: /Reativar/ }));
    expect(JSON.parse(localStorage.getItem("orbis_focus_sessao:u1:2026-12-10")!)).toEqual({ pedidos: 2, esperaAte: null, emergencia: false });
  });
  it("Focus on: 'Gerenciar apps' is always there, and the setup cannot switch the Focus off", async () => {
    envolver(<FocoAoVivo sessao="u1:2026-12-10" />);
    fireEvent.click(await screen.findByRole("button", { name: /Gerenciar aplicativos/ }));
    expect(await screen.findByText(/O Focus está ligado/)).toBeTruthy();
    expect(screen.queryByRole("switch")).toBeNull();
  });
});

