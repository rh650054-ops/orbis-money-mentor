/* Inside the store app (Play Store) no screen about the extra bank shows a price or a checkout link. */
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TravaX1 } from "@/components/x1/X1Trava";
import { VitrineCortesia } from "@/features/vender/components/vitrine/vitrine-cortesia";
import { BancoExtra } from "./PapelContas";

const onde = vi.hoisted(() => ({ nativo: true }));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => onde.nativo, getPlatform: () => (onde.nativo ? "android" : "web") } }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/hooks/useCheckoutUrl", () => ({ useCheckoutUrl: () => (u: string) => u }));
vi.mock("@/components/conectar/pluggy", () => ({ definirPapel: vi.fn() }));

const telas = () => render(
  <MemoryRouter><TravaX1 /><BancoExtra usados={1} onFechar={vi.fn()} /><VitrineCortesia /></MemoryRouter>,
).container;

describe("preço do banco extra", () => {
  beforeEach(() => { onde.nativo = true; });

  it("não aparece no app da loja, nem link de pagamento", () => {
    const tela = telas();
    expect(tela.textContent).not.toMatch(/R\$|Paga com/);
    expect(tela.querySelector("a[href*='hotmart']")).toBeNull();
    expect(screen.getAllByRole("button", { name: /Falar com o suporte/ })).toHaveLength(2);
    expect(screen.getByRole("button", { name: /LIGAR MEU BANCO/ })).toBeInTheDocument();
  });

  it("segue igual no site", () => {
    onde.nativo = false;
    const tela = telas();
    expect(tela.textContent?.match(/R\$ 12,90/g)?.length).toBeGreaterThanOrEqual(4);
    expect(tela.querySelectorAll("a[href*='hotmart']")).toHaveLength(2);
  });
});
