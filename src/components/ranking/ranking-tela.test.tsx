/* The ranking screen of 02/01/2027 (design approved by Rick from before/after pictures): the "Próximo alvo" card under
   the podium, its version for who has no sale yet, initials without a photo, and the VANT IA button off the amounts. */
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LeaderboardEntry } from "@/hooks/useLeaderboard";

const tudo = vi.hoisted(() => ({ x1: true, oculto: false, ranking: [] as unknown[], eu: null as unknown }));
vi.mock("@/app/so-web", () => ({
  get TEM_X1() { return tudo.x1; }, TEM_PREMIO: false, RankingAbas: () => null, ClaSelo: () => null,
  ClaSelosProvider: ({ children }: { children: React.ReactNode }) => children,
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "eu" }, session: null, loading: false }) }));
vi.mock("@/hooks/useAdminAccess", () => ({ useAdminAccess: () => ({ whitelisted: false, role: null, loading: false }) }));
vi.mock("@/hooks/useLeaderboard", () => ({ useLeaderboard: () => ({
  faturamentoRanking: tudo.ranking, constanciaRanking: [], currentUserStats: tudo.eu, posicaoFinal: null, isLoading: false, hasParticipated: !!tudo.eu, loadLeaderboard: vi.fn(),
}) }));
vi.mock("@/components/jornada/useJornada", () => ({ useMarcarPasso: () => undefined, marcarPasso: vi.fn() }));
vi.mock("@/components/FirstTimeCard", () => ({ default: () => null }));
vi.mock("@/components/PublicProfileModal", () => ({ default: () => null }));
vi.mock("@/components/RankingShareCard", () => ({ RankingShareCard: () => null }));
vi.mock("@/components/ranking/ConviteRanking", () => ({ ConviteRanking: () => null }));
vi.mock("@/features/produtos", () => ({ ConviteProduto: () => null }));
vi.mock("@/features/consentimento-ia", () => ({ DepoisDaPermissao: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/utils/syncDailySales", () => ({ syncLeaderboardRevenue: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => {
  const linha = () => Promise.resolve({ data: { nickname: "Léo Alves", avatar_url: null, ranking_oculto: tudo.oculto }, error: null });
  return { supabase: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: linha }) }) }), rpc: () => Promise.resolve({ data: null, error: null }) } };
});
vi.mock("@/hooks/useAIConversations", () => ({ useAIConversations: () => ({ conversations: [], messages: [], currentConversationId: null }) }));
vi.mock("@/components/ai/OrbisSphere", () => ({ OrbisSphere: () => null }));
vi.mock("@/components/estudio/EstudioMarca", () => ({ default: () => null }));

import FloatingChatButton from "@/components/FloatingChatButton";
import Ranking from "@/pages/Ranking";
import { iniciais } from "./AvatarRanking";
import { degrausDeEntrada } from "./entrada";

const p = (nome: string, total: number, extra: Partial<LeaderboardEntry> = {}): LeaderboardEntry => ({
  id: nome, user_id: nome, nome_usuario: nome, avatar_url: null, mes_referencia: "2027-01", faturamento_total_mes: total, dias_trabalhados_mes: 2,
  constancia_maior_streak: 1, constancia_streak_atual: 1, posicao_faturamento: null, posicao_constancia: null, ...extra,
});
const SETE = [p("Nina Faria", 1180), p("Otávio Ramos", 1090), p("Tito Lemos", 440), p("Jade Prado", 260), p("Ravi Costa", 210), p("Samuel Kato", 120), p("Lia Teles", 48.5)];
const Onde = () => <p data-testid="onde">{useLocation().pathname}</p>;
const abrir = () => render(<MemoryRouter initialEntries={["/ranking"]}><Onde /><Ranking /></MemoryRouter>);
/** true when `a` comes before `b` on the page */
const antes = (a: HTMLElement, b: HTMLElement) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => { tudo.x1 = true; tudo.oculto = false; tudo.ranking = SETE; tudo.eu = null; });
afterEach(cleanup);

