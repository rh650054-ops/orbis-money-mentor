import { act, render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const A = "6261573e-d339-466d-b7de-665d2b6c76f4", B = "071d204d-6e19-4cbd-ad0a-6345da37858b";
let usuario: { id: string } | null = { id: A };
let carregando = false;
const chamadas: string[] = [];
let sessao: { access_token: string } | null = { access_token: "jwt-de-A" };
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: usuario, session: usuario ? sessao : null, loading: carregando }) }));
const revogados: string[] = [];
vi.mock("../api/credencial", () => ({ revogarComToken: async (t: string) => { revogados.push(t); } }));
vi.mock("../hooks/use-credencial-quick", () => ({ useCredencialQuick: () => undefined }));
vi.mock("../hooks/use-espelho-mes", () => ({ useEspelhoMes: () => undefined }));
vi.mock("../hooks/use-fila-offline", () => ({ useFilaOffline: () => undefined }));
vi.mock("../api/ponte", () => ({
  temQuick: () => true,
  quick: {
    limpar: async () => { chamadas.push("limpar"); },
    definirConta: async (c: string | null) => { chamadas.push(`conta:${c}`); },
    salvarConfig: async (v: number | null) => { chamadas.push(`config:${v}`); },
    preferencias: async (som: boolean, vibracao: boolean) => { prefs.push(`${som}/${vibracao}`); },
    vibrar: async (t: string) => { toques.push(t); },
    retomarContato: async () => null,
  },
}));
const prefs: string[] = [], toques: string[] = [];

import { salvarConfig, lerConfig } from "../lib/memoria";
import { VigiaQuick } from "./vigia-quick";

function Onde() { return <p data-testid="rota">{useLocation().pathname}</p>; }
const montar = (rota = "/") => render(<MemoryRouter initialEntries={[rota]}><VigiaQuick /><Routes><Route path="*" element={<Onde />} /></Routes></MemoryRouter>);

beforeEach(() => { chamadas.length = 0; prefs.length = 0; toques.length = 0; revogados.length = 0; localStorage.clear(); usuario = { id: A }; carregando = false; sessao = { access_token: "jwt-de-A" }; });

describe("VANT Quick's guard", () => {
  it("stamps the signed-in account and its quick sale for the widget", async () => {
    salvarConfig(A, { valor: 15, metodo: "dinheiro" });
    montar();
    await waitFor(() => expect(chamadas).toEqual([`conta:${A}`, "config:15"]));
  });

  it("signing out: widget data wiped (and the Live Activity ended, natively), memory of that account forgotten, nobody stamped", async () => {
    salvarConfig(A, { valor: 15, metodo: "dinheiro" });
    const r = montar();
    await waitFor(() => expect(chamadas).toContain(`conta:${A}`));
    chamadas.length = 0;
    usuario = null;
    r.rerender(<MemoryRouter><VigiaQuick /></MemoryRouter>);
    await waitFor(() => expect(chamadas).toEqual(["limpar", "conta:null", "config:null"]));
    expect(lerConfig(A)).toBeNull();
    // the device credential of A is revoked on the server with the token A's session still had
    expect(revogados).toEqual(["jwt-de-A"]);
  });

  it("switching account: wiped first, then the new account is stamped", async () => {
    const r = montar();
    await waitFor(() => expect(chamadas).toContain(`conta:${A}`));
    chamadas.length = 0;
    usuario = { id: B };
    r.rerender(<MemoryRouter><VigiaQuick /></MemoryRouter>);
    await waitFor(() => expect(chamadas).toEqual(["limpar", `conta:${B}`, "config:null"]));
  });

  it("app opening or coming back from the background (session reloading): nothing is wiped", async () => {
    carregando = true; usuario = null;                 // boot: session not restored yet
    const r = montar();
    await act(async () => { await Promise.resolve(); });
    expect(chamadas).toEqual([]);
    carregando = false; usuario = { id: A };           // restored
    r.rerender(<MemoryRouter><VigiaQuick /></MemoryRouter>);
    await waitFor(() => expect(chamadas).toContain(`conta:${A}`));
    chamadas.length = 0;
    carregando = true;                                 // background → foreground: auth refreshes
    r.rerender(<MemoryRouter><VigiaQuick /></MemoryRouter>);
    carregando = false;
    r.rerender(<MemoryRouter><VigiaQuick /></MemoryRouter>);
    await act(async () => { await Promise.resolve(); });
    expect(chamadas).not.toContain("limpar");
    expect(revogados).toEqual([]);
  });
  it("sale feedback on the iPhone: Sons/Vibração reach the native side (and again when changed), haptics go through the bridge", async () => {
    const { definirVibracao, vendaSalva, _zerar } = await import("@/shared/lib/feedback-venda");
    _zerar();
    const r = montar();
    await waitFor(() => expect(prefs).toEqual(["true/true"]));
    act(() => definirVibracao(false));
    await waitFor(() => expect(prefs).toEqual(["true/true", "true/false"]));
    act(() => definirVibracao(true));
    vendaSalva("venda-1");
    expect(toques).toEqual(["venda"]);
    r.unmount();
    vendaSalva("venda-2");
    expect(toques).toEqual(["venda"]); // bridge unplugged with the guard
  });
});
