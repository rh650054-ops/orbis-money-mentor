import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/components/clima/ClimaChip", () => ({ ClimaChip: () => null }));
import { HeaderV9 } from "./Dashboard";

/* 25/12/2026 (Rick): the user's photo beside the name at the top of the Home. */
describe("foto no topo da Home", () => {
  it("mostra a foto do perfil e o toque abre o Perfil", () => {
    const abrir = vi.fn();
    render(<HeaderV9 nome="rick silva" foto="https://x.y/a.jpg" onFoto={abrir} />);
    expect(screen.getByRole("img", { name: "Rick" })).toHaveAttribute("src", "https://x.y/a.jpg");
    fireEvent.click(screen.getByRole("button", { name: "Abrir meu perfil" }));
    expect(abrir).toHaveBeenCalledOnce();
  });
  it("sem foto, ou com a foto quebrada, fica a inicial do nome", () => {
    const { rerender } = render(<HeaderV9 nome="ana" foto={null} />);
    expect(screen.getByLabelText("Ana")).toHaveTextContent("A");
    rerender(<HeaderV9 nome="ana" foto="https://x.y/morta.jpg" />);
    fireEvent.error(screen.getByRole("img", { name: "Ana" }));
    expect(screen.getByLabelText("Ana")).toHaveTextContent("A");
  });
  it("carregando: não pisca letra errada", () => {
    render(<HeaderV9 nome="vendedor" />);
    expect(screen.getByRole("button", { name: "Abrir meu perfil" })).toHaveTextContent("");
  });
});
