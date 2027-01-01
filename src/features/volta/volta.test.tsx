/* Whoever stopped selling (01/01/2027): the card, the three answers and the words of the two calls. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { VoltaCard } from "./components/volta-card";
import { emSilencio, momento, textosDaVolta } from "./lib/textos";
import VoltaPage from "./routes/volta-page";
import type { Volta } from "./types";

const banco = vi.hoisted(() => ({ rpc: vi.fn(), nativo: false }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => banco.nativo, getPlatform: () => (banco.nativo ? "android" : "web") } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: banco.rpc } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u" }, loading: false }) }));
vi.mock("@/shared/lib/plano-do-dia", () => ({ garantirPlanoDoDia: () => Promise.resolve({ daily_goal: 200 }) }));
vi.mock("@/features/constancia", () => ({ useConstanciaQuery: () => ({ data: { recorde: 12 } }) }));

const volta = (v: Partial<Volta> = {}): Volta => ({
  hoje: "2026-12-31", ultima: "2026-12-28", parado: 3, parada: false, volta: null, hora: 9, terceiro: "2026-12-31", setimo: "2027-01-05",
  dias: ["2027-01-01", "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"], ligado: true, tem_aviso: false, chave: "B",
  lugar: 98, melhor_dia: { dia: 5, valor: 240 }, melhor_hora: 17, mercadoria: { unidades: 46, valor: 460, nome: "Mentos" }, ...v,
});
let atual: Volta | null = null;
const abrir = (rota = "/volta") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[rota]}>
      <Routes><Route path="/" element={<><p>início</p><VoltaCard userId="u" diaria={200} vendidoHoje={0} /></>} /><Route path="/volta" element={<VoltaPage />} /><Route path="/defcon" element={<p>defcon aberto</p>} /></Routes>
    </MemoryRouter>
  </QueryClientProvider>,
);

beforeEach(() => {
  atual = volta(); banco.nativo = false;
  banco.rpc.mockReset().mockImplementation((fn: string, a?: { p_resposta?: string; p_dia?: string; p_hora?: number }) => {
    if (fn === "volta_responder" && atual) atual = { ...atual, parada: a?.p_resposta === "parada", volta: a?.p_resposta === "dia" ? { dia: a.p_dia ?? "", hora: a.p_hora ?? 0 } : null };
    return Promise.resolve({ data: atual, error: null });
  });
});

describe("quem parou de vender", () => {
  it.each<[string, Partial<Volta>, string]>([
    ["vendeu hoje", { parado: 0 }, "nada"], ["2 dias", { parado: 2 }, "nada"], ["3 dias", {}, "parou"], ["6 dias", { parado: 6 }, "parou"],
    ["7 dias", { parado: 7 }, "esperando"], ["15 dias", { parado: 15 }, "esperando"], ["deu uma parada", { parado: 15, parada: true }, "nada"],
    ["marcou pra frente", { volta: { dia: "2027-01-04", hora: 9 } }, "combinado"], ["é o dia marcado", { volta: { dia: "2026-12-31", hora: 9 } }, "hoje"],
    ["passou do dia marcado", { parado: 7, volta: { dia: "2026-12-30", hora: 9 } }, "esperando"],
  ])("%s: cartão %#", (_nome, v, esperado) => expect(momento(volta(v))).toBe(esperado));

  it("nada no app cobra quem deu uma parada ou marcou pra frente", () => {
    expect(emSilencio(volta({ parada: true }))).toBe(true);
    expect(emSilencio(volta({ volta: { dia: "2027-01-04", hora: 9 } }))).toBe(true);
    expect(emSilencio(volta())).toBe(false);
    expect(emSilencio(volta({ parado: 0, parada: true }))).toBe(false);
    expect(emSilencio(null)).toBe(false);
  });

  it("servidor sem a função, ou desligado: o Início fica como é hoje", async () => {
    banco.rpc.mockResolvedValue({ data: null, error: { message: "x", code: "PGRST202" } });
    abrir("/");
    await waitFor(() => expect(banco.rpc).toHaveBeenCalled());
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("do cartão até marcar a volta, com o dia de trabalho e a hora", async () => {
    abrir("/");
    fireEvent.click(await screen.findByRole("button", { name: "DIZER QUANDO VOLTO" }));
    expect(await screen.findByText("Sua última venda foi segunda")).toBeInTheDocument();
    expect(await screen.findByText(/R\$\s?200/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Outro dia/ }));
    fireEvent.click(screen.getByRole("button", { name: /segunda/ }));
    fireEvent.click(screen.getByRole("button", { name: "10h" }));
    fireEvent.click(screen.getByRole("button", { name: "COMBINADO" }));
    expect(await screen.findByText("Combinado: segunda às 10h.")).toBeInTheDocument();
    expect(banco.rpc).toHaveBeenCalledWith("volta_responder", { p_resposta: "dia", p_dia: "2027-01-04", p_hora: 10 });
  });

  it("dei uma parada: silêncio, diz que o plano continua, e dá pra voltar atrás", async () => {
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: /^Dei uma parada/ }));
    expect(await screen.findByText(/não cancela o plano/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "mudei de ideia" }));
    expect(await screen.findByRole("button", { name: /^Hoje/ })).toBeInTheDocument();
  });

  it("7º dia mostra o que está esperando; hoje abre o DEFCON", async () => {
    atual = volta({ parado: 7 });
    abrir();
    expect(await screen.findByText(/46 Mentos · R\$\s?460/)).toBeInTheDocument();
    expect(screen.getByText(/sexta, R\$\s?240/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Voltar hoje/ }));
    expect(await screen.findByText("defcon aberto")).toBeInTheDocument();
  });

  it("no app da loja não promete chamar", async () => {
    banco.nativo = true;
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: /^Outro dia/ }));
    expect(screen.queryByText(/eu te chamo/)).not.toBeInTheDocument();
    expect(screen.getByText(/Fica marcado/)).toBeInTheDocument();
  });

  it("aviso velho, de quem já vendeu, cai no Início", async () => {
    atual = volta({ parado: 0 });
    abrir();
    expect(await screen.findByText("início")).toBeInTheDocument();
  });
});

describe("as palavras dos avisos", () => {
  const em = (v: Volta, iso: string) => textosDaVolta(v).filter((t) => t.desde <= Date.parse(iso)).at(-1);
  it("3º e 7º dia", () => {
    expect(em(volta(), "2026-12-31T09:00:00-03:00")).toMatchObject({ titulo: "3º dia sem vender. Tudo certo?", url: "/volta" });
    expect(em(volta(), "2027-01-05T09:00:00-03:00")?.titulo).toBe("46 Mentos parados com você");
    expect(em(volta({ mercadoria: null }), "2027-01-05T09:00:00-03:00")?.titulo).toBe("Sexta é o seu melhor dia");
  });
  it("no dia marcado vale o combinado, mesmo se for o 7º", () => {
    const v = volta({ volta: { dia: "2027-01-05", hora: 10 } });
    expect(em(v, "2027-01-05T10:00:00-03:00")).toMatchObject({ titulo: "Hoje é o dia que você marcou", url: "/defcon" });
  });
});
