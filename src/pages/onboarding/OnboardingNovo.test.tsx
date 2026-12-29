/* Coming back to the start (29/12/2026): the step already reached is kept, and leaving ends it for good. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import OnboardingNovo from "./OnboardingNovo";

const m = vi.hoisted(() => ({ gravou: [] as unknown[], falha: false, comeco: {} as Record<string, unknown>, parou: {} as Record<string, unknown>, recebeu: null as unknown }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ update: (v: unknown) => ({ eq: () => { m.gravou.push(v); return Promise.resolve({ error: m.falha ? { message: "sem rede" } : null }); } }) }) },
}));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u" } }) }));
vi.mock("@/shared/onboarding/fixar", () => ({ useFixarNaTela: () => null }));
vi.mock("@/components/EditPlanningModal", () => ({ EditPlanningModal: () => null }));
vi.mock("@/shared/lib/avisar", () => ({ avisar: { erro: vi.fn(), silencioso: vi.fn(), usuario: vi.fn() } }));
vi.mock("@/features/comeco", () => ({
  useComeco: () => m.comeco,
  useOndeParou: () => m.parou,
  marcarComecoTerminado: (u: string) => localStorage.setItem(`terminou_${u}`, "true"),
  ComecoNovo: ({ parou }: { parou: unknown }) => { m.recebeu = parou; return <p>começo novo</p>; },
}));

const conta = { pode_marcar: true, novo: true, combinado: null };
const abrir = () => render(
  <MemoryRouter initialEntries={["/onboarding-novo"]}>
    <Routes><Route path="/onboarding-novo" element={<OnboardingNovo />} /><Route path="/defcon" element={<p>treino</p>} /></Routes>
  </MemoryRouter>,
);

describe("onboarding: quem volta pro começo", () => {
  // jsdom has no matchMedia (the page asks it for reduced motion)
  beforeEach(() => { vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn() })); });
  afterEach(() => { vi.unstubAllGlobals(); });
  beforeEach(() => { localStorage.clear(); m.gravou = []; m.falha = false; m.recebeu = null; m.comeco = { data: conta, isPending: false }; m.parou = { data: { passo: "produto", preco: 10, plano: null }, isPending: false }; });

  it("conta nova: marca que começou", async () => {
    abrir();
    expect(await screen.findByText("começo novo")).toBeInTheDocument();
    expect(m.gravou).toEqual([{ onboarding_step: 1 }]);
  });

  it("parou no plano: abre com o que salvou e não apaga o passo", async () => {
    m.parou = { data: { passo: "plano", preco: 5, plano: null }, isPending: false };
    abrir();
    expect(await screen.findByText("começo novo")).toBeInTheDocument();
    expect(m.recebeu).toEqual({ passo: "plano", preco: 5, plano: null });
    expect(m.gravou).toEqual([]);
  });

  it("espera saber onde parou antes de mostrar a primeira tela", () => {
    m.parou = { data: undefined, isPending: true };
    abrir();
    expect(screen.queryByText("começo novo")).not.toBeInTheDocument();
    expect(m.gravou).toEqual([]);
  });

  it("sem resposta em 3 s: começa da primeira tela, ninguém fica preso", () => {
    vi.useFakeTimers();
    m.parou = { data: undefined, isPending: true };
    abrir();
    act(() => { vi.advanceTimersByTime(3000); });
    vi.useRealTimers();
    expect(screen.getByText("começo novo")).toBeInTheDocument();
  });

  it("Pular encerra de vez, mesmo sem conseguir gravar na conta", async () => {
    m.falha = true;
    abrir();
    fireEvent.click(await screen.findByRole("button", { name: "Pular" }));
    await waitFor(() => expect(screen.getByText("treino")).toBeInTheDocument());
    expect(localStorage.getItem("terminou_u")).toBe("true");
  });
});
