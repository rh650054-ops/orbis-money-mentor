import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

// The screen of 02/01/2027, with invented data: the answer comes first, the list has one row per traffic light.
type Linha = Record<string, unknown>;
const sinal = (osm_id: number, vias: string, mais: Linha = {}): Linha => ({
  osm_id, lat: -10, lng: -50, vias, distancia_km: 0.8, densidade: 9, vendedores: 0, sessoes: 0, total: null, minutos: null,
  rs_hora: null, horas: null, bom: 0, medio: 0, ruim: 0, duracao: null, duracao_votos: 0, score: 1, ...mais,
});
const horas = Array.from({ length: 24 }, (_, i) => (i === 17 || i === 18 ? 100 : i >= 8 && i <= 20 ? 20 : 0));
const QUENTE = sinal(1, "Rua Um x Rua Dois", { vendedores: 6, sessoes: 9, total: 900, minutos: 700, rs_hora: 74, horas, bom: 6, duracao: "longo", duracao_votos: 5 });

const h = vi.hoisted(() => ({
  rpc: vi.fn(), upsert: vi.fn(), update: vi.fn(), user: { id: "u1" },
  sessoes: [] as Record<string, unknown>[],
}));
vi.mock("@/integrations/supabase/client", () => {
  const from = (tabela: string) => {
    const q: Record<string, unknown> = {};
    for (const k of ["select", "eq", "in", "is", "gte", "order", "limit"]) q[k] = () => q;
    q.maybeSingle = () => Promise.resolve({ data: { city: "Cidade Teste", state: "TT", compartilha_pontos: true }, error: null });
    q.upsert = (linha: unknown) => { h.upsert(tabela, linha); return Promise.resolve({ error: null }); };
    q.update = (linha: unknown) => { h.update(tabela, linha); return { eq: () => Promise.resolve({ error: null }) }; };
    q.then = (f: (v: unknown) => unknown) => Promise.resolve({ data: tabela === "challenge_sessions" ? h.sessoes : [], count: 3, error: null }).then(f);
    return q;
  };
  return { supabase: { from, rpc: h.rpc } };
});
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: h.user }) }));
vi.mock("@/shared/api/acesso", () => ({ useAcessoQuery: () => ({ data: { plano: "pro" } }), travaPro: () => false }));
vi.mock("@/components/jornada/useJornada", () => ({ useMarcarPasso: () => undefined }));
vi.mock("@/components/spotfinder/SpotMap", () => ({ default: ({ spots }: { spots: unknown[] }) => <div data-testid="mapa">{spots.length}</div> }));

import SpotFinder from "./SpotFinder";
import { picos } from "@/components/spotfinder/caca-lib";

let lista: Linha[];
let meus: Linha[];
const raios = () => h.rpc.mock.calls.filter((c) => c[0] === "caca_sinais_quentes").map((c) => (c[1] as { p_raio_km: number }).p_raio_km);
const buscar = async () => {
  render(<SpotFinder />);
  await screen.findByText("Cidade Teste · TT");
  fireEvent.click(screen.getByRole("button", { name: "BUSCAR" }));
};
const linha = (nome: RegExp) => within(document.querySelector("section")!).getByRole("button", { name: nome });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(2027, 0, 2, 17, 10) }); // Saturday, 17h10
  lista = []; meus = []; h.sessoes = [];
  h.upsert.mockReset(); h.update.mockReset();
  h.rpc.mockReset().mockImplementation((f: string) => Promise.resolve({
    data: f === "caca_sinais_quentes" ? lista : f === "caca_cidade_centro" ? [{ lat: -10, lng: -50, total: 900 }] : f === "caca_sinal_meus" ? meus : [], error: null,
  }));
  localStorage.clear();
});
afterEach(() => { vi.useRealTimers(); Reflect.deleteProperty(navigator, "geolocation"); });

