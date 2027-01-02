import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";

// Invented data. rpc() answers like supabase-js: a refused or cancelled query comes in "error", it does not throw.
type Resposta = { data: unknown; error: { code: string; message: string } | null };
const CANCELADA: Resposta = { data: null, error: { code: "57014", message: "canceling statement due to statement timeout" } };
const ok = (data: unknown): Resposta => ({ data, error: null });
const sinal = (osm_id: number, vias: string) => ({
  osm_id, lat: -10, lng: -50, vias, distancia_km: 0.4, densidade: 3, vendedores: 0, sessoes: 0, total: null, minutos: null,
  rs_hora: null, horas: null, bom: 0, medio: 0, ruim: 0, duracao: null, duracao_votos: 0, score: 2.8,
});
const h = vi.hoisted(() => ({ rpc: vi.fn(), user: { id: "u1" } }));

vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const k of ["select", "eq", "gte", "order", "limit"]) q[k] = () => q;
  q.maybeSingle = () => Promise.resolve({ data: { city: "Cidade Teste", state: "TT" }, error: null });
  q.then = (f: (v: unknown) => unknown) => Promise.resolve({ data: [], count: 0, error: null }).then(f);
  return { supabase: { from: () => q, rpc: h.rpc } };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: h.user }) }));
vi.mock("@/shared/api/acesso", () => ({ useAcessoQuery: () => ({ data: { plano: "pro" } }), travaPro: () => false }));
vi.mock("@/components/jornada/useJornada", () => ({ useMarcarPasso: () => undefined }));
vi.mock("@/components/spotfinder/SpotMap", () => ({ default: () => null }));

import SpotFinder from "./SpotFinder";

const FALHA = "Não consegui buscar os semáforos agora";
const VAZIO = /Nenhum semáforo mapeado por aqui/;
let quentes: (raio: number) => Resposta | Promise<Resposta>;
let centro: () => Resposta;
let lugar: () => Resposta;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  centro = () => ok([{ lat: -10, lng: -50, total: 900 }]);
  lugar = () => ok([]);
  h.rpc.mockReset().mockImplementation((f: string, a?: { p_raio_km: number }) => {
    if (f === "caca_sinais_quentes") return Promise.resolve(quentes(a!.p_raio_km));
    if (f === "caca_cidade_centro") return Promise.resolve(centro());
    if (f === "caca_buscar_lugar") return Promise.resolve(lugar());
    return Promise.resolve(ok([]));
  });
});
const abrirEBuscar = async () => {
  render(<SpotFinder />);
  await screen.findByText("Cidade Teste · TT");
  fireEvent.click(screen.getByRole("button", { name: "BUSCAR" }));
};

describe("Caça-Sinal: a search that failed is not an empty one", () => {
  it("the database cancels the search: says it failed, never that there are no traffic lights, and tries again", async () => {
    quentes = () => CANCELADA;
    await abrirEBuscar();
    expect(await screen.findByText(FALHA)).toBeInTheDocument();
    expect(screen.queryByText(VAZIO)).toBeNull();

    quentes = () => ok([sinal(1, "Rua Um x Rua Dois")]);
    fireEvent.click(screen.getByRole("button", { name: /TENTAR DE NOVO/ }));
    expect(await screen.findByText(/Rua Um/)).toBeInTheDocument();
    expect(screen.queryByText(FALHA)).toBeNull();
    // the same search again: same place, same radius (city search = 5 km)
    const chamadas = h.rpc.mock.calls.filter((c) => c[0] === "caca_sinais_quentes").map((c) => c[1]);
    expect(chamadas).toEqual([{ p_lat: -10, p_lng: -50, p_raio_km: 5 }, { p_lat: -10, p_lng: -50, p_raio_km: 5 }]);
  });

  it("a real empty answer still says there are no traffic lights", async () => {
    quentes = () => ok([]);
    await abrirEBuscar();
    expect(await screen.findByText(VAZIO)).toBeInTheDocument();
    expect(screen.queryByText(FALHA)).toBeNull();
  });

  it("no answer about the city is not 'city not mapped'", async () => {
    quentes = () => ok([]);
    centro = () => CANCELADA;
    await abrirEBuscar();
    expect(await screen.findByText(FALHA)).toBeInTheDocument();
    expect(screen.queryByText(/ainda não está mapeada/)).toBeNull();
  });

  it("no answer about the street is not 'street not found'; a street that does not exist still is", async () => {
    quentes = () => ok([]);
    lugar = () => CANCELADA;
    render(<SpotFinder />);
    await screen.findByText("Cidade Teste · TT");
    fireEvent.change(screen.getByPlaceholderText("bairro, rua ou avenida"), { target: { value: "Avenida Teste" } });
    fireEvent.click(screen.getByRole("button", { name: "BUSCAR" }));
    expect(await screen.findByText(FALHA)).toBeInTheDocument();
    expect(screen.queryByText(/Não achei/)).toBeNull();

    lugar = () => ok([]);
    fireEvent.click(screen.getByRole("button", { name: /TENTAR DE NOVO/ }));
    expect(await screen.findByText(/Não achei "Avenida Teste"/)).toBeInTheDocument();
    expect(screen.queryByText(FALHA)).toBeNull();
  });

  it("an old search that fails late does not erase the newer one", async () => {
    let falhar!: (r: Resposta) => void;
    quentes = (raio) => (raio === 10 ? new Promise<Resposta>((f) => { falhar = f; }) : ok([sinal(1, "Rua Um x Rua Dois")]));
    await abrirEBuscar();
    await screen.findByText(/Rua Um/);
    fireEvent.click(screen.getByRole("button", { name: "10 km" }));
    fireEvent.click(screen.getByRole("button", { name: "2 km" }));
    await screen.findByText(/Rua Um/);
    await act(async () => { falhar(CANCELADA); });
    await waitFor(() => expect(screen.getByText(/Rua Um/)).toBeInTheDocument());
    expect(screen.queryByText(FALHA)).toBeNull();
  });
});
