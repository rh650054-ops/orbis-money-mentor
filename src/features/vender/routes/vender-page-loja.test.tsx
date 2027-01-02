/* The Vender tab without a bank inside the store apps: no price and no link to pay outside.
   iPhone: the gold button opens Apple's plans. Where nothing can be sold, there is no button. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

const { modo, site } = vi.hoisted(() => ({ modo: { v: "apple" as "apple" | "link" | "fora" }, site: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/components/ranking/AvatarRanking", () => ({ SeloVerificado: () => null }));
vi.mock("@/shared/lib/assinar-no-site", () => ({ abrirAssinarNoSite: site }));
vi.mock("@/shared/lib/cobranca-loja", () => ({
  EVENTO_ASSINATURA_LOJA: "teste:assinar", podeMostrarAssinatura: () => false,
  assinaPelaApple: () => modo.v === "apple", assinaPeloSite: () => modo.v === "link",
}));

import { VitrinePro } from "../components/vitrine/vitrine-pro";

const dia = { dia: "2026-10-25", fez: 300, dinheiro: 90, caiu: null, depois: 0, pessoal: 0, qtd: 0, conferido: false };
const abrir = () => render(<VitrinePro dia={dia} hoje="2026-10-25" assinaEssencial={false} />).container;
const BOTAO = { name: /Quero ligar meu banco/ };

describe("vender sem banco, no app da loja", () => {
  beforeEach(() => site.mockClear());

  it("iPhone: no plan price, no checkout, and the button calls Apple's plans", () => {
    modo.v = "apple";
    const ouviu = vi.fn();
    window.addEventListener("teste:assinar", ouviu);
    const tela = abrir();
    expect(tela.textContent).not.toMatch(/por mês|\/mês|29,90|12,90|34,90|49,90|Hotmart/i);
    expect(tela.querySelector("a[href*='hotmart']")).toBeNull();
    expect(screen.queryByText("Escolha seu plano")).toBeNull();
    fireEvent.click(screen.getByRole("button", BOTAO));
    expect(ouviu).toHaveBeenCalledTimes(1);
    expect(site).not.toHaveBeenCalled();
    window.removeEventListener("teste:assinar", ouviu);
  });

  it("Play Store build that subscribes on the site: same screen, no price, opens the site", () => {
    modo.v = "link";
    const tela = abrir();
    expect(tela.textContent).not.toMatch(/29,90|12,90|34,90|49,90/);
    fireEvent.click(screen.getByRole("button", BOTAO));
    expect(site).toHaveBeenCalledTimes(1);
  });

  it("build that sells nothing: the screen explains, without a button", () => {
    modo.v = "fora";
    abrir();
    expect(screen.queryByRole("button", BOTAO)).toBeNull();
    expect(screen.getByText("Quanto já caiu no banco?")).toBeInTheDocument();
  });
});
