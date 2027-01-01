/* The question at the end of a day with sales (01/01/2027): who sees it, once, and what each answer does. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AvisoNoFim, cabePerguntar } from "./components/aviso-no-fim";
import { voltaKeys } from "./api/use-volta";
import type { Volta } from "./types";

const m = vi.hoisted(() => ({ rpc: vi.fn(), nativo: false, inscrever: vi.fn(), guardar: vi.fn(() => Promise.resolve()), suporte: true, toast: vi.fn(), falha: vi.fn() }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => m.nativo, getPlatform: () => (m.nativo ? "android" : "web") } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: m.rpc } }));
vi.mock("@/shared/hooks/use-toast", () => ({ toast: m.toast }));
vi.mock("@/shared/lib/avisar", () => ({ avisar: { usuario: m.falha, silencioso: vi.fn(), erro: vi.fn() } }));
vi.mock("@/features/comeco", async () => ({
  PedirAviso: (await vi.importActual<typeof import("@/features/comeco/components/pedir-aviso")>("@/features/comeco/components/pedir-aviso")).PedirAviso,
  temSuporte: () => m.suporte, inscreverNoAviso: m.inscrever, guardarTextos: m.guardar,
}));

const volta = (v: Partial<Volta> = {}): Volta => ({
  hoje: "2026-12-31", ultima: "2026-12-31", parado: 0, parada: false, volta: null, hora: 9, terceiro: "2027-01-05", setimo: "2027-01-09",
  dias: [], ligado: true, tem_aviso: false, chave: "B", lugar: 98, melhor_dia: null, melhor_hora: null, mercadoria: null, ...v,
});
const sair = vi.fn();
function abrir(v: Volta | null, saindo = true) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  qc.setQueryData(voltaKeys.byUser("u"), v);
  return render(<QueryClientProvider client={qc}><AvisoNoFim userId="u" saindo={saindo} onSair={sair}><p>relatório</p></AvisoNoFim></QueryClientProvider>);
}

beforeEach(() => {
  localStorage.clear(); m.nativo = false; m.suporte = true;
  for (const f of [m.rpc, m.inscrever, m.toast, m.falha, sair]) f.mockReset();
  m.rpc.mockResolvedValue({ data: volta({ tem_aviso: true }), error: null });
  vi.stubGlobal("Notification", { permission: "default" });
});
afterEach(() => vi.unstubAllGlobals());

describe("pergunta do aviso no fim do dia", () => {
  it.each<[string, Volta | null, boolean]>([
    ["vendeu hoje", volta(), true], ["não é assinante ou está desligado", null, false], ["fechou o dia sem vender", volta({ ultima: "2026-12-30" }), false],
    ["já tem o aviso", volta({ tem_aviso: true }), false], ["desligou em Configurações", volta({ ligado: false }), false], ["servidor sem chave", volta({ chave: null }), false],
  ])("%s", (_nome, v, esperado) => expect(cabePerguntar("u", v)).toBe(esperado));

  it("app da loja, celular sem suporte e aviso bloqueado: não pergunta", () => {
    m.nativo = true; expect(cabePerguntar("u", volta())).toBe(false);
    m.nativo = false; m.suporte = false; expect(cabePerguntar("u", volta())).toBe(false);
    m.suporte = true; vi.stubGlobal("Notification", { permission: "denied" }); expect(cabePerguntar("u", volta())).toBe(false);
  });

  it("sim: liga, guarda as palavras no celular e sai", async () => {
    m.inscrever.mockResolvedValue({ resposta: "liberado", endpoint: "https://fcm.googleapis.com/x" });
    abrir(volta());
    fireEvent.click(screen.getByRole("button", { name: "PODE ME CHAMAR" }));
    await waitFor(() => expect(sair).toHaveBeenCalledTimes(1));
    expect(m.rpc).toHaveBeenCalledWith("volta_ligar", { p_ligado: true, p_endpoint: "https://fcm.googleapis.com/x" });
    expect(m.guardar).toHaveBeenCalled();
    expect(m.toast).toHaveBeenCalled();
  });

  it("agora não: sai sem ligar nada e nunca mais pergunta", () => {
    const { unmount } = abrir(volta());
    fireEvent.click(screen.getByRole("button", { name: "agora não" }));
    expect(sair).toHaveBeenCalledTimes(1);
    expect(m.inscrever).not.toHaveBeenCalled();
    unmount();
    abrir(volta());
    expect(screen.queryByRole("button", { name: "PODE ME CHAMAR" })).not.toBeInTheDocument();
    expect(sair).toHaveBeenCalledTimes(2);
  });

  it("disse sim e falhou: avisa onde ligar e não prende a pessoa", async () => {
    m.inscrever.mockRejectedValue(new Error("sem sinal"));
    abrir(volta());
    fireEvent.click(screen.getByRole("button", { name: "PODE ME CHAMAR" }));
    await waitFor(() => expect(sair).toHaveBeenCalledTimes(1));
    expect(m.falha).toHaveBeenCalledWith(expect.stringContaining("Configurações"), null, expect.any(String));
  });

  it("enquanto lê o relatório, nada pergunta nem sai", () => {
    abrir(volta(), false);
    expect(screen.getByText("relatório")).toBeInTheDocument();
    expect(sair).not.toHaveBeenCalled();
  });

  it("sem pergunta, o relatório fica na tela enquanto sai", () => {
    abrir(volta({ tem_aviso: true }));
    expect(screen.getByText("relatório")).toBeInTheDocument();
    expect(sair).toHaveBeenCalledTimes(1);
  });
});