describe("how much to sell to enter", () => {
  it("passes the last one, then the next places up", () => {
    expect(degrausDeEntrada([1180, 1090, 440, 260, 210, 120, 48.5])).toEqual({
      entrada: { valor: 49, lugar: 7 }, proximos: [{ valor: 121, lugar: 6 }, { valor: 211, lugar: 5 }, { valor: 261, lugar: 4 }],
    });
  });
  it("a tie never promises a better place", () => {
    expect(degrausDeEntrada([101, 100.5, 100])).toEqual({ entrada: { valor: 101, lugar: 2 }, proximos: [{ valor: 102, lugar: 1 }] });
  });
  it("a long list uses a day's money, and only amounts that climb", () => {
    const longa = Array.from({ length: 40 }, (_, i) => 4000 - i * 100).concat([80, 60, 20]);
    expect(degrausDeEntrada(longa)).toEqual({ entrada: { valor: 21, lugar: 43 }, proximos: [{ valor: 100, lugar: 41 }, { valor: 300, lugar: 39 }, { valor: 500, lugar: 37 }] });
  });
  it("one seller, or none", () => {
    expect(degrausDeEntrada([50])).toEqual({ entrada: { valor: 51, lugar: 1 }, proximos: [] });
    expect(degrausDeEntrada([])).toBeNull();
  });
});

describe("no sale in the month", () => {
  it("opens with the target to enter, above the podium, and goes to sell", async () => {
    abrir();
    const alvo = await screen.findByText("PRÓXIMO ALVO · ENTRADA");
    expect(screen.getByText("VENDA E ENTRE EM 7º")).toBeInTheDocument();
    expect(screen.getByText(/R\$\s49,00/)).toBeInTheDocument();
    expect(screen.getByText("com R$ 121")).toBeInTheDocument();
    expect(screen.getByText("ainda fora do ranking")).toBeInTheDocument();
    expect(screen.queryByText("Você ainda não entrou na liga")).toBeNull();
    expect(antes(alvo, screen.getByText("PÓDIO DO MÊS"))).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: /ATACAR/ }));
    expect(screen.getByTestId("onde")).toHaveTextContent("/daily-goals");
  });
  it("nobody sold yet: the first place is empty", async () => {
    tudo.ranking = [];
    abrir();
    expect(await screen.findByText("O 1º lugar está vazio")).toBeInTheDocument();
    expect(screen.queryByText("PRÓXIMO ALVO · ENTRADA")).toBeNull();
    expect(screen.getAllByRole("button", { name: "DESAFIAR ALGUÉM PRO X1" })).toHaveLength(1);
  });
});

describe("who already sold", () => {
  beforeEach(() => {
    const eu = p("Léo Alves", 230, { user_id: "eu", posicao_faturamento: 5 });
    tudo.eu = eu;
    tudo.ranking = [...SETE.slice(0, 4), eu, ...SETE.slice(4)];
  });
  it("podium, then the target, then the X1, then the list", async () => {
    abrir();
    const alvo = await screen.findByText("PRÓXIMO ALVO · ULTRAPASSAGEM");
    const x1 = screen.getByRole("button", { name: "DESAFIAR ALGUÉM PRO X1" });
    expect(antes(screen.getByText("PÓDIO DO MÊS"), alvo)).toBe(true);
    expect(antes(alvo, x1)).toBe(true);
    expect(antes(x1, screen.getByText("LIGA DIAMANTE"))).toBe(true);
    expect(screen.queryByText("PRÓXIMO ALVO · ENTRADA")).toBeNull();
  });
  it("the list arrives before the person's own numbers: no blink of the entrada card", async () => {
    tudo.eu = null;
    abrir();
    expect(await screen.findByText("PÓDIO DO MÊS")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("PRÓXIMO ALVO · ENTRADA")).toBeNull();
  });
  it("the iPhone has no X1", async () => {
    tudo.x1 = false;
    abrir();
    await screen.findByText("PRÓXIMO ALVO · ULTRAPASSAGEM");
    expect(screen.queryByRole("button", { name: /X1/ })).toBeNull();
  });
  it("'Ocultar meu resultado' only shows for who is hidden", async () => {
    abrir();
    await waitFor(() => expect(screen.queryByText("Ocultar meu resultado")).toBeNull());
    cleanup();
    tudo.oculto = true; tudo.eu = null; tudo.ranking = SETE;
    abrir();
    expect(await screen.findByText("Você está fora do ranking. Ninguém vê seu faturamento.")).toBeInTheDocument();
    expect(screen.queryByText("PRÓXIMO ALVO · ENTRADA")).toBeNull();
  });
});

