/* 01/01/2027: the daily mission (and the first planning) opened on top of the AI permission.
   Nothing that opens by itself may show before the Terms and the AI permission are answered or closed. */
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
type Linha = { permitido: boolean; versao?: string; texto_lido?: string } | null;
const bd = vi.hoisted(() => ({
  linha: null as unknown, perfil: { termos_aceitos_versao: "2026-11-26" } as unknown, erro: null as unknown,
  espera: null as Promise<void> | null,
}));
vi.mock("@/shared/api", async () => {
  const { createQueryKeys } = await import("@/shared/api/query-keys");
  return {
    createQueryKeys,
    supabase: {
      from: (t: string) => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => {
          if (bd.espera) await bd.espera;
          return { data: bd.erro ? null : t === "profiles" ? bd.perfil : bd.linha, error: bd.erro };
        } }) }),
      }),
      rpc: async (_: string, a: { p_permitido: boolean; p_versao: string }) => { bd.linha = { permitido: a.p_permitido, versao: "2026-11-28", texto_lido: a.p_versao }; return { error: null }; },
    },
  };
});
vi.mock("@/shared/hooks/use-toast", () => ({ toast: vi.fn() }));
import { VERSAO_DIVULGACAO_IA } from "@/shared/lib/consentimento-ia";
import { ConsentimentoIaGate, DepoisDaPermissao } from "./index";
import { adiarPedidoIa } from "./hooks/use-permissao-pendente";

const PERGUNTA = "Posso usar IA pra te ajudar?";
const respondeu = (permitido: boolean): Linha => ({ permitido, versao: "2026-11-28", texto_lido: VERSAO_DIVULGACAO_IA });
const montar = (rota = "/") => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter initialEntries={[rota]}><ConsentimentoIaGate /><DepoisDaPermissao><p>missão do dia</p></DepoisDaPermissao></MemoryRouter>
  </QueryClientProvider>,
);
const janela = () => screen.queryByText("missão do dia");

describe("uma pergunta por vez", () => {
  beforeEach(() => { bd.linha = null; bd.perfil = { termos_aceitos_versao: "2026-11-26" }; bd.erro = null; bd.espera = null; act(() => adiarPedidoIa(null)); });

  it.each(["Agora não", "Autorizar"])("a janela espera a resposta (%s) e abre depois", async (botao) => {
    montar();
    expect(await screen.findByRole("heading", { name: PERGUNTA })).toBeInTheDocument();
    expect(janela()).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(botao));
    await waitFor(() => expect(janela()).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole("heading", { name: PERGUNTA })).not.toBeInTheDocument());
  });
  it("fechar no X também solta a janela, e a pergunta não volta por cima dela", async () => {
    montar();
    await screen.findByRole("heading", { name: PERGUNTA });
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(janela()).toBeInTheDocument());
    await waitFor(() => expect(screen.queryByRole("heading", { name: PERGUNTA })).not.toBeInTheDocument());
  });
  it("enquanto a resposta ainda está sendo lida, a janela não se adianta", async () => {
    let soltar = () => {};
    bd.espera = new Promise<void>((r) => { soltar = r; });
    bd.linha = respondeu(false);
    montar();
    await new Promise((r) => setTimeout(r, 30));
    expect(janela()).not.toBeInTheDocument();
    await act(async () => soltar());
    await waitFor(() => expect(janela()).toBeInTheDocument());
  });
  it("quem já respondeu abre o app como sempre", async () => {
    bd.linha = respondeu(true);
    montar();
    await waitFor(() => expect(janela()).toBeInTheDocument());
  });
  it("Termos por aceitar: a janela espera; aceite mais novo que o deste app conta como aceito", async () => {
    bd.linha = respondeu(true);
    bd.perfil = { termos_aceitos_versao: "2026-07-28" };
    const { unmount } = montar();
    await new Promise((r) => setTimeout(r, 30));
    expect(janela()).not.toBeInTheDocument();
    unmount();
    bd.perfil = { termos_aceitos_versao: "2099-01-01" };
    montar();
    await waitFor(() => expect(janela()).toBeInTheDocument());
  });
  it("leitura que falha ou conta sem perfil: nada é perguntado, então nada fica preso", async () => {
    bd.erro = { message: "401" };
    const { unmount } = montar();
    await waitFor(() => expect(janela()).toBeInTheDocument());
    unmount();
    bd.erro = null; bd.perfil = null;
    montar();
    await waitFor(() => expect(janela()).toBeInTheDocument());
    expect(screen.queryByRole("heading", { name: PERGUNTA })).not.toBeInTheDocument();
  });
  it("no começo da conta nova a pergunta não aparece, e as janelas dele seguem", async () => {
    montar("/onboarding-novo");
    await waitFor(() => expect(janela()).toBeInTheDocument());
  });

  // a window that opens by itself and forgets the queue brings the bug back
  it("toda janela que abre sozinha está na fila", () => {
    const ler = (f: string) => readFileSync(f, "utf8");
    const naFila: [string, string[]][] = [
      ["src/app/layout.tsx", ["MorningCommitModal", "WeeklyChallengeTicket"]],
      ["src/app/router.tsx", ["AvisoNovoDominio", "RankingAlertas", "X1ConviteGlobal"]],
      ["src/app/router.ios.tsx", ["RankingAlertas"]],
      ["src/pages/DefconChallenge.tsx", ["DefconSinalSheet", "DicaPrimeiraVenda", "DefconTour"]],
      ["src/pages/Ranking.tsx", ["LeagueTransition"]],
      ["src/components/defcon/DefconEndScreen.tsx", ["OfertaDoDia"]],
      ["src/components/FirstTimeCard.tsx", ["Cartao"]],
      ["src/features/cla/routes/ranking-clas-page.tsx", ["SubiuLiga"]],
    ];
    for (const [arq, janelas] of naFila) {
      let txt = ""; try { txt = ler(arq); } catch { continue; } // only one of the two routers exists on each branch
      for (const j of janelas) {
        const usos = txt.match(new RegExp(`<${j}[\\s/>]`, "g"))?.length ?? 0;
        expect(txt.match(new RegExp(`<DepoisDaPermissao><${j}[\\s/>]`, "g"))?.length ?? 0, `${arq} · ${j}`).toBe(usos);
      }
    }
    const inicio = ler("src/pages/Index.tsx");
    expect(inicio).toMatch(/const forced = [^;]*!permissaoPendente/);
    expect(inicio).toMatch(/!permissaoPendente && [^\n]*\n\s+<DayStartPopup/);
    expect(inicio).toMatch(/!constancia\.data \|\| permissaoPendente\) return/);
  });
});
