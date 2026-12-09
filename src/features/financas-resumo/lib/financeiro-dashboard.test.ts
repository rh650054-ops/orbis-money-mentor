import { describe, expect, it } from "vitest";
import { financeiroMesSchema } from "../api/financeiro-mes-schema";
import { financeiroDashboard, type LegadoMes } from "./financeiro-dashboard";

const legado = (dias: { vendido: number; custo: number }[], extra: Partial<LegadoMes> = {}): LegadoMes => ({
  faturamento: dias.reduce((s, d) => s + d.vendido, 0),
  custoMercadoria: dias.reduce((s, d) => s + d.custo, 0),
  transporte: 0, alimentacao: 0, outros: 0, dias, ...extra,
});

// Rick's real December (05/12/2026): R$ 691 sold, R$ 511 of it without a product → cost unknown
const coreRick = financeiroMesSchema.parse({
  status: "incompleto", faturamento: 691, a_receber: 355, cmv: 44.55, faturamento_sem_custo: 511,
  sem_custo: { sem_produto: 511, produto_sem_custo: 0 }, despesas_operacionais: 5.3,
  despesas: { transporte: 5.3, alimentacao: 0, outros: 0 }, despesas_banco_nao_somadas: 0,
  lucro_bruto: 646.45, lucro_operacional: 641.15, margem: null, margem_vendas_com_custo: 75.3, dias_com_venda: 2, estoque: 1068.78,
  produtos: { ativos: 2, com_custo: 2 }, divergencia: { dias: 2, total_dias_salvos: 1158 },
  compras: { banco: 1041.66, manuais: 0, total: 1041.66 }, despesas_categorias: [{ slug: "onibus", rotulo: "Ônibus / passagem", valor: 5.3 }],
  despesas_pendentes: { n: 0, a_confirmar: 0 },
  resultados: { apurado: null, estimado: { valor: null, minimo: null, cmv_estimado: null }, falta: [{ tipo: "vendas_sem_custo", valor: 511, como: "custo desconhecido" }],
    caixa: { recebido: 336, despesas: 5.3, compras: 1041.66, valor: -710.96, pendente: 0, status: "completo" } },
});

describe("Dashboard Financeiro — one rule (homologation build 46)", () => {
  it("released account with sales without cost: no profit figure, never 646,45 (cost unknown ≠ zero)", () => {
    const r = financeiroDashboard(coreRick, legado([{ vendido: 691, custo: 44.55 }]));
    expect(r.lucro).toBeNull();
    expect(r.faturamento).toBe(691);
    expect(r.falta).toContain("511");
    expect(r.custos).toBeCloseTo(49.85, 2);
  });

  it("released account fully measured: the server's apurado, the same as Finanças", () => {
    const completo = { ...coreRick, status: "completo" as const, faturamento_sem_custo: 0,
      resultados: { ...coreRick.resultados!, apurado: 420.5, falta: [] } };
    expect(financeiroDashboard(completo, legado([])).lucro).toBe(420.5);
  });

  it("released account without sales: zero, nothing missing", () => {
    const vazio = { ...coreRick, status: "sem_vendas" as const, faturamento: 0, faturamento_sem_custo: 0, resultados: { ...coreRick.resultados!, falta: [] } };
    expect(financeiroDashboard(vazio, legado([]))).toMatchObject({ lucro: 0, falta: null });
  });

  it("not released: a day sold without cost takes his own cost ratio (build 47)", () => {
    const r = financeiroDashboard(null, legado([{ vendido: 200, custo: 50 }, { vendido: 400, custo: 0 }], { faturamento: 600 }));
    expect(r).toMatchObject({ custos: 150, lucro: 450, tipo: "estimado" });
    expect(r.falta).toMatch(/R\$\s100 de custo estimado pelo seu histórico/);
  });

  it("not released with no costed day at all: still not measured", () => {
    const r = financeiroDashboard(null, legado([{ vendido: 511, custo: 0 }]));
    expect(r.lucro).toBeNull();
    expect(r.falta).toContain("511");
  });

  it("not released with every day's cost: the old formula (sold − costs − expenses)", () => {
    const r = financeiroDashboard(null, legado([{ vendido: 300, custo: 90 }], { transporte: 10, alimentacao: 20, outros: 5 }));
    expect(r).toMatchObject({ faturamento: 300, custos: 125, lucro: 175, tipo: "apurado", falta: null });
  });

  it("Core with the automatic cost: Lucro estimado, never apurado (05/12 15:03)", () => {
    const est = financeiroMesSchema.parse({ ...coreRick, lucro_status: "estimado",
      custo_automatico: { fator: 0.2765, fonte: "vendas", valor: 280.92, sobre: 1016, banco: 505 },
      resultados: { ...coreRick.resultados!, apurado: null, estimado: { valor: 865.23, minimo: 865.23, cmv_estimado: 280.92 } } });
    const r = financeiroDashboard(est, legado([]));
    expect(r).toMatchObject({ lucro: 865.23, tipo: "estimado" });
    expect(r.falta).toMatch(/^R\$\s281 de custo estimado pelo seu histórico$/);
    expect(r.custos).toBeCloseTo(330.77, 2);
  });

  it("Core with nothing to calculate from: Lucro não apurado", () => {
    expect(financeiroDashboard(coreRick, legado([]))).toMatchObject({ lucro: null, tipo: "nao_apurado" });
  });
});