describe("photo, shield and dot", () => {
  it("without a photo come the initials; only who is in the DEFCON has a dot", async () => {
    tudo.ranking = SETE.map((e, i) => (i === 4 ? { ...e, last_active_at: new Date().toISOString() } : i === 5 ? { ...e, last_active_at: "2027-01-01T10:00:00Z" } : e));
    abrir();
    await screen.findByText("PRÓXIMO ALVO · ENTRADA");
    expect(screen.getByText("JP")).toBeInTheDocument();
    expect(screen.getByText("SK")).toBeInTheDocument();
    expect(screen.getAllByTestId("no-defcon")).toHaveLength(1);
  });
  it("online or not is written on the podium, on the target and on the list (Rick, 02/01/2027)", async () => {
    const ha = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
    const visto = [0, 5 * 60, null, 26, 0, 49 * 60, 12];
    tudo.ranking = SETE.map((e, i) => ({ ...e, last_active_at: visto[i] === null ? null : ha(visto[i]!) }));
    abrir();
    await screen.findByText("PRÓXIMO ALVO · ENTRADA");
    const nome = (n: string) => screen.getAllByRole("button", { name: new RegExp(n) })[0]!;
    expect(nome("Nina F\\.")).toHaveTextContent("no DEFCON");
    expect(nome("Otávio R\\.")).toHaveTextContent("ativo há 5h");
    expect(nome("Tito L\\.")).not.toHaveTextContent(/DEFCON|ativo/);
    expect(nome("Jade P\\.")).toHaveTextContent("ativo há 26 min");
    expect(nome("Ravi C\\.")).toHaveTextContent("no DEFCON");
    expect(nome("Samuel K\\.")).toHaveTextContent("ativo há 2d");
    // the divider above names the league; each line does not repeat it
    expect(nome("Jade P\\.")).not.toHaveTextContent("DIAMANTE");
    // Lia is the target and the last of the list: both places say it
    expect(screen.getAllByText("ativo há 12 min")).toHaveLength(2);
  });
  it("on your own line, how much is missing comes before the time", async () => {
    const eu = p("Léo Alves", 230, { user_id: "eu", posicao_faturamento: 5, last_active_at: new Date(Date.now() - 2 * 60_000).toISOString() });
    tudo.eu = eu;
    tudo.ranking = [...SETE.slice(0, 4), eu, ...SETE.slice(4)];
    abrir();
    expect(await screen.findByText(/faltam .* pra Jade Prado/)).toHaveTextContent(/^DIAMANTE · faltam .* pra Jade Prado · ativo há 2 min$/);
  });
  it("initials: first and last name, one name, accents, emoji and nothing", () => {
    expect(["Jade Maria Prado", "Nick", "ícaro nunes", "🦅 Zé", "🦅", "", null].map(iniciais)).toEqual(["JP", "N", "ÍN", "Z", "", "", ""]);
  });
});

describe("VANT IA button", () => {
  const botao = (rota: string) => {
    render(<MemoryRouter initialEntries={[rota]}><FloatingChatButton /></MemoryRouter>);
    return screen.getByRole("button", { name: "Abrir Vant IA" }).className.split(" ");
  };
  it("on the ranking and on the Vender tab it sits at the top of the page and scrolls away", () => {
    expect(botao("/ranking")).toContain("absolute");
    cleanup();
    expect(botao("/verificar")).toContain("absolute");
  });
  it("on the other screens it stays on the corner", () => {
    const classes = botao("/insights");
    expect(classes).toContain("fixed");
    expect(classes).not.toContain("absolute");
  });
});
