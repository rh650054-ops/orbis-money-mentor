import { describe, expect, it, vi } from "vitest";
// the feature barrel also exports its data hooks; this pure function needs no client
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/shared/api", () => ({ supabase: {}, createQueryKeys: (f: string) => ({ all: [f] }) }));
import { dinheiroCore } from "./dinheiro-core";
import { financeiroMesSchema } from "@/features/financas-resumo/api/financeiro-mes-schema";

// Rick's November (29/11/2026), as the Financial Core returned it
const nov = financeiroMesSchema.parse({
  status: "incompleto", faturamento: 8314, a_receber: 1249.64, cmv: 2112.83, faturamento_sem_custo: 1165, sem_custo: { sem_produto: 1165, produto_sem_custo: 0 },
  despesas_operacionais: 148.35, despesas: { transporte: 148.35, alimentacao: 0, outros: 0 }, despesas_banco_nao_somadas: 366.95,
  lucro_bruto: 6201.17, lucro_operacional: 6052.82, margem: null, margem_vendas_com_custo: 70, dias_com_venda: 20, estoque: 1000.36,
  produtos: { ativos: 3, com_custo: 3 }, divergencia: { dias: 0, total_dias_salvos: 0 },
  compras: { banco: 3730.34, manuais: 216.83, total: 3947.17 }, calotes: { perdas: 0, recuperado: 0 },
  resultados: { apurado: null, estimado: { valor: 5708.51, minimo: 5341.56, cmv_estimado: 344.31 },
    falta: [{ tipo: "vendas_sem_custo", valor: 1165 }], caixa: { recebido: 7064.36, despesas: 148.35, compras: 3947.17, valor: 2968.84, pendente: 366.95, status: "com_pendencias" } },
});

describe("Relatório · money card from the Financial Core (E8)", () => {
  it("keeps the approved order (an older server: only the expense groups with a value)", () => {
    expect(dinheiroCore(nov, 0).linhas.map((l) => l.chave)).toEqual(
      ["vendeu", "caiu", "receber", "calotes", "custos", "cmv", "transporte", "margem", "compras", "caixa"]);
  });

  it("only shows the Core's numbers: costs = frozen CMV + estimated + expenses; vendeu − costs = the estimate", () => {
    const d = dinheiroCore(nov, 0);
    const v = (k: string) => d.linhas.find((l) => l.chave === k)?.valor;
    expect(v("caiu")).toBe(7064.36);
    expect(v("custos")).toBeCloseTo(2605.49, 2);
    expect(8314 - (v("custos") ?? 0)).toBeCloseTo(5708.51, 2);
    expect(v("compras")).toBe(3947.17);
    expect(v("caixa")).toBe(2968.84);
  });

  it("the profit says Estimado, one value (no range across the screen); the margin too", () => {
    const d = dinheiroCore(nov, 0);
    expect(d.lucro).toEqual({ selo: "Estimado", valor: 5708.51, faixa: null });
    expect(d.linhas.find((l) => l.chave === "margem")?.valor).toBe(69);
  });

  it("measured profit: Calculado, one number; nothing known: Incompleto, no number", () => {
    const r = nov.resultados!;
    expect(dinheiroCore({ ...nov, resultados: { ...r, apurado: 6000 } }, 0).lucro).toEqual({ selo: "Calculado", valor: 6000, faixa: null });
    const nada = dinheiroCore({ ...nov, resultados: { ...r, apurado: null, estimado: { valor: null, minimo: null, cmv_estimado: null } } }, 0);
    expect(nada.lucro).toEqual({ selo: "Incompleto", valor: null, faixa: null });
    expect(nada.linhas.find((l) => l.chave === "margem")?.valor).toBeNull();
  });
});

describe("Relatório · categories and the same profit as the Resumo (Rick, 16:55)", () => {
  it("expenses listed by the Raio-X's categories, adding up to the expenses counted", () => {
    const d = dinheiroCore({ ...nov, despesas_operacionais: 45.2,
      despesas_categorias: [{ slug: "combustivel", rotulo: "Combustível", valor: 24 }, { slug: "onibus", rotulo: "Ônibus / passagem", valor: 21.2 }] }, 0);
    const cats = d.linhas.filter((l) => l.chave.startsWith("cat:"));
    expect(cats.map((c) => c.titulo)).toEqual(["Combustível", "Ônibus / passagem"]);
    expect(cats.reduce((s, c) => s + (c.valor ?? 0), 0)).toBeCloseTo(45.2, 2);
    expect(d.linhas.find((l) => l.chave === "transporte")).toBeUndefined();
  });

  it("the Relatório's profit is the Core's profit, the same number the Resumo shows for the same period", () => {
    expect(dinheiroCore(nov, 0).lucro.valor).toBe(nov.resultados!.estimado.valor);
    const calc = { ...nov, resultados: { ...nov.resultados!, apurado: 6000 } };
    expect(dinheiroCore(calc, 0).lucro.valor).toBe(6000);
  });
});

describe("Resumo and Relatório use the same costs (Rick, 29/11/2026 17:27)", () => {
  it("the report's Custos e despesas is the Resumo's single figure, with the same lines", async () => {
    const { custosCore } = await import("@/features/financas-resumo");
    const d = dinheiroCore(nov, 0);
    const cc = custosCore(nov);
    expect(d.linhas.find((l) => l.chave === "custos")?.valor).toBe(cc.total);
    expect(d.linhas.filter((l) => l.sub).map((l) => [l.chave, l.valor])).toEqual(cc.linhas.map((l) => [l.chave, l.valor]));
    expect(d.linhas.find((l) => l.chave === "compras")?.origem).toMatch(/em estoque/);
  });
});
