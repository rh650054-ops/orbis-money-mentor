/* End of the free days on the iPhone, new accounts: the extra day or what is kept, and then Apple's plans. */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const c = vi.hoisted(() => ({ resumo: null as null | { pode_dia_extra: boolean; vendido: number }, status: "inactive", ativo: [] as boolean[] }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signOut: vi.fn() } } }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/hooks/useSubscription", () => ({ useSubscription: () => ({ status: { status: c.status } }) }));
vi.mock("@/features/comeco", () => ({
  DiaExtra: ({ onPlanos }: { onPlanos: () => void }) => <button type="button" onClick={onPlanos}>dia extra</button>,
  VendasGuardadas: () => <p>guardadas</p>,
  useResumoDoComeco: (_: string, ativo: boolean) => { c.ativo.push(ativo); return { data: ativo ? c.resumo : null }; },
}));
vi.mock("@/shared/lib/verificar-acesso", () => ({ verificarAcessoPago: async () => true }));
vi.mock("@/shared/components/assinatura-loja", () => ({ TelaAssinarPelaApple: () => <div data-testid="paywall-apple" /> }));
vi.mock("react-router-dom", () => ({ useNavigate: () => vi.fn() }));
import TrialExpiredModal from "./TrialExpiredModal.ios";

describe("fim do teste no iPhone", () => {
  beforeEach(() => { c.resumo = null; c.status = "inactive"; c.ativo = []; });

  it("nunca vendeu: o dia extra primeiro, os planos da Apple a um toque", () => {
    c.resumo = { pode_dia_extra: true, vendido: 0 };
    render(<TrialExpiredModal isOpen />);
    expect(screen.queryByTestId("paywall-apple")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "dia extra" }));
    expect(screen.getByTestId("paywall-apple")).toBeInTheDocument();
  });

  it("vendeu: o que ficou guardado, depois os planos", () => {
    c.resumo = { pode_dia_extra: false, vendido: 480 };
    render(<TrialExpiredModal isOpen />);
    expect(screen.getByText("guardadas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "VER OS PLANOS" }));
    expect(screen.getByTestId("paywall-apple")).toBeInTheDocument();
  });

  it("conta antiga e quem já assinou vão direto pros planos", () => {
    const { unmount } = render(<TrialExpiredModal isOpen />);
    expect(screen.getByTestId("paywall-apple")).toBeInTheDocument();
    unmount();
    c.resumo = { pode_dia_extra: false, vendido: 480 }; c.status = "expired";
    render(<TrialExpiredModal isOpen />);
    expect(screen.getByTestId("paywall-apple")).toBeInTheDocument();
  });
});