describe("Caça-Sinal: search", () => {
  it("after the search the form becomes one line, and Trocar brings it back", async () => {
    lista = [QUENTE];
    await buscar();
    expect(await screen.findByText("Centro de Cidade Teste")).toBeInTheDocument();
    expect(screen.queryByPlaceholderText("bairro, rua ou avenida")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Trocar/ }));
    expect(screen.getByPlaceholderText("bairro, rua ou avenida")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /PERTO DE MIM/ })).toBeEnabled();
  });

  it("marks the radius that was really used (the city search uses 5 km, not the 2 km chosen)", async () => {
    lista = [QUENTE];
    render(<SpotFinder />);
    await screen.findByText("Cidade Teste · TT");
    expect(screen.getByRole("button", { name: "2 km" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "BUSCAR" }));
    await screen.findByText("Do melhor pro mais fraco");
    expect(screen.getByRole("button", { name: "5 km" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "2 km" })).toHaveAttribute("aria-pressed", "false");
    expect(raios()).toEqual([5]);
  });

  it("nothing found: offers the next radius, and stops offering at the largest one", async () => {
    await buscar();
    fireEvent.click(await screen.findByRole("button", { name: "Buscar em 10 km" }));
    await waitFor(() => expect(raios()).toEqual([5, 10]));
    expect(await screen.findByText("Nenhum semáforo mapeado por aqui")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Buscar em/ })).toBeNull();
  });

  it("without GPS says which place it is showing", async () => {
    lista = [QUENTE];
    Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition: (_: unknown, erro: () => void) => erro() } });
    render(<SpotFinder />);
    await screen.findByText("Cidade Teste · TT");
    fireEvent.click(screen.getByRole("button", { name: /PERTO DE MIM/ }));
    expect(await screen.findByText("Sem GPS: centro de Cidade Teste")).toBeInTheDocument();
    expect(screen.getByTestId("mapa")).toHaveTextContent("1"); // no "Você" dot on a place that is not theirs
  });
});

describe("Caça-Sinal: answer", () => {
  it("the light for this hour comes with the money, the distance and the way there", async () => {
    lista = [QUENTE];
    await buscar();
    const titulo = await screen.findByText("O SINAL DE AGORA · SÁBADO, 17H");
    const cartao = titulo.parentElement!;
    expect(cartao).toHaveTextContent(/R\$\s?74\/h/);
    expect(cartao).toHaveTextContent("0,8 km · 6 vendedores");
    expect(cartao).toHaveTextContent("Melhores horas: 17h às 19h");
    expect(within(cartao).getByRole("link", { name: /IR PRA ESSE SINAL/ })).toHaveAttribute("href", expect.stringContaining("destination=-10,-50"));
  });

  it("the closed row already has what helps to choose; tapping opens hours, rating and the buttons", async () => {
    lista = [QUENTE];
    await buscar();
    await screen.findByText("Do melhor pro mais fraco");
    const r = linha(/Rua Um/);
    expect(r).toHaveAttribute("aria-expanded", "false"); // the card above already answers
    expect(r).toHaveTextContent(/R\$\s?74\/h/);
    expect(r).toHaveTextContent("QUENTE");
    expect(r).toHaveTextContent("9 semáforos em 300 m");
    expect(r).toHaveTextContent("Sinal longo, mais de 60s · 6 vendedores");
    expect(screen.queryByRole("button", { name: /IR AGORA/ })).toBeNull();
    fireEvent.click(r);
    expect(screen.getByText(/Melhores horas · pico/)).toHaveTextContent("17h às 19h");
    expect(screen.getByText(/Tempo do sinal por/)).toHaveTextContent("5 relatos");
    expect(screen.getByText(/Avaliado como/)).toHaveTextContent("Avaliado como bom por quem vendeu (6 avaliações)");
    expect(screen.getByRole("button", { name: /IR AGORA/ })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Já vendi aqui/ })).toBeInTheDocument();
  });

  it("with no light for this hour the first row opens by itself, and only the first", async () => {
    lista = [sinal(1, "Rua Um x Rua Dois"), sinal(2, "Rua Três x Rua Quatro", { vendedores: 2 })];
    await buscar();
    await screen.findByText("Do melhor pro mais fraco");
    expect(linha(/Rua Um/)).toHaveAttribute("aria-expanded", "true");
    expect(linha(/Rua Três/)).toHaveAttribute("aria-expanded", "false");
    expect(linha(/Rua Três/)).toHaveTextContent("Falta 1 pra abrir o R$/h");
  });

  it("the 'nobody sold here' notice shows once, whatever the number of lights, and not when all have sales", async () => {
    lista = [sinal(1, "Rua Um x Rua Dois"), sinal(2, "Rua Três x Rua Quatro"), sinal(3, "Rua Cinco x Rua Seis")];
    await buscar();
    expect(await screen.findAllByText(/ninguém da Vant vendeu ainda/)).toHaveLength(1);
    lista = [QUENTE];
    fireEvent.click(screen.getByRole("button", { name: "2 km" }));
    await screen.findByText(/O SINAL DE AGORA/);
    expect(screen.queryByText(/ninguém da Vant vendeu ainda/)).toBeNull();
  });

  it("the seller's own best spot keeps the money, the days and the best time", async () => {
    meus = [{ osm_id: 9, lat: -10, lng: -50, vias: "Rua Nove x Rua Dez", dias: 4, total: "800", minutos: 720, rs_hora: "66", melhor_dia_semana: 5, melhor_hora: 17, ultima_data: "2027-01-01" }];
    render(<SpotFinder />);
    const cartao = (await screen.findByText(/SEU MELHOR PONTO/)).parentElement!;
    expect(cartao).toHaveTextContent(/R\$\s?66\/h/);
    expect(cartao).toHaveTextContent("4 dias lá. Seu melhor horário é sexta às 17h.");
  });
});

