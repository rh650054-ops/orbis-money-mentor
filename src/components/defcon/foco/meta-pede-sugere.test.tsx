import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { lerMetaDoDia, type MetaDoDia } from "@/shared/lib/meta-viavel";
import { MetaPedeSugere, metaPedeSugere } from "./meta-pede-sugere";

// real case (08/12): sells ~R$ 140/day, ceiling R$ 180, monthly goal R$ 45.000 asks R$ 2.480/day
const linha = (extra: object) => lerMetaDoDia({
  dia: "2026-12-08", meta: 180, ritmo: 140, turbo: 220, minimo: 140, status: "inviavel", ticket: 10,
  falta_mes: 42000, mes_viavel: 4000, amostra_dia: 3, meta_mensal: 45000, precisa_dia: 2480, vendido_mes: 3000,
  dias_restantes: 17, curva: [], plano_maximo: null, meta_adaptativa: 180, dias_vendidos: 12, modo: "padrao", ...extra,
}) as MetaDoDia;

describe("MetaPedeSugere", () => {
  it("goal above the ceiling: shows what the month asks and what the VANT suggests", () => {
    render(<MetaPedeSugere m={linha({})} metaHoje={180} />);
    const t = (screen.getByTestId("meta-pede-sugere").textContent ?? "").replace(/\s/g, " ");
    expect(t).toContain("Sua meta do mês pede R$ 2.480/dia");
    expect(t).toContain("hoje a VANT sugere R$ 180");
  });

  it("editing the monthly goal changes the line even when the day's goal stays at the ceiling", () => {
    expect(metaPedeSugere(linha({ precisa_dia: 3200, meta_mensal: 57000 }), 180)?.pede).toBe(3200);
  });

  it("nothing when the goal fits, in adaptive mode, while learning or when today's plan is another number", () => {
    expect(metaPedeSugere(linha({ precisa_dia: 180 }), 180)).toBeNull();
    expect(metaPedeSugere(linha({ modo: "adaptativo" }), 180)).toBeNull();
    expect(metaPedeSugere(linha({ status: "aprendendo" }), 180)).toBeNull();
    expect(metaPedeSugere(linha({}), 300)).toBeNull();
    expect(metaPedeSugere(null, 180)).toBeNull();
  });
});
