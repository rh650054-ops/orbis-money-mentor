import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { oferta, gerenciar } = vi.hoisted(() => ({ oferta: { apple: null as object | null }, gerenciar: vi.fn() }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: { id: "u1" } }) }));
vi.mock("@/features/assinatura-apple/index.ios", () => ({ gerenciarNaApple: gerenciar, useOfertaAppleQuery: () => ({ data: oferta, isSuccess: true }) }));
import { PlanoCard } from "./plano-card.ios";

const pro = { selo: "PRO", nome: "VANT PRO", status: "ativo", detalhe: null, assinante: true } as never;
const abrir = () => render(<MemoryRouter><PlanoCard plano={pro} /></MemoryRouter>);

describe("iPhone: Seu plano", () => {
  beforeEach(() => { oferta.apple = null; gerenciar.mockClear(); });
  it("bought on the site: the plan is active here, with no link to a checkout", () => {
    const { container } = abrir();
    expect(screen.getByText("Ativo")).toBeInTheDocument();
    expect(screen.getByText(/assinou fora do app do iPhone/)).toBeInTheDocument();
    expect(container.querySelector("a")).toBeNull();
    expect(screen.queryByText("Gerenciar assinatura")).toBeNull();
  });
  it("bought through Apple: opens Apple's own management", () => {
    oferta.apple = { produto: "app.vant.vendas.pro.mensal", renova: true, ate: "2027-01-01" };
    abrir();
    fireEvent.click(screen.getByText("Gerenciar assinatura"));
    expect(gerenciar).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/assinou fora do app/)).toBeNull();
  });
});
