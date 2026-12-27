/* The real sign-up with the marked day: marks on the server, asks for no notice where the phone has none,
   shows until when the test goes (the server's date) and leaves to Início. */
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { calcularPlano } from "@/shared/onboarding/plano";
import { PassosDoComeco } from "./components/passos-do-comeco";
import { textosDoAviso } from "./lib/aviso-do-app";
import type { EstadoComeco } from "./types";

const marcar = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("./api/use-comeco", () => ({
  useMarcarDia: () => ({ mutate: marcar, isPending: false }),
  useGuardarAviso: () => ({ mutateAsync: vi.fn() }),
}));
const plano = calcularPlano({ metaMensal: 6000, diasSemana: 6, horasDia: 8, horaInicio: null });
const novo: EstadoComeco = { pode_marcar: true, hoje: "2026-12-25", cadastro: "2026-12-25", fim: "2026-12-28", chave: null, combinado: null };

describe("começo no cadastro de verdade", () => {
  beforeEach(() => marcar.mockReset());

  it("marks the chosen day and hour on the server", () => {
    render(<PassosDoComeco userId="u" estado={novo} plano={plano} fixar={null} onFim={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: /ter 29/ }));
    fireEvent.click(screen.getByRole("button", { name: "8h" }));
    fireEvent.click(screen.getByRole("button", { name: "MARCAR MEU DIA" }));
    expect(marcar).toHaveBeenCalledWith({ dia: "2026-12-29", hora: 8 }, expect.anything());
  });

  it("selling now or marking later writes nothing: the current rule stays", () => {
    const onFim = vi.fn();
    render(<PassosDoComeco userId="u" estado={novo} plano={plano} fixar={null} onFim={onFim} />);
    fireEvent.click(screen.getByRole("button", { name: "Vou vender agora" }));
    fireEvent.click(screen.getByRole("button", { name: "marcar depois" }));
    expect(onFim.mock.calls).toEqual([["agora"], ["pulou"]]);
    expect(marcar).not.toHaveBeenCalled();
  });

  it("shows the server's end of the test and leaves to Início", () => {
    const onFim = vi.fn();
    render(<PassosDoComeco userId="u" estado={{ ...novo, pode_marcar: false, fim: "2026-12-31", combinado: { dia: "2026-12-29", hora: 8, tem_aviso: false } }} plano={plano} fixar={null} onFim={onFim} />);
    expect(screen.getByText("qui 31, 23:59")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "COMBINADO" }));
    expect(onFim).toHaveBeenCalledWith("combinado");
  });

  it("the reminder text starts 50 minutes after the marked hour in Brasília", () => {
    expect(new Date(textosDoAviso("2026-12-29", 9, 250).lembreteDesde).toISOString()).toBe("2026-12-29T12:50:00.000Z");
  });
});
