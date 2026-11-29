import { describe, expect, it } from "vitest";
import { financeiroMesSchema } from "@/features/financas-resumo/api/financeiro-mes-schema";
import { avisoApuracao, comFinanceiroCore } from "./financeiro-core";
import { relatorioExemplo } from "./exemplo";

const exemploRelatorio = relatorioExemplo();

const core = financeiroMesSchema.parse({
  de: "2026-11-29", ate: "2026-11-29", status: "completo", faturamento: 1200, a_receber: 0, cmv: 300, faturamento_sem_custo: 0,
  sem_custo: { sem_produto: 0, produto_sem_custo: 0 }, despesas_operacionais: 45, despesas: { transporte: 20, alimentacao: 20, outros: 5 },
  despesas_banco_nao_somadas: 0, lucro_bruto: 900, lucro_operacional: 855, margem: 71.3, margem_vendas_com_custo: 75, dias_com_venda: 1,
  estoque: 200, produtos: { ativos: 1, com_custo: 1 }, divergencia: { dias: 0, total_dias_salvos: 1200 }, compras: { banco: 500, manuais: 0 },
});

describe("Relatório · VANT Financial Core (29/11/2026)", () => {
  it("costs come from the core: CMV + operating expenses; purchases are not a cost", () => {
    const r = comFinanceiroCore(exemploRelatorio, core, null);
    expect(r.atual.dinheiro.mercadoria).toBe(300);
    expect(r.atual.dinheiro.gastos).toBe(345);
    expect(r.atual.dinheiro.sobrou).toBe(r.atual.dinheiro.caiu - 345);
    expect(r.atual.dinheiro.vendeu).toBe(exemploRelatorio.atual.dinheiro.vendeu); // revenue untouched
    expect(r.anterior).toBe(exemploRelatorio.anterior); // no core for the previous period: unchanged
  });

  it("an account not released keeps the report exactly as it was", () => {
    expect(comFinanceiroCore(exemploRelatorio, null, null)).toEqual(exemploRelatorio);
  });

  it("unknown cost is never a measured result", () => {
    expect(avisoApuracao(core)).toBeNull();
    expect(avisoApuracao({ ...core, status: "incompleto", faturamento_sem_custo: 1165 })).toMatch(/não apurado: R\$\s?1\.165 vendidos sem custo/);
    expect(avisoApuracao({ ...core, status: "sem_custos", faturamento_sem_custo: 900 })).toMatch(/não apurado/);
  });
});
