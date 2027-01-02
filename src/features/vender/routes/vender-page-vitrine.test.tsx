import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/shared/api", () => ({ supabase: {}, createQueryKeys: (f: string) => ({ all: [f], byUser: (u: string) => [f, u] }) }));
vi.mock("@/features/renovacao", () => ({ AvisoRenovacaoPix: () => null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1", email: "r@v.com" } }) }));
vi.mock("@/hooks/useCheckoutUrl", () => ({ useCheckoutUrl: () => (u: string) => u }));
vi.mock("@/hooks/useVoltaDoCheckout", () => ({ useVoltaDoCheckout: () => undefined }));
const { sub, abrir } = vi.hoisted(() => ({ sub: { subscribed: true, status: "trial", graceUntil: "2999-01-01" }, abrir: vi.fn() }));
vi.mock("@/hooks/useSubscription", () => ({ useSubscription: () => ({ status: sub, loading: false }) }));
vi.mock("@/shared/lib/checkout", async (orig) => ({ ...(await orig<typeof import("@/shared/lib/checkout")>()), abrirCheckout: abrir }));
vi.mock("@/components/ranking/AvatarRanking", () => ({ SeloVerificado: () => null }));
vi.mock("@/components/conectar/PapelContas", () => ({ BancoExtra: () => null, avisoPapel: () => true }));
vi.mock("../api/use-leitura-ao-abrir", () => ({ useLeituraAoAbrir: () => undefined }));
vi.mock("../api/use-retorno-do-banco", () => ({ useRetornoDoBanco: () => undefined }));
vi.mock("../api/use-ligar-banco", () => ({ useLigarBanco: () => ({ ligar: vi.fn(), ligando: false, precisaExtra: false, fecharExtra: vi.fn() }) }));
const { mutacao } = vi.hoisted(() => ({ mutacao: () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }) }));
vi.mock("../api/use-vender-mutations", () => ({ useAtualizarAgoraMutation: mutacao, usePapelMutation: mutacao, useDesligarMutation: mutacao }));
vi.mock("../api/use-bancos-query", () => ({
  useBancosQuery: () => ({ isLoading: false, refetch: vi.fn(), data: { pro: { pro: false, liberado: false, origem: null, ate: null, bancos: 0, verificado: false }, bancos: [], contas: [], cobraPix: false } }),
}));
vi.mock("../api/use-conciliacao-query", () => ({
  useConciliacaoQuery: () => ({ data: { hoje: "2026-10-25", tem_banco: false, ultima_leitura: null, dias: [{ dia: "2026-10-25", fez: 912, dinheiro: 0, caiu: null, depois: 0, pessoal: 0, qtd: 9, conferido: false }] } }),
}));

import VenderPage from "./vender-page";

beforeEach(() => { abrir.mockClear(); });

describe("vender · Pro showcase for whoever is not Pro (25/10/2026)", () => {
  it("trial: shows the 3 plans, the annual open by default, and opens that plan's checkout", () => {
    render(<MemoryRouter><VenderPage /></MemoryRouter>);
    expect(screen.getByText("HOJE VOCÊ VENDEU")).toBeTruthy(); // the vendor's own sale, and the question
    expect(screen.getAllByText(/912/).length).toBeGreaterThan(0);
    expect(screen.getByText("Quanto já caiu no banco?")).toBeTruthy();
    expect(screen.getByText("EXEMPLO")).toBeTruthy(); // the screen with a bank is labeled as an example
    for (const t of ["Essencial", "Pro Anual", "Pro Mensal", "Contas em Dia", "Ranking de hoje"]) expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    expect(screen.getByText(/MAIS ESCOLHIDO/)).toBeTruthy();
    fireEvent.click(screen.getByText("QUERO O ANUAL COM O TIME VANT"));
    expect(abrir.mock.calls[0]?.[0]).toContain("off=ew11enu0");
    fireEvent.click(screen.getByText("Pro Mensal"));
    fireEvent.click(screen.getByText("QUERO O PRO MENSAL"));
    expect(abrir.mock.calls[1]?.[0]).toContain("off=5y86n311");
    expect(screen.queryByText("CONECTAR MEU BANCO")).toBeNull();
  });

  it("the gold button takes him to the plans", () => {
    const rolar = vi.fn();
    Element.prototype.scrollIntoView = rolar;
    render(<MemoryRouter><VenderPage /></MemoryRouter>);
    fireEvent.click(screen.getByRole("button", { name: /Quero ligar meu banco/ }));
    expect(rolar).toHaveBeenCalledTimes(1);
    expect(abrir).not.toHaveBeenCalled();
  });

  it("Essencial subscriber: upgrade only, the Essencial marked as their plan", () => {
    sub.status = "active";
    render(<MemoryRouter><VenderPage /></MemoryRouter>);
    expect(screen.getByText("SEU PLANO")).toBeTruthy();
    expect(screen.getByText("Suba pro Pro")).toBeTruthy();
    expect(screen.queryByText("COMEÇAR COM O ESSENCIAL")).toBeNull();
  });

  it("23/11: Essencial subscriber can buy ONLY the bank from the Vender tab (it was only on /pro)", () => {
    sub.status = "active";
    abrir.mockClear();
    render(<MemoryRouter><VenderPage /></MemoryRouter>);
    expect(screen.getByText("Só quer ligar o banco?")).toBeTruthy();
    fireEvent.click(screen.getByText(/LIGAR SÓ O BANCO/));
    expect(abrir.mock.calls[0]?.[0]).toContain("off=3nnrr1xn");
    expect(abrir.mock.calls[0]?.[0]).toContain("sck=banco_avulso");
  });

  it("23/11: not subscribed yet: Essencial + bank in two steps (anyone can buy it)", () => {
    sub.status = "trial";
    abrir.mockClear();
    render(<MemoryRouter><VenderPage /></MemoryRouter>);
    expect(screen.getByText("Só quer ligar o banco?")).toBeTruthy();
    fireEvent.click(screen.getByText(/1\. ASSINAR O ESSENCIAL/));
    fireEvent.click(screen.getByText(/2\. LIGAR SÓ O BANCO/));
    expect(abrir.mock.calls[1]?.[0]).toContain("off=3nnrr1xn");
    expect(abrir.mock.calls[0]?.[0]).not.toContain("3nnrr1xn");
  });
});
