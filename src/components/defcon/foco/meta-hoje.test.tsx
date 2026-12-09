/* 09/12 (Rick, P0 metas): today's custom goal, the goal origin and the switch between them. */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { lerMetaDoDia, type MetaDoDia } from "@/shared/lib/meta-viavel";
import { alternativa, lerValor, metaHojeCalc, metaParaOffline, rotuloOrigem } from "./meta-hoje";
import { MetaHojeSheet } from "./meta-hoje-sheet";
import { MetaOrigem } from "./meta-origem";

// Rick's account on 09/12: R$ 10.000/month, a profit mission of R$ 10.000 asking R$ 1.080 a day
const linha = (extra: object) => lerMetaDoDia({
  dia: "2026-12-09", meta: 430, ritmo: 750, turbo: 520, minimo: 340, status: "folga", ticket: 10, falta_mes: 8624,
  mes_viavel: 20000, amostra_dia: 3, meta_mensal: 10000, precisa_dia: 430, vendido_mes: 1376, dias_restantes: 20,
  curva: [], plano_maximo: null, meta_adaptativa: 980, dias_vendidos: 12, modo: "padrao", origem: "planejamento",
  missao: { alvo: 10000, fim: "2026-12-24", precisa_lucro: 556, unid_meta: 75, faturar: 1080.07, trabalha: true, dia: 4, dias_periodo: 19 },
  ...extra,
}) as MetaDoDia;

describe("today's custom goal", () => {
  it("R$ 600 in 4 hours → R$ 150 an hour, 4 blocks", () => {
    expect(metaHojeCalc(600, 4)).toEqual({ porHora: 150, blocos: 4, ok: true });
    expect(metaHojeCalc(null, 4).ok).toBe(false);
    expect(metaHojeCalc(600, 40).blocos).toBe(16);
  });

  it("reads what a seller types", () => {
    expect(lerValor("600")).toBe(600);
    expect(lerValor("R$ 1.200")).toBe(1200);
    expect(lerValor("600,50")).toBe(600.5);
    expect(lerValor("0")).toBeNull();
    expect(lerValor("")).toBeNull();
  });

  it("the sheet shows the hourly goal and the blocks, and confirms value + hours", () => {
    const confirmar = vi.fn();
    render(<MetaHojeSheet aberto onFechar={() => {}} metaAtual={430} horasAtuais={8} personalizada={false} salvando={false} onConfirmar={confirmar} onRestaurar={() => {}} />);
    fireEvent.change(screen.getByLabelText("Quanto você quer vender hoje"), { target: { value: "600" } });
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByLabelText("Menos uma hora"));
    const calc = (screen.getByTestId("meta-hoje-calculo").textContent ?? "").replace(/\s/g, " ");
    expect(calc).toContain("R$ 150");
    expect(calc).toContain("4 de 1h");
    fireEvent.click(screen.getByText("Confirmar meta de hoje"));
    expect(confirmar).toHaveBeenCalledWith(600, 4);
    expect(screen.queryByText("Voltar à meta original")).toBeNull();
  });
});

describe("where the goal comes from", () => {
  it("the planning leads unless the seller chose the mission; it offers the mission as a switch", () => {
    const m = linha({});
    expect(rotuloOrigem(m.origem)).toBe("Pelo planejamento do mês");
    expect(alternativa(m)?.acao).toBe("missao");
    const onAcao = vi.fn();
    render(<MetaOrigem m={m} salvando={false} onAcao={onAcao} />);
    const t = (screen.getByTestId("meta-origem").textContent ?? "").replace(/\s/g, " ");
    expect(t).toContain("Usar a meta da missão (R$ 1.090)");
    fireEvent.click(screen.getByText(/Usar a meta da missão/));
    expect(onAcao).toHaveBeenCalledWith("missao");
  });

  it("with the mission chosen it offers the planning back; a custom goal offers the original back", () => {
    expect(alternativa(linha({ origem: "missao" }))).toEqual({ rotulo: "Usar o planejamento", acao: "planejamento" });
    expect(alternativa(linha({ origem: "personalizada", horas: 4 }))).toEqual({ rotulo: "Voltar à meta original", acao: "restaurar" });
    expect(lerMetaDoDia({ dia: "2026-12-09", origem: "personalizada", horas: 4 })?.horasHoje).toBe(4);
    expect(alternativa(linha({ missao: null }))).toBeNull();
  });
});

describe("metaParaOffline (09/12)", () => {
  const base = { hoje: "2026-12-09", meta: 600 } as unknown as MetaDoDia;
  it("today's custom goal is the one kept for the offline DEFCON", () => {
    expect(metaParaOffline(base, "2026-12-09")).toBe(600);
  });
  it("another day, no goal or no row: nothing is kept", () => {
    expect(metaParaOffline(base, "2026-12-10")).toBeNull();
    expect(metaParaOffline({ ...base, meta: 0 }, "2026-12-09")).toBeNull();
    expect(metaParaOffline(null, "2026-12-09")).toBeNull();
  });
});
