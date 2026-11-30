import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { loja } = vi.hoisted(() => ({ loja: { v: false } }));
vi.mock("@/shared/lib/platform", () => ({ ehAppDaLoja: () => loja.v }));
const { painel } = vi.hoisted(() => ({ painel: { data: { participa: false } as unknown } }));
vi.mock("../api/use-indica", () => ({ useIndicaPainel: () => painel }));
import { IndicaAtalho } from "./indica-atalho";

describe("Perfil · VANT Indica", () => {
  it("web: gold line with the subtitle", () => {
    loja.v = false;
    render(<MemoryRouter><IndicaAtalho /></MemoryRouter>);
    expect(screen.getByText("VANT Indica")).toBeTruthy();
    expect(screen.getByText("Ganhe indicando")).toBeTruthy();
  });
  it("program not open for this account (or not deployed yet): hidden", () => {
    loja.v = false; painel.data = null;
    const { container } = render(<MemoryRouter><IndicaAtalho /></MemoryRouter>);
    expect(container.textContent).toBe("");
    painel.data = { participa: false };
  });
  it("store apps: hidden until the store compliance is validated", () => {
    loja.v = true;
    const { container } = render(<MemoryRouter><IndicaAtalho /></MemoryRouter>);
    expect(container.textContent).toBe("");
  });
  it("store apps, homologation build (VITE_INDICA_LOJA=homologacao): shown, server still gates", () => {
    loja.v = true;
    vi.stubEnv("VITE_INDICA_LOJA", "homologacao");
    render(<MemoryRouter><IndicaAtalho /></MemoryRouter>);
    expect(screen.getByText("VANT Indica")).toBeTruthy();
    vi.unstubAllEnvs();
  });
  it("store apps, homologation build, account outside the homologation: hidden", () => {
    loja.v = true; painel.data = null;
    vi.stubEnv("VITE_INDICA_LOJA", "homologacao");
    const { container } = render(<MemoryRouter><IndicaAtalho /></MemoryRouter>);
    expect(container.textContent).toBe("");
    painel.data = { participa: false };
    vi.unstubAllEnvs();
  });
});
