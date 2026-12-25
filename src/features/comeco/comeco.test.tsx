import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DiaEHora } from "./components/dia-e-hora";
import { avisoDaHora, diasPraVender } from "./lib/dias";
import { ehLinkDeTeste } from "./lib/estado";

describe("começo: dia 1 planeja, dia 2 vende", () => {
  it("só oferece dias dentro do teste grátis (cadastro + 3)", () => {
    expect(diasPraVender("2026-12-25").map((d) => `${d.quando} ${d.curto}`)).toEqual(["amanhã sáb 26", "depois dom 27", "em 3 dias seg 28"]);
    expect(diasPraVender("2026-12-30").map((d) => d.data)).toEqual(["2026-12-31", "2027-01-01", "2027-01-02"]);
  });

  it("o aviso leva a hora, a meta e abre no Foco", () => {
    const aviso = avisoDaHora(9, 250);
    expect(aviso.corpo).toContain("9h");
    expect(aviso.corpo).toMatch(/R\$\s250/);
    expect(aviso.url).toBe("/teste-comeco?passo=foco");
  });

  it("não deixa marcar sem hora e entrega dia e hora escolhidos", () => {
    const onMarcar = vi.fn();
    render(<DiaEHora dias={diasPraVender("2026-12-25")} diaria={250} data={null} hora={null} onMarcar={onMarcar} onAgora={vi.fn()} />);
    expect(screen.getByRole("button", { name: "ESCOLHE A HORA" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /dom 27/ }));
    fireEvent.click(screen.getByRole("button", { name: "9h" }));
    fireEvent.click(screen.getByRole("button", { name: "MARCAR MEU DIA" }));
    expect(onMarcar).toHaveBeenCalledWith("2026-12-27", 9);
  });

  it("só existe em link de teste, nunca no site de verdade", () => {
    expect(ehLinkDeTeste("orbis-money-mentor-abc.vercel.app")).toBe(true);
    expect(ehLinkDeTeste("app.vantapp.com.br")).toBe(false);
    expect(ehLinkDeTeste("app.orbis.inf.br")).toBe(false);
  });
});
