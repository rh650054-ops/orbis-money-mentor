import { beforeEach, describe, expect, it, vi } from "vitest";

let marcadosNoBanco: string[] | null = null;
const perfilGravado: Record<string, unknown>[] = [];
vi.mock("@/shared/api", () => {
  const tabela = (nome: string) => {
    const c: Record<string, unknown> = {};
    for (const m of ["select", "eq"]) c[m] = () => c;
    c.maybeSingle = async () => ({ data: nome === "profiles" ? { working_days: marcadosNoBanco } : null, error: null });
    c.update = (v: Record<string, unknown>) => { if (nome === "profiles") perfilGravado.push(v); return { eq: async () => ({ error: null }) }; };
    c.upsert = async () => ({ error: null });
    return c;
  };
  return { supabase: { from: tabela } };
});
vi.mock("@/shared/lib/avisar", () => ({ avisar: { silencioso: vi.fn(), usuario: vi.fn(), erro: vi.fn() } }));

import { DIAS_DA_SEMANA, diasDeTrabalho, salvarPlano } from "./plano";

const PADRAO_DO_BANCO = ["monday", "tuesday", "wednesday", "thursday", "friday"];
beforeEach(() => { perfilGravado.length = 0; marcadosNoBanco = PADRAO_DO_BANCO; });

describe("cadastro inicial: os dias por semana batem com os dias gravados", () => {
  it.each([1, 2, 3, 4, 5, 6, 7])("%i dia(s) por semana → grava %i dias marcados, a partir de segunda", async (n) => {
    await salvarPlano("u-1", { metaMensal: 6000, diasSemana: n, horasDia: 8, horaInicio: null });
    expect(perfilGravado).toHaveLength(1);
    const g = perfilGravado[0]!;
    expect(g.weekly_work_days).toBe(n);
    expect(g.working_days).toEqual(DIAS_DA_SEMANA.slice(0, n));
    expect((g.working_days as string[]).length).toBe(g.weekly_work_days); // nunca contraditório
    expect(g.monthly_goal).toBe(6000);
  });

  it("conta sem nenhum dia marcado no banco também fica coerente", async () => {
    marcadosNoBanco = null;
    await salvarPlano("u-1", { metaMensal: 4000, diasSemana: 6, horasDia: 8, horaInicio: null });
    expect(perfilGravado[0]).toMatchObject({ weekly_work_days: 6, working_days: DIAS_DA_SEMANA.slice(0, 6) });
  });

  it("dias marcados um a um no começo valem mais que os do banco", async () => {
    marcadosNoBanco = ["monday", "tuesday", "wednesday"];
    await salvarPlano("u-1", { metaMensal: 4000, diasSemana: 3, horasDia: 8, horaInicio: null, dias: ["friday", "saturday", "sunday"] });
    expect(perfilGravado[0]).toMatchObject({ weekly_work_days: 3, working_days: ["friday", "saturday", "sunday"] });
  });

  it("se o vendedor já tinha escolhido exatamente N dias, a escolha dele fica (não volta para segunda a sexta)", () => {
    const escolha = ["tuesday", "thursday", "saturday", "sunday"];
    expect(diasDeTrabalho(4, escolha)).toEqual(escolha);
    expect(diasDeTrabalho(5, escolha)).toEqual(DIAS_DA_SEMANA.slice(0, 5)); // outra contagem → regra de segunda
  });

  it("valores fora de 1 a 7 nunca gravam um planejamento impossível", () => {
    expect(diasDeTrabalho(0)).toEqual(["monday"]);
    expect(diasDeTrabalho(12)).toHaveLength(7);
  });
});
