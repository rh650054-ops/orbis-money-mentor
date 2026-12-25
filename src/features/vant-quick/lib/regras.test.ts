import { describe, expect, it } from "vitest";
import { atividadeDoBloco, painelDoDia, mesDoWidget } from "./regras";

const CONTA = "6261573e-d339-466d-b7de-665d2b6c76f4";
const OUTRA = "071d204d-6e19-4cbd-ad0a-6345da37858b";
const AGORA = 1_800_000_000_000;
const DIA = { faturamentoDia: 120, metaDia: 300, vendasDia: 6, abordagensDia: 20, rapidaValor: 20 };

describe("what the widgets show", () => {
  it("the day: left to reach the goal, progress capped at 100%, conversion = sales ÷ approaches", () => {
    const p = painelDoDia({ conta: CONTA, data: "2026-11-27", faturamento: 180.5, meta: 300, vendas: 6, abordagens: 20, agora: AGORA });
    expect(p).toMatchObject({ faturamento: 180.5, meta: 300, restante: 119.5, vendas: 6, abordagens: 20, conversao: 0.3 });
    expect(p.progresso).toBeCloseTo(0.6017, 3);
    expect(painelDoDia({ conta: CONTA, data: "2026-11-27", faturamento: 400, meta: 300, vendas: 1, abordagens: 0, agora: AGORA }))
      .toMatchObject({ restante: 0, progresso: 1, conversao: null });
    expect(painelDoDia({ conta: CONTA, data: "2026-11-27", faturamento: 50, meta: 0, vendas: 0, abordagens: 0, agora: AGORA }).progresso).toBe(0);
  });
  it("the block: numbered from 1, never without its start and end", () => {
    const inicio = new Date(AGORA), fim = new Date(AGORA + 3_600_000);
    expect(atividadeDoBloco({ conta: CONTA, inicio, fim, bloco: 2, totalBlocos: 8, faturamentoBloco: 42.3, metaHora: 37.5, vendasBloco: 4, pausado: false, ...DIA }))
      .toMatchObject({ bloco: 3, totalBlocos: 8, inicio: AGORA, fim: AGORA + 3_600_000, faturamentoBloco: 42.3, metaHora: 37.5, vendasBloco: 4, ...DIA });
    expect(atividadeDoBloco({ conta: CONTA, inicio, fim, bloco: 0, totalBlocos: 8, faturamentoBloco: 0, metaHora: 0, vendasBloco: 0, pausado: false, ...DIA, rapidaValor: 0 })!.rapidaValor).toBeNull();
    expect(atividadeDoBloco({ conta: CONTA, inicio: null, fim, bloco: 0, totalBlocos: 8, faturamentoBloco: 0, metaHora: 0, vendasBloco: 0, pausado: false, ...DIA })).toBeNull();
    expect(atividadeDoBloco({ conta: CONTA, inicio: fim, fim: inicio, bloco: 0, totalBlocos: 8, faturamentoBloco: 0, metaHora: 0, vendasBloco: 0, pausado: false, ...DIA })).toBeNull();
  });
  it("review 28/11: the Live Activity is told which DEFCON session it shows (late answers of another are dropped)", () => {
    const inicio = new Date(AGORA), fim = new Date(AGORA + 3_600_000);
    const base = { conta: CONTA, inicio, fim, bloco: 0, totalBlocos: 8, faturamentoBloco: 0, metaHora: 0, vendasBloco: 0, pausado: false, ...DIA };
    expect(atividadeDoBloco({ ...base, sessao: "8c88a596" })!.sessao).toBe("8c88a596");
    expect(atividadeDoBloco(base)!.sessao).toBeNull();
  });
});

describe("mesDoWidget (Meta do mês, 02/12)", () => {
  const base = { conta: "c", hoje: "2026-12-02", meta: 6000, diasTrabalho: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday"], agora: 1 };
  it("splits the month into before today and today, ignoring other months", () => {
    const m = mesDoWidget({ ...base, vendidoPorDia: { "2026-11-30": 999, "2026-12-01": 1215, "2026-12-02": 25 } });
    expect(m).toMatchObject({ mes: "2026-12", dia: "2026-12-02", ateOntem: 1215, doDia: 25, meta: 6000 });
  });
  it("working days as Calendar weekdays (1 = Sunday); none set = every day, like the Home", () => {
    expect(mesDoWidget({ ...base, vendidoPorDia: {} }).diasTrabalho).toEqual([2, 3, 4, 5, 6, 7]);
    expect(mesDoWidget({ ...base, diasTrabalho: null, vendidoPorDia: {} }).diasTrabalho).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it("no goal set = 0 (the widget asks to set one); negative days never lower the month", () => {
    const m = mesDoWidget({ ...base, meta: null, vendidoPorDia: { "2026-12-01": -10 } });
    expect(m.meta).toBe(0);
    expect(m.ateOntem).toBe(0);
  });
});

describe("mesDoWidget with a profit mission (lucro no bolso, 02/12)", () => {
  it("goal = the revenue the mission asks for; days = its work dates from today; profit target carried", () => {
    const folgas = new Map<string, boolean>([["2026-12-01", true], ["2026-12-02", true], ["2026-12-03", false], ["2026-12-04", true]]);
    const m = mesDoWidget({ conta: "c", hoje: "2026-12-02", meta: 6000, diasTrabalho: ["friday"], vendidoPorDia: {}, agora: 1,
      missao: { faturamento: 14205, alvo: 10000, folgas } });
    expect(m.meta).toBe(14205);
    expect(m.datasTrabalho).toEqual(["2026-12-02", "2026-12-04"]);
    expect(m.lucroAlvo).toBe(10000);
  });
  it("no mission: profile goal and weekdays, no mission fields", () => {
    const m = mesDoWidget({ conta: "c", hoje: "2026-12-02", meta: 6000, diasTrabalho: ["friday"], vendidoPorDia: {}, agora: 1, missao: null });
    expect(m.meta).toBe(6000);
    expect(m.datasTrabalho).toBeUndefined();
  });
});