describe("Caça-Sinal: what the seller tells", () => {
  it("how long the light stays red: saves it and the row shows it", async () => {
    lista = [sinal(1, "Rua Um x Rua Dois")];
    await buscar();
    expect(await screen.findByText("Quanto tempo ele fica fechado?")).toBeInTheDocument();
    expect(linha(/Rua Um/)).toHaveTextContent("Tempo do sinal não medido");
    fireEvent.click(screen.getByRole("button", { name: /^Médio/ }));
    await waitFor(() => expect(linha(/Rua Um/)).toHaveTextContent("Sinal médio, 30 a 60s"));
    expect(h.upsert).toHaveBeenCalledWith("caca_sinal_duracoes", { user_id: "u1", osm_id: 1, duracao: "medio" });
    expect(screen.queryByText("Quanto tempo ele fica fechado?")).toBeNull();
  });

  it("'Já vendi aqui' still links the light to the latest DEFCON", async () => {
    lista = [sinal(1, "Rua Um x Rua Dois")];
    h.sessoes = [{ id: "s1", date: "2027-01-01", total_sold: 300 }];
    await buscar();
    fireEvent.click(await screen.findByRole("button", { name: /Já vendi aqui/ }));
    await waitFor(() => expect(h.update).toHaveBeenCalledWith("challenge_sessions", { sinal_osm_id: 1, sinal_compartilha: true }));
  });
});

describe("picos", () => {
  const com = (...hs: number[]) => Array.from({ length: 24 }, (_, i) => (hs.includes(i) ? 10 : 0));
  it("two hours in a row are one stretch; apart they stay two; no sales is nothing", () => {
    expect(picos(com(17, 18))).toBe("17h às 19h");
    expect(picos(com(12, 17))).toBe("12h às 13h e 17h às 18h");
    expect(picos(com(9))).toBe("9h às 10h");
    expect(picos(com())).toBeNull();
    expect(picos(null)).toBeNull();
  });
});
