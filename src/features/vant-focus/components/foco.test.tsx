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
  rebloquear: vi.fn(), autorizar: vi.fn(), escolherApps: vi.fn(), definirApps: vi.fn(), listarApps: vi.fn(async () => []),
};
  return { estado, ponte };
});
vi.mock("../api/ponte", () => ({ vantFocus: ponte, definirContaFoco: () => {} }));
import { FocoLiberar } from "./foco-liberar";
import { FocoLinhaInicio } from "./foco-linha-inicio";
import { useFocoDefcon } from "../hooks/use-foco-defcon";

const envolver = (ui: ReactNode) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
function Espelho({ fase }: { fase: string }) { useFocoDefcon("u1", { loading: false, phase: fase, sessionDate: "2026-11-29" }); return null; }

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); Object.assign(estado, { ativo: true, apps: 2, disponivel: true }); });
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

describe("access request: wait, then 5-30 min, re-block by itself, emergency exit", () => {
  it("first request waits 5 s, then frees for the chosen minutes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    const botao = screen.getByRole("button", { name: /Aguarde 0:05/ });
    expect((botao as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText(/o próximo espera 1 minuto/)).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(5600); });
    fireEvent.click(screen.getByRole("button", { name: "30 min" }));
    fireEvent.click(screen.getByRole("button", { name: "Liberar por 30 min" }));
    await vi.waitFor(() => expect(ponte.liberar).toHaveBeenCalledWith(30));
  });
  it("a request from one app's block screen frees only that app (Rick, 19:20)", async () => {
    estado.pedidoUmApp = true;
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    await vi.waitFor(() => expect(screen.getByText(/Libera só o app que você tentou abrir/)).toBeTruthy());
    delete estado.pedidoUmApp;
  });
  it("the second request of the same DEFCON waits 1 minute", () => {
    localStorage.setItem("orbis_focus_sessao:s1", JSON.stringify({ pedidos: 1, esperaAte: null, emergencia: false }));
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    expect(screen.getByRole("button", { name: /Aguarde 1:00/ })).toBeTruthy();
  });
  it("emergency exit: confirmed, it releases until the end of this DEFCON", async () => {
    envolver(<FocoLiberar aberta onFechar={() => {}} sessao="s1" />);
    fireEvent.click(screen.getByRole("button", { name: "Saída de emergência" }));
    fireEvent.click(screen.getByRole("button", { name: "Desligar o bloqueio" }));
    await vi.waitFor(() => expect(ponte.encerrar).toHaveBeenCalledWith("emergencia"));
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem("orbis_focus_sessao:s1")!).emergencia).toBe(true));
  });
});
