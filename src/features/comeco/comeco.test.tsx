import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DiaEHora } from "./components/dia-e-hora";
import { avisoDaHora, diasPraVender, diasQueSobram, fimDoTeste } from "./lib/dias";
import { ehLinkDeTeste } from "./lib/estado";

describe("começo: dia 1 planeja, dia 2 vende", () => {
  it("oferece de amanhã até 7 dias depois do cadastro", () => {
    expect(diasPraVender("2026-12-25").map((d) => d.curto)).toEqual(["sáb 26", "dom 27", "seg 28", "ter 29", "qua 30", "qui 31", "sex 1"]);
    expect(diasPraVender("2026-12-30", "2026-12-25").map((d) => d.data)).toEqual(["2026-12-31", "2027-01-01"]);
    expect(diasPraVender("2027-01-01", "2026-12-25")).toEqual([]);
  });

  it.each([
    ["2026-12-26", "2026-12-28", 3], // tomorrow: same end as the old rule (sign-up + 3)
    ["2026-12-30", "2027-01-01", 3], // last day that still gives the 3 days
    ["2026-12-31", "2027-01-01", 2],
    ["2027-01-01", "2027-01-01", 1],
  ])("cadastro 25/12, marcou %s: vai até %s (%i dias)", (marcado, fim, sobram) => {
    expect(fimDoTeste("2026-12-25", marcado)).toBe(fim);
    expect(diasQueSobram("2026-12-25", marcado)).toBe(sobram);
  });

  it("o aviso leva a hora, a meta e abre no Foco", () => {
    const aviso = avisoDaHora(9, 250);
    expect(aviso.corpo).toContain("9h");
    expect(aviso.corpo).toMatch(/R\$\s250/);
    expect(aviso.url).toBe("/teste-comeco?passo=foco");
  });

  it("não deixa marcar sem hora e entrega dia e hora escolhidos", () => {
    const onMarcar = vi.fn();
    render(<DiaEHora dias={diasPraVender("2026-12-25")} cadastro="2026-12-25" diaria={250} data={null} hora={null} onMarcar={onMarcar} onAgora={vi.fn()} />);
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
