import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { loja } = vi.hoisted(() => ({ loja: { v: false } }));
vi.mock("@/shared/lib/platform", () => ({ ehAppDaLoja: () => loja.v }));
import { IndicaAtalho } from "./indica-atalho";

describe("Perfil · VANT Indica", () => {
  it("web: gold line with the subtitle", () => {
    loja.v = false;
    render(<MemoryRouter><IndicaAtalho /></MemoryRouter>);
    expect(screen.getByText("VANT Indica")).toBeTruthy();
    expect(screen.getByText("Ganhe indicando")).toBeTruthy();
  });
  it("store apps: hidden until the store compliance is validated", () => {
    loja.v = true;
    const { container } = render(<MemoryRouter><IndicaAtalho /></MemoryRouter>);
    expect(container.textContent).toBe("");
  });
});
